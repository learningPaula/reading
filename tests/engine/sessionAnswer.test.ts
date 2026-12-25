// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { answerTask, sessionRecordOf } from '../../src/engine/sessionAnswer';
import type {
  AnswerResult,
  AttemptLog,
  E1Task,
  ItemId,
  SessionState,
  SessionTaskEntry,
  StartDecision,
  Task,
  TaskAnswer,
} from '../../src/engine/types';
import { attemptsFor } from './drive';
import {
  EARLIER,
  TODAY,
  TOMORROW,
  attempt,
  ctxOf,
  deepFreeze,
  e0Task,
  e2Task,
  item,
  progressOf,
  sessionState,
} from './fixtures';

function e1Task(overrides: Partial<E1Task> = {}): E1Task {
  return {
    id: 's1#0',
    index: 0,
    exercise: 'E1_INTRO_LETTER',
    target: 'letter:m',
    graded: false,
    isNew: true,
    introduces: 'letter:m',
    step: 'step:m',
    scheduled: true,
    source: 'new',
    prompt: ['phr:to_jest_literka', 'ph:m', 'phr:jak', 'word:mis'],
    requiredAudio: [],
    display: ['M'],
    letter: 'letter:m',
    glyph: 'M',
    cueWord: 'word:mis',
    image: 'IMG_MIS',
    touches: 3,
    ...overrides,
  };
}

const pending = (task: Task): SessionTaskEntry => ({ task, result: null });
const done = (task: Task, answer: TaskAnswer): SessionTaskEntry => ({
  task,
  result: { taskId: task.id, answer, attempts: [], at: 0 },
});

/** Answers the pending task; by default with the attempts that give `grade`. */
function answer(state: SessionState, grade: TaskAnswer, attempts?: AttemptLog[]): AnswerResult {
  const last = state.tasks.at(-1);
  if (last === undefined) throw new Error('no task');
  const logged = attempts ?? (grade === 'ungraded' ? [] : attemptsFor(last.task, state, grade));
  return answerTask(ctxOf(), state, {
    taskId: last.task.id,
    answer: grade,
    attempts: logged,
    at: 5,
  });
}

/** The state after `result`, with one more pending task. */
function then(result: AnswerResult, task: Task): SessionState {
  return deepFreeze({ ...result.state, tasks: [...result.state.tasks, pending(task)] });
}

describe('answerTask: validation', () => {
  it('throws when the result is not for the pending task', () => {
    const ctx = ctxOf();
    const result = { taskId: 's1#0', answer: 'correct' as const, attempts: [], at: 0 };
    expect(() => answerTask(ctx, sessionState(), result)).toThrow(/not the pending task/);
    const answered = sessionState({ tasks: [done(e2Task(), 'correct')] });
    expect(() => answerTask(ctx, answered, result)).toThrow(/not the pending task/);
    const other = sessionState({ tasks: [pending(e2Task())] });
    expect(() => answerTask(ctx, other, { ...result, taskId: 's1#9' })).toThrow(/not the pending/);
  });

  it('throws when the answer does not fit the task', () => {
    expect(() => answer(sessionState({ tasks: [pending(e1Task())] }), 'correct')).toThrow(
      /does not fit/,
    );
    expect(() => answer(sessionState({ tasks: [pending(e2Task())] }), 'ungraded')).toThrow(
      /does not fit/,
    );
  });

  it('throws when two attempts share an attemptNo (one entry per attempt)', () => {
    const state = sessionState({ tasks: [pending(e2Task())] });
    expect(() => answer(state, 'correct', [attempt(), attempt()])).toThrow(/one entry per attempt/);
  });

  it('throws when a graded answer has no first attempt or is not what its attempts give', () => {
    const state = sessionState({ tasks: [pending(e2Task())] });
    const wrong = attempt({ correct: false, chosen: 'letter:o' });
    const fits = /does not fit its attempts/;
    expect(() => answer(state, 'correct', [])).toThrow(fits);
    expect(() => answer(state, 'correct', [attempt({ attemptNo: 2 })])).toThrow(fits);
    expect(() => answer(state, 'correct', [wrong])).toThrow(fits);
    expect(() => answer(state, 'correct', [attempt({ hintUsed: true })])).toThrow(fits);
    expect(() => answer(state, 'wrong', [wrong, attempt({ attemptNo: 2 })])).toThrow(fits);
    expect(answer(state, 'secondTry', [wrong, attempt({ attemptNo: 2 })]).logged).toHaveLength(2);
  });

  it('throws when an ungraded task logs an attempt', () => {
    const state = sessionState({ tasks: [pending(e1Task())] });
    expect(() => answer(state, 'ungraded', [attempt({ target: 'letter:m' })])).toThrow(
      /does not fit its attempts/,
    );
  });
});

