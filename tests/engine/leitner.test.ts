// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/engine/dates';
import {
  applyAnswer,
  applyKnownLetters,
  intervalDays,
  isDue,
  itemState,
  newProgress,
  progressRecords,
} from '../../src/engine/leitner';
import type { Box, ItemProgress, TaskGrade } from '../../src/engine/types';
import { PARAMS, TODAY, TOMORROW, YESTERDAY, deepFreeze, item, progressOf } from './fixtures';

const D = TODAY;

function answer(
  p: ItemProgress,
  grades: readonly TaskGrade[],
  day: string = D,
  scheduled = true,
): ItemProgress {
  return grades.reduce(
    (acc, grade) => applyAnswer(deepFreeze(acc), grade, { today: day, scheduled }, PARAMS),
    p,
  );
}

/** Answers in a later session of the day: an earlier one has graded the item. */
const practise = (p: ItemProgress, ...grades: TaskGrade[]): ItemProgress =>
  grades.reduce(
    (acc, grade) =>
      applyAnswer(deepFreeze(acc), grade, { today: D, scheduled: false, decided: true }, PARAMS),
    p,
  );

describe('newProgress', () => {
  it('starts an engine item in box 0, due today, with an empty history', () => {
    expect(newProgress('letter:m', 'letter', D, 'engine', PARAMS)).toEqual({
      id: 'letter:m',
      kind: 'letter',
      box: 0,
      dueDate: D,
      introducedAt: D,
      introducedBy: 'engine',
      correctDays: [],
      recent: [],
      gradedCount: 0,
      day: null,
      masteredAt: null,
    });
  });

  it('starts a parent-known letter in box known.initialBox (Z4)', () => {
    const p = newProgress('letter:m', 'letter', D, 'parent', PARAMS);
    expect(p.box).toBe(3);
    expect(p.introducedBy).toBe('parent');
    expect(itemState(p, PARAMS)).toBe('learning');
  });
});

