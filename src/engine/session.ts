import { makeBlock } from './block';
import {
  blockTask,
  confusedCandidates,
  e0Candidates,
  fillCandidates,
  firstWordCandidates,
  readingBeforeReviews,
  requeueCandidates,
  reviewCandidates,
  sentenceCandidates,
  traceCandidates,
  wordToHearCandidates,
  wordsBeforeReviews,
} from './candidates';
import {
  makePlanner,
  planEasy,
  planEnding,
  planWarmup,
  sessionTasks,
  tryCandidates,
} from './planner';
import type { Planner } from './planner';
import { decideNewMaterial } from './program';
import { createRng } from './rng';
import { sessionAccuracy } from './stats';
import type {
  EngineContext,
  NextTaskResult,
  SessionClock,
  SessionEndReason,
  SessionState,
  Task,
} from './types';

export { sessionDots } from './planner';
export { answerTask, hintGiven, sessionRecordOf } from './sessionAnswer';
export { canResume, sessionForToday, startSession } from './sessionStart';
export type { TodaySession } from './sessionStart';

/**
 * The checkpoint (G6, §6.4-6.5): decides about new material from this session's answers so far.
 * A start plans the block. The first checkpoint is kept while re-checks (after a gate-only
 * refusal) are refused by the gate alone; a late start, or a re-check refused for another reason
 * (a weak day or the brake: no first word after it, decision 27), replaces it with its own
 * decision and task index.
 */
function runCheckpoint(pl: Planner): void {
  const { ctx, state } = pl;
  const { answers, correct } = sessionAccuracy(state);
  const result = decideNewMaterial({
    index: ctx.index,
    params: ctx.params,
    audio: ctx.audio,
    kind: state.kind,
    length: state.length,
    today: state.date,
    progress: state.progress,
    todaySessions: state.sessions.filter((s) => s.date === state.date),
    answers,
    correct,
    slotsLeft: sessionTasks(ctx.params, state) - pl.i,
    atTaskIndex: pl.i,
  });
  const decision = result.decision;
  if (decision.kind === 'none') {
    const gateAgain = state.checkpoint !== null && decision.reason === 'gate';
    pl.state = {
      ...state,
      checkpoint: gateAgain ? state.checkpoint : result,
      lateStartPending: decision.reason === 'gate' && ctx.params.unlock.lateStart,
    };
    return;
  }
  pl.state = {
    ...state,
    checkpoint: result,
    block: makeBlock(ctx.index, ctx.params, decision, state.length, ctx.tracing),
    lateStartPending: false,
  };
}

/**
 * Main planning (§11.3 step 9): up to weakDay.reviewsBeforeCheckpoint reviews, then the checkpoint
 * (and late-start re-checks while enough slots are left); then a block task, unless maxNewInRow
 * block tasks just ran; otherwise the first buildable of requeue, a letter to write (E9), E0 (spaced by
 * minGap), first words (firstWordsBeforeReviews), the sentence, a word of the parent to hear, reviews,
 * more first words, the sentence that had to wait for the reviews, confusions, fill and E0 as a last
 * resort; finally a block task even after maxNewInRow in a row.
 */