describe('answerTask: introduction and grading', () => {
  it('introduces the item of an intro with an engine record and an event', () => {
    const r = answer(deepFreeze(sessionState({ tasks: [pending(e1Task())] })), 'ungraded');
    const record = item('letter:m', { introducedAt: TODAY });
    expect(r.changed).toEqual([record]);
    expect(r.state.progress['letter:m']).toEqual(record);
    expect(r.events).toEqual([{ type: 'introduced', item: 'letter:m', step: 'step:m' }]);
  });

  it('grades a graded intro right away: correct -> box 1, due tomorrow (G5)', () => {
    const task = e0Task({ introduces: 'phon:k' });
    const r = answer(deepFreeze(sessionState({ tasks: [pending(task)] })), 'correct');
    expect(r.changed).toHaveLength(1);
    expect(r.changed[0]).toMatchObject({ id: 'phon:k', box: 1, dueDate: TOMORROW });
    expect(r.events).toEqual([
      { type: 'introduced', item: 'phon:k', step: null },
      { type: 'boxChanged', item: 'phon:k', from: 0, to: 1 },
    ]);
  });

  it('raises a scheduled item once a day and reports its first mastery once', () => {
    const state = deepFreeze(
      sessionState({
        progress: progressOf(item('letter:a', { box: 2, correctDays: [EARLIER] })),
        tasks: [pending(e2Task())],
      }),
    );
    const first = answer(state, 'correct');
    expect(first.changed[0]).toMatchObject({ box: 3, masteredAt: TODAY });
    expect(first.events).toEqual([
      { type: 'boxChanged', item: 'letter:a', from: 2, to: 3 },
      { type: 'mastered', item: 'letter:a' },
    ]);
    expect(first.state.masteredInSession).toEqual(['letter:a']);
    const second = answer(then(first, e2Task({ id: 's1#3', index: 3 })), 'correct');
    expect(second.events).toEqual([]);
    expect(second.state.masteredInSession).toEqual(['letter:a']);
  });

  it('a miss lowers the box in the session that decided about it, not in a later one', () => {
    const risen = item('letter:a', {
      box: 2,
      dueDate: '2027-01-13',
      day: { date: TODAY, startBox: 1, graded: 2, rose: true, dropped: false },
    });
    const miss = (...before: SessionTaskEntry[]) =>
      answer(
        deepFreeze(
          sessionState({
            progress: progressOf(risen),
            tasks: [...before, pending(e2Task({ id: 's1#6', index: 6, scheduled: false }))],
          }),
        ),
        'wrong',
      );
    const [first, second] = [e2Task(), e2Task({ id: 's1#3', index: 3 })].map((task) =>
      done(task, 'correct'),
    ) as [SessionTaskEntry, SessionTaskEntry];
    expect(miss(first, second).changed[0]).toMatchObject({ box: 0, dueDate: TOMORROW });
    // one or both of today's answers came before this session
    for (const later of [miss(second), miss()]) {
      expect(later.changed[0]).toMatchObject({ box: 2, dueDate: risen.dueDate });
      expect(later.events).toEqual([{ type: 'leftSession', item: 'letter:a' }]);
    }
  });

  it('does not raise an item that was not scheduled', () => {
    const state = deepFreeze(
      sessionState({
        progress: progressOf(item('letter:a', { box: 2 })),
        tasks: [pending(e2Task({ scheduled: false }))],
      }),
    );
    const r = answer(state, 'correct');
    expect(r.changed[0]?.box).toBe(2);
    expect(r.events).toEqual([]);
  });

  it('appends the attempts and stores the result', () => {
    const attempts = [attempt({ correct: false, chosen: 'letter:o' }), attempt({ attemptNo: 2 })];
    const state = deepFreeze(
      sessionState({
        progress: progressOf(item('letter:a', { box: 1 })),
        attempts: [attempt({ date: EARLIER })],
        tasks: [pending(e2Task())],
      }),
    );
    const r = answer(state, 'secondTry', attempts);
    expect(r.logged).toEqual(attempts);
    expect(r.state.attempts).toEqual([...state.attempts, ...attempts]);
    expect(r.state.tasks[0]?.result).toEqual({
      taskId: 's1#0',
      answer: 'secondTry',
      attempts,
      at: 5,
    });
  });
});