describe('applyAnswer (G5 day ledger)', () => {
  it('1: five correct answers on the intro day give box 1, due tomorrow', () => {
    const p = answer(newProgress('letter:m', 'letter', D, 'engine', PARAMS), [
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
    ]);
    expect(p.box).toBe(1);
    expect(p.dueDate).toBe(TOMORROW);
    expect(p.correctDays).toEqual([D]);
    expect(p.gradedCount).toBe(5);
  });

  it('2: correct, wrong, wrong on a box-1 day drops once from the start of the day', () => {
    const p = answer(item('letter:m', { box: 1 }), ['correct', 'wrong', 'wrong']);
    expect(p.box).toBe(0);
    expect(p.dueDate).toBe(TOMORROW);
    expect(p.day).toEqual({ date: D, startBox: 1, graded: 3, rose: false, dropped: true });
  });

  it('3: a second try on a due box-4 item keeps the box and makes it due tomorrow', () => {
    const p = answer(item('letter:m', { box: 4 }), ['secondTry', 'correct']);
    expect(p.box).toBe(4);
    expect(p.dueDate).toBe(TOMORROW);
    const nextDay = answer(p, ['correct'], TOMORROW);
    expect(nextDay.box).toBe(5);
    expect(nextDay.dueDate).toBe(addDays(TOMORROW, 14));
  });

  it('4: an unscheduled correct answer cannot raise the box but counts as a correct day', () => {
    const p = answer(item('letter:m', { box: 2, dueDate: addDays(D, 2) }), ['correct'], D, false);
    expect(p.box).toBe(2);
    expect(p.dueDate).toBe(addDays(D, 2));
    expect(p.correctDays).toEqual([D]);
    expect(p.recent).toEqual([{ date: D, correct: true }]);
  });

  it('4a: an unscheduled wrong answer lowers the box and makes it due tomorrow', () => {
    const p = answer(item('letter:m', { box: 2, dueDate: addDays(D, 2) }), ['wrong'], D, false);
    expect(p.box).toBe(0);
    expect(p.dueDate).toBe(TOMORROW);
  });

  it('5: reaching box 3 with two correct days masters the item once (G16 sticker)', () => {
    const p = answer(item('letter:m', { box: 2, correctDays: ['2027-01-07', YESTERDAY] }), [
      'correct',
    ]);
    expect(p.box).toBe(3);
    expect(itemState(p, PARAMS)).toBe('mastered');
    expect(p.masteredAt).toBe(D);
    const later = answer(p, ['wrong'], TOMORROW);
    expect(later.box).toBe(1);
    expect(itemState(later, PARAMS)).toBe('learning');
    expect(later.masteredAt).toBe(D);
    // mastered again on a later day: masteredAt keeps the first day
    const again = answer(answer(later, ['correct'], addDays(D, 2)), ['correct'], addDays(D, 4));
    expect(itemState(again, PARAMS)).toBe('mastered');
    expect(again.masteredAt).toBe(D);
  });

  it('6: a parent-known letter rises to 4 but stays learning until a 2nd correct day', () => {
    const known = newProgress('letter:m', 'letter', D, 'parent', PARAMS);
    const up = answer(known, ['correct']);
    expect(up.box).toBe(4);
    expect(up.dueDate).toBe(addDays(D, 7));
    expect(itemState(up, PARAMS)).toBe('learning');
    expect(answer(known, ['wrong']).box).toBe(1);
  });

  it('hinted and secondTry first answers leave the box unchanged', () => {
    expect(answer(item('letter:m', { box: 2 }), ['hinted']).box).toBe(2);
    expect(answer(item('letter:m', { box: 2 }), ['secondTry']).box).toBe(2);
  });

  it('a later correct answer cannot rise after a first non-correct one', () => {
    expect(answer(item('letter:m', { box: 2 }), ['hinted', 'correct']).box).toBe(2);
    expect(answer(item('letter:m', { box: 2 }), ['wrong', 'correct']).box).toBe(0);
  });

  it('a wrong answer after a rise cancels the rise; two wrong answers drop only once', () => {
    expect(answer(item('letter:m', { box: 3 }), ['correct', 'wrong']).box).toBe(1);
    expect(answer(item('letter:m', { box: 4 }), ['wrong', 'wrong']).box).toBe(2);
  });

  it('in a later session of the day an answer is practice: box and due date stay', () => {
    const risen = answer(item('letter:m', { box: 2 }), ['correct']);
    const later = practise(risen, 'wrong', 'secondTry', 'correct');
    expect(later).toMatchObject({ box: 3, dueDate: risen.dueDate });
    expect(later.day).toEqual({ date: D, startBox: 2, graded: 4, rose: true, dropped: false });
    // the gate of the next step still sees how it went
    expect(later.recent.map(({ correct }) => correct)).toEqual([true, false, false, true]);
    const missed = answer(item('letter:m', { box: 4 }), ['wrong']);
    const again = practise(missed, 'correct', 'wrong');
    expect(again).toMatchObject({ box: 2, dueDate: TOMORROW, correctDays: [D] });
    // tomorrow the box moves again
    expect(answer(again, ['correct'], TOMORROW).box).toBe(3);
    expect(answer(again, ['wrong'], TOMORROW).box).toBe(0);
  });

  it('a new day starts a new ledger', () => {
    const day1 = answer(item('letter:m', { box: 1 }), ['correct']);
    const day2 = answer({ ...day1, dueDate: TOMORROW }, ['correct'], TOMORROW);
    expect(day2.box).toBe(3);
    expect(day2.day?.startBox).toBe(2);
  });

  it('box 5 stays 5, and the breaks double with every further correct answer, up to 60 days', () => {
    const dueAfter = (days: number) => {
      const p = answer(item('letter:m', { box: 5, correctDays: [addDays(D, -days)] }), ['correct']);
      expect(p.box).toBe(5);
      return p.dueDate;
    };
    expect(answer(item('letter:m', { box: 5 }), ['correct']).dueDate).toBe(addDays(D, 14));
    // an answer outside the plan a few days ago never shortens the break
    expect([3, 14, 28, 56].map(dueAfter)).toEqual([14, 28, 56, 60].map((n) => addDays(D, n)));
  });

  it.each(['secondTry', 'hinted'] as const)(
    'box 5: after a miss (%s) the breaks start again from 14 days',
    (miss) => {
      const known = item('letter:m', { box: 5, correctDays: [addDays(D, -28)] });
      const missed = answer(known, [miss]);
      expect(missed).toMatchObject({ box: 5, dueDate: TOMORROW });
      const right = answer(missed, ['correct'], TOMORROW);
      expect(right).toMatchObject({ box: 5, dueDate: addDays(TOMORROW, 14) });
      const again = answer(right, ['correct'], right.dueDate);
      expect(again.dueDate).toBe(addDays(right.dueDate, 28));
    },
  );

  it.each(['wrong', 'secondTry', 'hinted'] as const)(
    'box 5: so do they after a miss (%s) in a later session of the day',
    (miss) => {
      const known = item('letter:m', { box: 5, correctDays: [addDays(D, -28)] });
      const right = answer(known, ['correct']);
      expect(right.dueDate).toBe(addDays(D, 56));
      expect(practise(right, 'correct').dueDate).toBe(right.dueDate);
      const missed = practise(right, miss, 'correct');
      expect(missed).toMatchObject({ box: 5, dueDate: addDays(D, 14) });
      const again = answer(missed, ['correct'], missed.dueDate);
      expect(again.dueDate).toBe(addDays(missed.dueDate, 28));
    },
  );

  it('a never-graded intro stays due; box 0 is never due again the same day', () => {
    const intro = newProgress('syl:ma', 'syllable', D, 'engine', PARAMS);
    expect(isDue(intro, D)).toBe(true);
    const after = answer(intro, ['secondTry']);
    expect(after.box).toBe(0);
    expect(isDue(after, D)).toBe(false);
  });

  it('keeps only the last unlock.window first attempts; hinted is not correct', () => {
    const p = answer(item('letter:m', { box: 1 }), [
      'correct',
      'hinted',
      'correct',
      'secondTry',
      'correct',
      'correct',
    ]);
    expect(p.recent.map((r) => r.correct)).toEqual([false, true, false, true, true]);
  });

  it('keeps correct days unique and sorted', () => {
    const p = answer(item('letter:m', { correctDays: [YESTERDAY, TOMORROW] }), [
      'correct',
      'correct',
    ]);
    expect(p.correctDays).toEqual([YESTERDAY, D, TOMORROW]);
  });
});

