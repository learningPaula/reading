import { describe, expect, it } from 'vitest';
import { gradeFromAttempts } from '../../src/engine/stats';
import type { AttemptLog, ItemId } from '../../src/engine/types';
import {
  applyHint,
  buildDrop,
  buildTap,
  choiceTap,
  createBuild,
  createChoice,
  highlighted,
  idle,
  rightTile,
  taskResult,
  type AttemptMeta,
  type BuildState,
  type ChoiceState,
} from '../../src/session/taskMachine';

const meta: AttemptMeta = {
  sessionId: '2026-12-21#1',
  date: '2026-12-21',
  taskIndex: 3,
  exercise: 'E2_FIND_LETTER',
  target: 'letter:m',
  scheduled: true,
};
const options: ItemId[] = ['letter:a', 'letter:m', 'letter:u'];

function choice(): ChoiceState {
  return createChoice(meta, options, 1, 1000);
}

function taps(s: ChoiceState, ...indexes: number[]) {
  let state = s;
  const outcomes: string[] = [];
  indexes.forEach((index, i) => {
    const r = choiceTap(state, index, 2000 + i * 1000);
    state = r.state;
    outcomes.push(r.outcome);
  });
  return { state, outcomes };
}

describe('hints and interruptions', () => {
  it('the hint button makes the answer hinted without showing it; the idle hint shows it', () => {
    const helped = applyHint(choice());
    expect(highlighted(helped)).toBeNull();
    expect(taps(helped, 1).state.grade).toBe('hinted');
    const waited = idle(idle(idle(helped).state).state);
    expect(waited.hint).toBe(true);
    expect(highlighted(waited.state)).toBe(1);
  });

  it('continues from the errors made before an interruption', () => {
    const first = taps(choice(), 0).state;
    const again = createChoice(meta, options, 1, 9000, first.attempts);
    expect(again.disabled).toEqual([0]);
    expect(taps(again, 1).state.grade).toBe('secondTry');
    const second = taps(again, 2).state;
    const third = createChoice(meta, options, 1, 9000, second.attempts);
    expect([third.forced, highlighted(third)]).toEqual([true, 1]);
    expect(taps(third, 1).state.grade).toBe('wrong');
  });
});

describe('choice tasks', () => {
  it('a right first tap is correct and logs one attempt', () => {
    const { state, outcomes } = taps(choice(), 1);
    expect(outcomes).toEqual(['right']);
    expect(state.grade).toBe('correct');
    expect(state.attempts).toEqual([
      {
        at: 2000,
        date: '2026-12-21',
        sessionId: '2026-12-21#1',
        taskIndex: 3,
        exercise: 'E2_FIND_LETTER',
        target: 'letter:m',
        expected: null,
        chosen: 'letter:m',
        options,
        correct: true,
        attemptNo: 1,
        hintUsed: false,
        responseMs: 1000,
        scheduled: true,
      },
    ]);
  });

  it('a wrong tap greys the option out; a right second tap is secondTry', () => {
    const { state, outcomes } = taps(choice(), 0, 0, 1);
    expect(outcomes).toEqual(['wrong1', 'ignored', 'right']);
    expect(state.disabled).toEqual([0]);
    expect(state.grade).toBe('secondTry');
    expect(state.attempts.map((a) => [a.attemptNo, a.chosen, a.correct])).toEqual([
      [1, 'letter:a', false],
      [2, 'letter:m', true],
    ]);
  });

  it('after two errors only the right option reacts, then the task is wrong', () => {
    const first = taps(choice(), 0, 2);
    expect(first.outcomes).toEqual(['wrong1', 'wrong2']);
    expect(highlighted(first.state)).toBe(1);
    expect(first.state.grade).toBeNull();
    const { state, outcomes } = taps(first.state, 1);
    expect(outcomes).toEqual(['forcedRight']);
    expect(state.grade).toBe('wrong');
    expect(state.attempts).toHaveLength(2);
    expect(choiceTap(state, 1, 9000).outcome).toBe('ignored');
  });

  it('the third idle repeat highlights the answer and makes it hinted', () => {
    let s = choice();
    const hints: boolean[] = [];
    for (let i = 0; i < 3; i++) {
      const r = idle(s);
      s = r.state;
      hints.push(r.hint);
    }
    expect(hints).toEqual([false, false, true]);
    expect(highlighted(s)).toBe(1);
    const { state } = taps(s, 1);
    expect(state.grade).toBe('hinted');
    expect(state.attempts[0]?.hintUsed).toBe(true);
  });

  it('the E7 hint button makes a right answer hinted', () => {
    const { state } = taps(applyHint(choice()), 1);
    expect(state.grade).toBe('hinted');
  });

  it('every finished state gives a result the engine grades the same way', () => {
    for (const seq of [[1], [0, 1], [0, 2, 1], [2, 0, 1]]) {
      const { state } = taps(choice(), ...seq);
      const result = taskResult('t', state, 5000);
      expect(gradeFromAttempts(result.attempts)).toBe(result.answer);
    }
    expect(() => taskResult('t', choice(), 0)).toThrow('not finished');
  });
});

