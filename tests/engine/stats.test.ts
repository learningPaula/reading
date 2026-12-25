// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/engine/dates';
import {
  confusions,
  e0Status,
  firstAttemptStats,
  gradeFromAttempts,
  sessionAccuracy,
} from '../../src/engine/stats';
import {
  PARAMS,
  TODAY,
  attempt,
  deepFreeze,
  e0Task,
  e2Task,
  entry,
  item,
  recentOf,
  sessionRecord,
  sessionState,
} from './fixtures';

describe('gradeFromAttempts', () => {
  it('maps attempts to the task grade', () => {
    expect(gradeFromAttempts([attempt()])).toBe('correct');
    expect(gradeFromAttempts([attempt({ hintUsed: true })])).toBe('hinted');
    expect(
      gradeFromAttempts([attempt({ correct: false }), attempt({ attemptNo: 2, correct: true })]),
    ).toBe('secondTry');
    expect(
      gradeFromAttempts([attempt({ correct: false }), attempt({ attemptNo: 2, correct: false })]),
    ).toBe('wrong');
    expect(gradeFromAttempts([attempt({ correct: false })])).toBe('wrong');
  });

  it('throws without a first attempt', () => {
    expect(() => gradeFromAttempts([])).toThrow(/no first attempt/);
  });
});

describe('firstAttemptStats', () => {
  it('reads the last unlock.window first attempts', () => {
    expect(firstAttemptStats(item('letter:a', { recent: recentOf('11101') }), PARAMS)).toEqual({
      count: 5,
      correct: 4,
      accuracy: 0.8,
    });
    const narrow = { ...PARAMS, unlock: { ...PARAMS.unlock, window: 3 } };
    expect(firstAttemptStats(item('letter:a', { recent: recentOf('00111') }), narrow)).toEqual({
      count: 3,
      correct: 3,
      accuracy: 1,
    });
    expect(firstAttemptStats(item('letter:a'), PARAMS).accuracy).toBe(0);
  });
});

describe('confusions (G15)', () => {
  const wrong = (daysAgo: number, overrides = {}) =>
    attempt({
      date: addDays(TODAY, -daysAgo),
      target: 'letter:m',
      chosen: 'letter:l',
      correct: false,
      ...overrides,
    });

  it('counts wrong attempts of the last 14 days in both directions', () => {
    const map = confusions(deepFreeze([wrong(13), wrong(0), wrong(14)]), TODAY, PARAMS);
    expect(map.get('letter:m')?.get('letter:l')).toBe(2);
    expect(map.get('letter:l')?.get('letter:m')).toBe(2);
  });

  it('ignores correct attempts, pairs of different kinds, self pairs and future days', () => {
    const map = confusions(
      [
        wrong(1, { correct: true }),
        wrong(1, { chosen: 'syl:ma' }),
        wrong(1, { chosen: 'letter:m' }),
        wrong(-1),
      ],
      TODAY,
      PARAMS,
    );
    expect(map.size).toBe(0);
  });

  it('pairs the expected slot part with the chosen tile in E6', () => {
    const map = confusions(
      [
        wrong(1, {
          exercise: 'E6_BUILD_WORD',
          target: 'word:lama',
          expected: 'syl:la',
          chosen: 'syl:ma',
        }),
      ],
      TODAY,
      PARAMS,
    );
    expect(map.get('syl:la')?.get('syl:ma')).toBe(1);
    expect(map.has('word:lama')).toBe(false);
  });
});

describe('sessionAccuracy (weak day, G6)', () => {
  it('counts graded answered non-E0 tasks; only "correct" is correct', () => {
    const state = sessionState({
      tasks: [
        entry(e2Task({ id: 'a' }), 'correct'),
        entry(e2Task({ id: 'b' }), 'hinted'),
        entry(e2Task({ id: 'c' }), 'secondTry'),
        entry(e0Task({ id: 'd' }), 'correct'),
        entry(e2Task({ id: 'e', graded: false }), 'ungraded'),
        entry(e2Task({ id: 'f' }), null),
      ],
    });
    expect(sessionAccuracy(state)).toEqual({ answers: 3, correct: 1 });
  });
});

describe('e0Status (G8 side path)', () => {
  const withE0 = (date: string, total: number, correct: number) =>
    sessionRecord({ id: date, date, e0: { total, correct } });

  it('is not done after two sessions with E0', () => {
    expect(e0Status([withE0('2027-01-01', 2, 2), withE0('2027-01-02', 2, 2)], PARAMS).done).toBe(
      false,
    );
  });

  it('is done when the last three sessions with E0 reach 80% over at least 3 answers', () => {
    const sessions = [
      withE0('2027-01-03', 1, 1),
      withE0('2027-01-01', 1, 1),
      withE0('2027-01-02', 1, 1),
    ];
    expect(e0Status(sessions, PARAMS)).toEqual({ done: true, sessionsWithE0: 3, accuracy: 1 });
  });

  it('is not done at 2 of 3 correct', () => {
    const sessions = [
      withE0('2027-01-01', 1, 1),
      withE0('2027-01-02', 1, 0),
      withE0('2027-01-03', 1, 1),
    ];
    expect(e0Status(sessions, PARAMS).done).toBe(false);
  });

  it('ignores sessions without E0 and looks only at the last three with E0, by date', () => {
    const sessions = [
      withE0('2027-01-05', 2, 2),
      withE0('2027-01-01', 2, 0),
      withE0('2027-01-03', 0, 0),
      withE0('2027-01-04', 2, 2),
      withE0('2027-01-02', 2, 2),
    ];
    expect(e0Status(sessions, PARAMS)).toEqual({ done: true, sessionsWithE0: 4, accuracy: 1 });
  });

  it('of one day looks at the latest three: the store reads „#10” before „#7”', () => {
    const at = (n: number, correct: number) =>
      sessionRecord({
        id: `${TODAY}#${String(n)}`,
        date: TODAY,
        startedAt: n,
        e0: { total: 2, correct },
      });
    const read = [at(10, 2), at(7, 0), at(8, 2), at(9, 2)];
    expect(e0Status(read, PARAMS)).toEqual({ done: true, sessionsWithE0: 4, accuracy: 1 });
  });
});
