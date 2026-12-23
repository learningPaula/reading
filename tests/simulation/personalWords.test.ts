// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isPersonalWord } from '../../src/content/personalWords';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { FAMILY } from '../personalWords.helper';
import { knownBefore, simulate, type DayReport, type SimulationOptions } from './simulate';

const ofParent = ({ introduced }: DayReport) => introduced.filter(isPersonalWord);

async function play(options: Omit<SimulationOptions, 'p' | 'length'>) {
  const result = await simulate({ p: 0.9, length: 'normal', ...options });
  expect(result.violations.slice(0, 10)).toEqual([]);
  return { ...result, met: result.days.flatMap(ofParent) };
}

// SPEC §6, G30: 18 words added on the first day, far more than a family needs
describe('words the parent added', () => {
  it.each([1, 2])(
    'seed %i: a new child reads MIMI, ALA and OLA in the third week, and learns letters as fast',
    async (seed) => {
      const { days, stepDays } = await play({ seed, days: 60, own: FAMILY });
      const early = days.slice(0, 21).flatMap(ofParent);
      expect(early.sort()).toEqual(['word:my-ala', 'word:my-mimi', 'word:my-ola']);
      const before = await play({ seed, days: 60 });
      expect(stepDays.size).toBeGreaterThanOrEqual(before.stepDays.size - 1);
    },
    120_000,
  );

  it.each(['lower', 'upper'] as const)(
    'a child on level 6 gets one a day, and the program goes on (%s)',
    async (letterCase) => {
      const known = knownBefore('6', DEFAULT_ENGINE_PARAMS);
      const { days, stepDays } = await play({ seed: 1, days: 40, known, letterCase, own: FAMILY });
      expect(days.slice(0, 5).map(ofParent)).toEqual([
        ['word:my-ala'],
        ['word:my-ola'],
        ['word:my-adam'],
        ['word:my-tomek'],
        ['word:my-mimi'],
      ]);
      const before = await play({ seed: 1, days: 40, known, letterCase });
      expect(stepDays.size).toBeGreaterThanOrEqual(before.stepDays.size - 2);
    },
    120_000,
  );
});
