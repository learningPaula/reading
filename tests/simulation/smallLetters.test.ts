// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type { LetterCase, SessionLength } from '../../src/engine/types';
import { knownBefore, simulate, simulationIndex as index } from './simulate';

const DAYS = 30;
const smallSteps = index.content.steps.filter(({ small }) => small.length > 0).map(({ id }) => id);

const play = (seed: number, length: SessionLength, letterCase: LetterCase) =>
  simulate({
    p: 0.9,
    length,
    seed,
    days: DAYS,
    known: knownBefore('5b', DEFAULT_ENGINE_PARAMS),
    letterCase,
  });

// Z5: small letters come after level 5, and must not hold up what follows them for long
describe('small letters: a child who has mastered levels 1-5 in capitals', () => {
  it.each([
    [1, 'normal', 'lower', 21],
    [2, 'normal', 'both', 21],
    [3, 'short', 'lower', DAYS],
  ] as const)(
    'seed %i, %s sessions, "%s": all 8 steps begin by day %i; no violations',
    async (seed, length, letterCase, by) => {
      const { stepDays, violations } = await play(seed, length, letterCase);
      expect(violations.slice(0, 10)).toEqual([]);
      const late = smallSteps.filter((id) => (stepDays.get(id) ?? Infinity) > by);
      expect(late).toEqual([]);
      // one after another, in the order of the program
      expect([...stepDays.keys()].slice(0, smallSteps.length)).toEqual(smallSteps);
    },
    120_000,
  );

  it('with capitals only the program goes on with level 6 at once', async () => {
    const { stepDays, days, violations } = await play(1, 'normal', 'upper');
    expect(violations.slice(0, 10)).toEqual([]);
    expect([...stepDays.keys()][0]).toBe('step:clusters');
    expect(
      days.flatMap(({ introduced }) => introduced).filter((id) => id.startsWith('small:')),
    ).toEqual([]);
  }, 120_000);
});
