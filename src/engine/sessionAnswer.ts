import { itemKindOf } from '../content/index';
import { heardWords } from './candidates';
import { isSentenceId } from './ids';
import { applyAnswer, newProgress } from './leitner';
import { askedBefore } from './planner';
import { gradeFromAttempts } from './stats';
import type {
  AnswerResult,
  CheckpointResult,
  EngineContext,
  EngineEvent,
  EpochMs,
  ItemId,
  ItemProgress,
  SessionRecord,
  SessionState,
  TaskGrade,
  TaskResult,
} from './types';

/** Wrong taps a task grade adds to its item's in-session error count (G15). */
const ERRORS: Readonly<Record<TaskGrade, number>> = {
  correct: 0,
  hinted: 0,
  secondTry: 1,
  wrong: 2,
};

/** The pending task's answer will count as hinted, also after the session was interrupted. */
export function hintGiven(state: SessionState): SessionState {
  const pending = state.tasks.at(-1);
  if (pending === undefined || pending.result !== null || pending.hinted) return state;
  return { ...state, tasks: [...state.tasks.slice(0, -1), { ...pending, hinted: true }] };
}

/**
 * Applies the answer of the pending task. Introduces task.introduces (engine record), grades a
 * graded task with the G5 day ledger (in a later session of the day an item asked in an earlier one
 * is only practised), counts in-session errors (G15): at maxErrorsPerItem the
 * item leaves the session and the next task is easy; a box-0 item answered non-correct comes
 * back later in the session (requeue); a correct answer takes it out of the requeue. A sentence
 * comes back another day: a few minutes later the child would know it by heart.
 * Throws when the result is not for the pending task or does not fit it (a grade for an
 * ungraded task, "ungraded" for a graded one, two attempts with one attemptNo: the attempts
 * store keeps one entry per attempt), or does not fit its attempts (an ungraded task logs none;
 * a graded one logs attempt 1, and its grade is what gradeFromAttempts gives).
 */
export function answerTask(
  ctx: EngineContext,
  state: SessionState,
  result: TaskResult,
): AnswerResult {
  const pending = state.tasks.at(-1);
  if (pending === undefined || pending.result !== null || pending.task.id !== result.taskId) {
    throw new Error(`answerTask: ${result.taskId} is not the pending task`);
  }
  const task = pending.task;
  if (task.graded === (result.answer === 'ungraded')) {
    throw new Error(`answerTask: answer "${result.answer}" does not fit task ${task.id}`);
  }
  const attemptNos = new Set(result.attempts.map((a) => a.attemptNo));
  if (attemptNos.size !== result.attempts.length) {
    throw new Error(`answerTask: task ${task.id} logs one entry per attempt (attemptNo)`);
  }
  const fitsAttempts =
    result.answer === 'ungraded'
      ? result.attempts.length === 0
      : attemptNos.has(1) && gradeFromAttempts(result.attempts) === result.answer;
  if (!fitsAttempts) {
    throw new Error(`answerTask: answer "${result.answer}" does not fit its attempts (${task.id})`);
  }
  const progress: Partial<Record<ItemId, ItemProgress>> = { ...state.progress };
  const changed = new Map<ItemId, ItemProgress>();
  const events: EngineEvent[] = [];
  if (task.introduces !== null && progress[task.introduces] === undefined) {
    const record = newProgress(
      task.introduces,
      itemKindOf(task.introduces),
      state.date,
      'engine',
      ctx.params,
    );
    progress[record.id] = record;
    changed.set(record.id, record);
    events.push({ type: 'introduced', item: record.id, step: task.step });
  }
  let { errors, removed, requeue, forceEasy, masteredInSession } = state;
  const before = progress[task.target];
  if (result.answer !== 'ungraded' && before !== undefined) {
    const after = applyAnswer(
      before,
      result.answer,
      {
        today: state.date,
        scheduled: task.scheduled,
        decided: askedBefore(state, before) > 0,
      },
      ctx.params,
    );
    progress[after.id] = after;
    changed.set(after.id, after);
    if (after.box !== before.box) {
      events.push({ type: 'boxChanged', item: after.id, from: before.box, to: after.box });
    }
    if (before.masteredAt === null && after.masteredAt !== null) {
      events.push({ type: 'mastered', item: after.id });
      masteredInSession = [...masteredInSession, after.id];
    }
    const count = (errors[after.id] ?? 0) + ERRORS[result.answer];
    errors = { ...errors, [after.id]: count };
    if (count >= ctx.params.session.maxErrorsPerItem && !removed.includes(after.id)) {
      removed = [...removed, after.id];
      requeue = requeue.filter((id) => id !== after.id);
      forceEasy = true;
      events.push({ type: 'leftSession', item: after.id });
    } else if (result.answer === 'correct') {
      requeue = requeue.filter((id) => id !== after.id);
    } else if (after.box === 0 && !isSentenceId(after.id) && !requeue.includes(after.id)) {
      requeue = [...requeue, after.id];
    }
  }
  return {
    state: {
      ...state,
      progress,
      attempts: [...state.attempts, ...result.attempts],
      tasks: [...state.tasks.slice(0, -1), { task, result }],
      errors,
      removed,
      requeue,
      forceEasy,
      masteredInSession,
    },
    changed: [...changed.values()],
    logged: result.attempts,
    events,
  };
}

/**
 * The checkpoint as its record keeps it: of the gate only the items that held the next step back. All
 * of them would be several kB in every record late in the program.
 */
function checkpointRecord(checkpoint: CheckpointResult | null): CheckpointResult | null {
  if (checkpoint === null) return null;
  const { gate } = checkpoint;
  return { ...checkpoint, gate: { ...gate, items: gate.items.filter(({ pass }) => !pass) } };
}

/**
 * The session record so far (§11.6). The app upserts it with endedAt null after every answer, so
 * an interrupted session still counts its new step for the day, and with the end time once the
 * reward is shown (G25: only then the session counts as done).
 */
export function sessionRecordOf(state: SessionState, endedAt: EpochMs | null): SessionRecord {
  const answered = state.tasks.filter((e) => e.result !== null);
  let graded = 0;
  let correct = 0;
  let e0Total = 0;
  let e0Correct = 0;
  for (const { task, result } of answered) {
    if (!task.graded || result === null || result.answer === 'ungraded') continue;
    const right = result.answer === 'correct' ? 1 : 0;
    if (task.exercise === 'E0_FIRST_SOUND_PIC') {
      e0Total += 1;
      e0Correct += right;
    } else {
      graded += 1;
      correct += right;
    }
  }
  const decision = state.block?.decision;
  const blockAnswered = answered.some((e) => e.task.source === 'new');
  const step = (kind: 'newStep' | 'continueStep') =>
    blockAnswered && decision?.kind === kind ? decision.step : null;
  return {
    id: state.id,
    date: state.date,
    kind: state.kind,
    length: state.length,
    startedAt: state.startedAt,
    endedAt,
    endReason: endedAt === null ? null : (state.end?.reason ?? 'complete'),
    tasks: answered.length,
    graded,
    correct,
    newStep: step('newStep'),
    continuedStep: step('continueStep'),
    introduced: answered.flatMap((e) => (e.task.introduces === null ? [] : [e.task.introduces])),
    heard: heardWords(answered),
    e0: { total: e0Total, correct: e0Correct },
    checkpoint: checkpointRecord(state.checkpoint),
    mastered: state.masteredInSession,
  };
}
