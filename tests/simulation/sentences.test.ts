// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { knownBefore, simulate, type DayReport, type SimulationOptions } from './simulate';

const WITHOUT = {
  ...DEFAULT_ENGINE_PARAMS,
  sentences: { ...DEFAULT_ENGINE_PARAMS.sentences, perSession: { short: 0, normal: 0 } },
};

const sentencesOf = ({ introduced }: DayReport) =>
  introduced.filter((id) => id.startsWith('sent:'));

async function play(options: Omit<SimulationOptions, 'p' | 'length'>) {
  const result = await simulate({ p: 0.9, length: 'normal', ...options });
  expect(result.violations.slice(0, 10)).toEqual([]);
  return { ...result, met: result.days.flatMap(sentencesOf) };
}

// SPEC §6 puts sentences at the end; here they come with the words they are made of
describe('sentences', () => {
  it.each([1, 2])(
    'seed %i: a new child reads the first one in the second month, and learns letters as fast',
    async (seed) => {
      const { days, met, stepDays } = await play({ seed, days: 60 });
      expect(days.find((day) => sentencesOf(day).length > 0)?.day).toBeLessThanOrEqual(40);
      expect(met.length).toBeGreaterThanOrEqual(12);
      const before = await play({ seed, days: 60, params: WITHOUT });
      expect(before.met).toEqual([]);
      expect(stepDays.size).toBeGreaterThanOrEqual(before.stepDays.size - 2);
    },
    120_000,
  );

  it('a child who read words before sentences came to the app gets one a day at once', async () => {
    const known = knownBefore('6', DEFAULT_ENGINE_PARAMS);
    const { days, met, stepDays } = await play({ seed: 1, days: 30, known });
    expect(days.slice(0, 1).flatMap(sentencesOf)).toHaveLength(1);
    expect(met.length).toBeGreaterThanOrEqual(20);
    const before = await play({ seed: 1, days: 30, known, params: WITHOUT });
    expect(stepDays.size).toBeGreaterThanOrEqual(before.stepDays.size - 2);
  }, 120_000);

  it('a child who always takes the hint still gets a new one every other day', async () => {
    const known = knownBefore('6', DEFAULT_ENGINE_PARAMS);
    const { met } = await play({ seed: 1, days: 30, known, bulb: 1 });
    expect(met.length).toBeGreaterThanOrEqual(12);
  }, 120_000);
});