describe('answerTask: in-session errors (G15)', () => {
  const boxZero = (task: Task) =>
    deepFreeze(sessionState({ progress: progressOf(item('letter:a')), tasks: [pending(task)] }));

  it('a wrong answer removes the item, forces an easy task and empties its requeue', () => {
    const state = deepFreeze({ ...boxZero(e2Task()), requeue: ['letter:a' as const] });
    const r = answer(state, 'wrong');
    expect(r.state.errors).toEqual({ 'letter:a': 2 });
    expect(r.state.removed).toEqual(['letter:a']);
    expect(r.state.requeue).toEqual([]);
    expect(r.state.forceEasy).toBe(true);
    expect(r.events).toContainEqual({ type: 'leftSession', item: 'letter:a' });
  });

  it('two second tries remove the item', () => {
    const first = answer(boxZero(e2Task()), 'secondTry');
    expect(first.state.removed).toEqual([]);
    const second = answer(then(first, e2Task({ id: 's1#3', index: 3 })), 'secondTry');
    expect(second.state.removed).toEqual(['letter:a']);
    expect(second.state.forceEasy).toBe(true);
  });

  it('requeues a box-0 item after a non-correct answer; a correct answer takes it out', () => {
    const first = answer(boxZero(e2Task()), 'hinted');
    expect(first.state.requeue).toEqual(['letter:a']);
    expect(first.state.removed).toEqual([]);
    const second = answer(then(first, e2Task({ id: 's1#3', index: 3 })), 'correct');
    expect(second.state.requeue).toEqual([]);
  });

  it('does not requeue an item above box 0', () => {
    const state = deepFreeze(
      sessionState({
        progress: progressOf(item('letter:a', { box: 2 })),
        tasks: [pending(e2Task())],
      }),
    );
    expect(answer(state, 'hinted').state.requeue).toEqual([]);
  });
});

describe('sessionRecordOf (§11.6)', () => {
  const decision = (kind: 'newStep' | 'continueStep'): StartDecision => ({
    kind,
    step: 'step:m',
    items: ['letter:m'],
  });

  it('counts answered tasks; graded and correct leave out E0 and ungraded tasks', () => {
    const state = sessionState({
      tasks: [
        done(e1Task(), 'ungraded'),
        done(e2Task({ id: 's1#1', index: 1 }), 'correct'),
        done(e2Task({ id: 's1#2', index: 2 }), 'wrong'),
        done(e0Task({ id: 's1#3', index: 3 }), 'correct'),
        pending(e2Task({ id: 's1#4', index: 4 })),
      ],
    });
    expect(sessionRecordOf(state, null)).toMatchObject({
      tasks: 4,
      graded: 2,
      correct: 1,
      e0: { total: 1, correct: 1 },
      introduced: ['letter:m'],
    });
  });

  it('sets newStep or continuedStep only once a block task has been answered', () => {
    const block = { decision: decision('newStep'), queue: [] };
    const before = sessionState({ block, tasks: [pending(e1Task())] });
    expect(sessionRecordOf(before, null).newStep).toBeNull();
    const after = sessionState({ block, tasks: [done(e1Task(), 'ungraded')] });
    expect(sessionRecordOf(after, null)).toMatchObject({ newStep: 'step:m', continuedStep: null });
    const continued = { ...after, block: { decision: decision('continueStep'), queue: [] } };
    expect(sessionRecordOf(continued, null)).toMatchObject({
      newStep: null,
      continuedStep: 'step:m',
    });
  });

  it('has no end reason while the session is not ended (G25)', () => {
    const state = sessionState({ end: { reason: 'timeLimit' } });
    expect(sessionRecordOf(state, null)).toMatchObject({ endedAt: null, endReason: null });
    expect(sessionRecordOf(state, 99)).toMatchObject({ endedAt: 99, endReason: 'timeLimit' });
    expect(sessionRecordOf(sessionState(), 99).endReason).toBe('complete');
  });

  it('keeps of the gate only what held the next step back: every session leaves a record', () => {
    const gateItem = (id: ItemId, pass: boolean) => ({
      id,
      firstAttempts: 5,
      accuracy: 1,
      correctDays: pass ? 2 : 1,
      pass,
    });
    const gate = {
      level: '2' as const,
      passed: false,
      bootstrap: false,
      items: [gateItem('letter:m', true), gateItem('syl:ma', false)],
    };
    const checkpoint: SessionState['checkpoint'] = {
      atTaskIndex: 5,
      answers: 5,
      correct: 5,
      weakDay: false,
      box0Items: 0,
      gate,
      decision: { kind: 'none', reason: 'gate' },
    };
    expect(sessionRecordOf(sessionState({ checkpoint }), 9).checkpoint).toEqual({
      ...checkpoint,
      gate: { ...gate, items: [gateItem('syl:ma', false)] },
    });
  });

  it('copies the identity, the checkpoint and the items mastered in the session', () => {
    const state = sessionState({ masteredInSession: ['letter:a'], startedAt: 7 });
    expect(sessionRecordOf(state, null)).toMatchObject({
      id: 's1',
      date: TODAY,
      kind: 'regular',
      length: 'normal',
      startedAt: 7,
      checkpoint: null,
      mastered: ['letter:a'],
    });
  });
});