describe('build tasks (E6, tap to place)', () => {
  // MAMA from tiles [MA, LA, MA]: slots MA, MA
  const tiles: ItemId[] = ['syl:ma', 'syl:la', 'syl:ma'];
  const build = (): BuildState =>
    createBuild({ ...meta, exercise: 'E6_BUILD_WORD', target: 'word:mama' }, tiles, [0, 2], 1000);

  function tapAll(s: BuildState, ...indexes: number[]) {
    let state = s;
    const outcomes: string[] = [];
    for (const index of indexes) {
      const r = buildTap(state, index, 3000);
      state = r.state;
      outcomes.push(r.outcome);
    }
    return { state, outcomes };
  }

  it('fills the slots in order; either copy of a repeated syllable fits', () => {
    const { state, outcomes } = tapAll(build(), 2, 0);
    expect(outcomes).toEqual(['placed', 'right']);
    expect(state.placed).toEqual([2, 0]);
    expect(state.grade).toBe('correct');
    expect(state.attempts[0]).toMatchObject({
      expected: 'syl:ma',
      chosen: 'syl:ma',
      correct: true,
    });
  });

  it('a wrong tile stays out and is the first error; finishing then is secondTry', () => {
    const { state, outcomes } = tapAll(build(), 0, 1, 2);
    expect(outcomes).toEqual(['placed', 'wrong1', 'right']);
    expect(state.grade).toBe('secondTry');
    expect(state.attempts[0]).toMatchObject({
      attemptNo: 1,
      expected: 'syl:ma',
      chosen: 'syl:la',
      correct: false,
    });
    expect(gradeFromAttempts(state.attempts)).toBe('secondTry');
  });

  it('after the second error the right tile pulses and the task ends wrong', () => {
    const { state, outcomes } = tapAll(build(), 1, 1);
    expect(outcomes).toEqual(['wrong1', 'wrong2']);
    expect(rightTile(state)).toBe(0);
    expect(highlighted(state)).toBe(0);
    const end = tapAll(state, 2, 0, 2);
    expect(end.outcomes).toEqual(['ignored', 'placed', 'forcedRight']);
    expect(end.state.grade).toBe('wrong');
  });
});

describe('E6: a tile dropped on a slot', () => {
  const [DY, MA, LO] = [0, 1, 2];
  const lody = () =>
    createBuild(
      { ...meta, exercise: 'E6_BUILD_WORD', target: 'word:lody' },
      ['syl:dy', 'syl:ma', 'syl:lo'],
      [LO, DY],
      0,
    );

  it('is judged against that slot, in any order', () => {
    const a = buildDrop(lody(), DY, 1, 10);
    expect([a.outcome, a.state.placed]).toEqual(['placed', [null, DY]]);
    const b = buildTap(a.state, LO, 20);
    expect([b.outcome, b.state.grade, b.state.attempts.length]).toEqual(['right', 'correct', 1]);
    expect(gradeFromAttempts(b.state.attempts)).toBe('correct');
    const wrong = buildDrop(lody(), LO, 1, 10);
    expect(wrong.outcome).toBe('wrong1');
    expect(wrong.state.attempts[0]).toMatchObject({ chosen: 'syl:lo', expected: 'syl:dy' });
  });

  it('after two errors only the right tile goes in, into its own slot', () => {
    let s = buildDrop(lody(), MA, 0, 1).state;
    s = buildDrop(s, MA, 1, 2).state;
    expect(buildDrop(s, DY, 1, 3).outcome).toBe('ignored');
    expect(buildDrop(s, LO, 1, 3).state.placed).toEqual([LO, null]);
  });

  it('a filled slot takes nothing; equal tiles fit either slot (MAMA)', () => {
    const a = buildDrop(lody(), LO, 0, 1).state;
    expect(buildDrop(a, DY, 0, 2).outcome).toBe('ignored');
    const mama = createBuild(meta, ['syl:ma', 'syl:ma'], [0, 1], 0);
    expect(buildDrop(buildDrop(mama, 0, 1, 1).state, 1, 0, 2).outcome).toBe('right');
  });
});

describe('a task that was interrupted', () => {
  const options: ItemId[] = ['letter:m', 'letter:a'];
  const choice = (prior: AttemptLog[], hinted = false) =>
    createChoice({ ...meta, target: 'letter:a' }, options, 1, 0, prior, hinted);

  it('numbers restored errors again: one that was never stored leaves no gap', () => {
    const first = choiceTap(choice([]), 0, 10).state.attempts[0];
    if (first === undefined) throw new Error('no attempt');
    const restored = choice([{ ...first, attemptNo: 2 }]);
    expect(restored.forced).toBe(false);
    const done = choiceTap(restored, 1, 20).state;
    expect(done.attempts.map((a) => a.attemptNo)).toEqual([1, 2]);
    expect(done.grade).toBe('secondTry');
  });

  it('keeps a hint that was already given', () => {
    expect(choiceTap(choice([], true), 1, 10).state.grade).toBe('hinted');
  });
});