describe('itemState, isDue, intervalDays', () => {
  it('derives the state from box and correct days', () => {
    expect(itemState(undefined, PARAMS)).toBe('new');
    expect(itemState(item('letter:m', { box: 3, correctDays: [D] }), PARAMS)).toBe('learning');
    expect(itemState(item('letter:m', { box: 3, correctDays: [YESTERDAY, D] }), PARAMS)).toBe(
      'mastered',
    );
    expect(
      itemState(item('letter:m', { box: 2, correctDays: ['a', 'b', 'c', 'd', 'e'] }), PARAMS),
    ).toBe('learning');
  });

  it('is due on and after the due date', () => {
    expect(isDue(item('letter:m', { dueDate: D }), D)).toBe(true);
    expect(isDue(item('letter:m', { dueDate: YESTERDAY }), D)).toBe(true);
    expect(isDue(item('letter:m', { dueDate: TOMORROW }), D)).toBe(false);
  });

  it('reads the interval of each box from the params', () => {
    const boxes: readonly Box[] = [0, 1, 2, 3, 4, 5];
    expect(boxes.map((b) => intervalDays(b, PARAMS))).toEqual([0, 1, 2, 4, 7, 14]);
  });
});

describe('applyKnownLetters (Z4)', () => {
  it('creates parent records once and never touches existing ones', () => {
    const existing = item('letter:a', { box: 1 });
    const before = deepFreeze(progressOf(existing));
    const after = applyKnownLetters(before, ['letter:a', 'letter:m'], D, PARAMS);
    expect(after['letter:a']).toBe(existing);
    expect(after['letter:m']).toMatchObject({ box: 3, introducedBy: 'parent', dueDate: D });
    expect(applyKnownLetters(after, ['letter:a', 'letter:m'], TOMORROW, PARAMS)).toEqual(after);
  });
});

describe('progressRecords', () => {
  it('lists the records of a progress map', () => {
    const a = item('letter:a');
    const m = item('letter:m');
    expect(progressRecords(progressOf(a, m))).toEqual([a, m]);
    expect(progressRecords({})).toEqual([]);
  });
});