function planMain(pl: Planner): Task | null {
  const { params } = pl.ctx;
  const state = pl.state;
  if (state.checkpoint === null) {
    const beforeCheckpoint = state.tasks.filter(({ task }) => task.source !== 'warmup').length;
    if (beforeCheckpoint < params.weakDay.reviewsBeforeCheckpoint) {
      const task = tryCandidates(pl, reviewCandidates(pl));
      if (task !== null) return task;
    }
    runCheckpoint(pl);
  } else if (state.lateStartPending) {
    const slotsLeft = sessionTasks(params, state) - pl.i;
    if (slotsLeft >= params.unlock.lateStartMinSlots[state.length]) runCheckpoint(pl);
    else pl.state = { ...state, lateStartPending: false };
  }
  const fromBlock = blockTask(pl, false);
  if (fromBlock !== null) return fromBlock;
  const lastE0 = pl.state.tasks.findLast(({ task }) => task.exercise === 'E0_FIRST_SOUND_PIC');
  const e0Spaced = lastE0 === undefined || pl.i - lastE0.task.index - 1 >= params.session.minGap;
  const e0 = e0Candidates(pl);
  const sentences = sentenceCandidates(pl);
  const other = tryCandidates(pl, [
    ...requeueCandidates(pl),
    ...traceCandidates(pl),
    ...(e0Spaced ? e0 : []),
    ...wordsBeforeReviews(pl),
    ...(readingBeforeReviews(pl) ? sentences : []),
    ...wordToHearCandidates(pl),
    ...reviewCandidates(pl),
    ...firstWordCandidates(pl),
    ...sentences,
    ...confusedCandidates(pl),
    ...fillCandidates(pl),
    ...(e0Spaced ? [] : e0),
  ]);
  return other ?? blockTask(pl, true);
}

/**
 * The next task, or the end of the session (§11.3). Idempotent: an ended session returns its end
 * again and a pending task (no result yet) is returned again without advancing the RNG. The
 * returned state must be persisted (it holds the pending task and the RNG state). When nothing
 * else can be planned, the ending task comes next (SPEC §5.1 pt 5); `noMaterial` means that not
 * even the ending task could be built.
 */
export function nextTask(
  ctx: EngineContext,
  state: SessionState,
  clock: SessionClock,
): NextTaskResult {
  if (state.end !== null) return { state, kind: 'end', reason: state.end.reason };
  const last = state.tasks.at(-1);
  if (last !== undefined && last.result === null) {
    if (ctx.tracing || last.task.source !== 'trace')
      return { state, kind: 'task', task: last.task };
    // the parent has switched writing off, perhaps because the child is stuck on this letter
    return nextTask(ctx, { ...state, tasks: state.tasks.slice(0, -1) }, clock);
  }
  const { session } = ctx.params;
  const i = state.tasks.length;
  const length = sessionTasks(ctx.params, state);
  const limit = session.timeLimitMs[state.length];
  // G25: a clock that starts again after a reload never takes the session back in time
  const activeMs = Math.max(state.activeMs, clock.activeMs);
  const end = (s: SessionState, reason: SessionEndReason): NextTaskResult => ({
    state: { ...s, activeMs, end: { reason } },
    kind: 'end',
    reason,
  });
  if (i >= length || last?.task.source === 'ending') return end(state, 'complete');
  if (activeMs >= limit) return end(state, 'timeLimit');
  const pl = makePlanner(ctx, state, createRng(state.rngState));
  let task: Task | null = null;
  if (i === length - 1 || activeMs >= limit - session.endingLeadMs) {
    task = planEnding(pl);
    if (task === null) return end(pl.state, i === 0 ? 'needsParent' : 'complete');
  } else {
    if (pl.state.forceEasy) task = planEasy(pl, 'easy');
    const warmups = pl.state.tasks.filter((e) => e.task.source === 'warmup').length;
    if (task === null && warmups < pl.state.warmupTarget && pl.state.checkpoint === null) {
      task = planWarmup(pl);
      // nothing qualifies: the warm-up ends early (G8)
      if (task === null) pl.state = { ...pl.state, warmupTarget: warmups };
    }
    task ??= planMain(pl);
    // the material ran out: the session still ends with an easy task when one can be built
    if (task === null && i > 0) task = planEnding(pl);
  }
  if (task === null) return end(pl.state, i === 0 ? 'needsParent' : 'noMaterial');
  return {
    state: {
      ...pl.state,
      activeMs,
      rngState: pl.rng.state(),
      forceEasy: task.source === 'easy' ? false : pl.state.forceEasy,
      tasks: [...pl.state.tasks, { task, result: null }],
    },
    kind: 'task',
    task,
  };
}
