// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_PARAMS, paramsProblems } from '../../src/engine/params';
import type { EngineParams } from '../../src/engine/types';

const d = DEFAULT_ENGINE_PARAMS;

describe('DEFAULT_ENGINE_PARAMS', () => {
  it('holds the owner defaults D5 and the G5 intervals', () => {
    expect(d.pacing.maxNewStepsPerDay).toBe(1);
    expect(d.unlock).toMatchObject({
      window: 5,
      minFirstAttempts: 5,
      minAccuracy: 0.8,
      minCorrectDays: 2,
    });
    expect(d.brake.maxBox0Items).toBe(2);
    expect(d.weakDay).toEqual({ reviewsBeforeCheckpoint: 2, minAnswers: 5, minAccuracy: 0.6 });
    expect(d.leitner).toMatchObject({ intervalDays: [0, 1, 2, 4, 7, 14], up: 1, down: 2 });
    expect(d.session.length).toEqual({ short: 12, normal: 20 });
    expect(d.session.timeLimitMs).toEqual({ short: 360_000, normal: 600_000 });
  });

  it('holds the R3 additions and the departures declared in the plan (decisions 33-36)', () => {
    expect(d.unlock.bootstrapLetters).toBe(3);
    expect(d.brake.kinds).toEqual(['letter', 'small', 'syllable']);
    expect(d.words).toMatchObject({ delayDays: 1, e7PreferredFromBox: 2 });
    expect(d.session.maxSamePositionInRow).toBe(2);
    expect(d.options.e7).toBe(3);
  });

  it('is consistent', () => {
    expect(paramsProblems(d)).toEqual([]);
  });
});

describe('paramsProblems', () => {
  const cases: [string, EngineParams][] = [
    [
      'leitner.intervalDays',
      { ...d, leitner: { ...d.leitner, intervalDays: [0, 2, 1, 4, 7, 14] } },
    ],
    ['options must satisfy', { ...d, options: { ...d.options, learning: 5 } }],
    ['options.easy', { ...d, options: { ...d.options, easy: 1 } }],
    ['options.e7', { ...d, options: { ...d.options, e7: 5 } }],
    ['e7MinMatchingDistractors', { ...d, words: { ...d.words, e7MinMatchingDistractors: 3 } }],
    ['maxSamePositionInRow', { ...d, session: { ...d.session, maxSamePositionInRow: 0 } }],
    ['maxAppearancesNew', { ...d, session: { ...d.session, maxAppearancesNew: 3 } }],
    ['e0.doneMinAnswers', { ...d, e0: { ...d.e0, doneMinAnswers: 5 } }],
    ['e0.options', { ...d, e0: { ...d.e0, options: { few: 3, many: 2 } } }],
    [
      'lateStartMinSlots.short',
      { ...d, unlock: { ...d.unlock, lateStartMinSlots: { short: 2, normal: 7 } } },
    ],
    ['weak-day rule', { ...d, session: { ...d.session, warmupTasks: 2 } }],
    ['bootstrapLetters', { ...d, unlock: { ...d.unlock, bootstrapLetters: 1 } }],
    ['minFirstAttempts above', { ...d, unlock: { ...d.unlock, window: 4 } }],
  ];

  it.each(cases)('reports %s', (fragment, params) => {
    const problems = paramsProblems(params);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(fragment);
  });
});
