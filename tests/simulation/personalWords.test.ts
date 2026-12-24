// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isPersonalWord } from '../../src/content/personalWords';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { FAMILY } from '../personalWords.helper';
import { knownBefore, simulate, type DayReport, type SimulationOptions } from './simulate';

const ofParent = ({ introduced }: DayReport) => introduced.filter(isPersonalWord);

type Options = Partial<SimulationOptions> & { days: number };

/** The same child without the words of the parent and with them. */
async function playBoth(options: Options) {
  const [alone, family] = await Promise.all(
    [undefined, FAMILY].map((own) =>
      simulate({ p: 0.9, length: 'normal', seed: 1, ...options, ...(own && { own }) }),
    ),
  );
  if (alone === undefined || family === undefined) throw new Error('no result');
  expect([...alone.violations, ...family.violations].slice(0, 10)).toEqual([]);
  /** How many days later a step came because of the words; one that did not come: on the next day. */
  const late = [...alone.stepDays].map(
    ([step, day]) => (family.stepDays.get(step) ?? options.days + 1) - day,
  );
  return { days: family.days, steps: alone.stepDays.size, latest: Math.max(...late) };
}

// SPEC §6, G30: 18 words added on the first day, far more than a family needs
describe('words the parent added', () => {
  it.each([1, 2])(
    'seed %i: a new child reads MIMI, ALA and OLA in the third week, and learns letters as fast',
    async (seed) => {
      const { days, latest } = await playBoth({ seed, days: 60 });
      const early = days.slice(0, 21).flatMap(ofParent);
      expect(early.sort()).toEqual(['word:my-ala', 'word:my-mimi', 'word:my-ola']);
      // other answers: a step comes some days sooner or later with any other seed too
      expect(latest).toBeLessThanOrEqual(5);
    },
    120_000,
  );

  describe('a child on level 6, for whom most of them wait', () => {
    const known = knownBefore('6', DEFAULT_ENGINE_PARAMS);

    it.each(['lower', 'upper'] as const)(
      'gets one a day, and every step as soon as without them (%s)',
      async (letterCase) => {
        const { days, steps, latest } = await playBoth({ days: 40, known, letterCase });
        expect(days.slice(0, 5).map(ofParent)).toEqual([
          ['word:my-ala'],
          ['word:my-ola'],
          ['word:my-adam'],
          ['word:my-tomek'],
          ['word:my-mimi'],
        ]);
        expect(steps).toBeGreaterThan(6);
        expect(latest).toBeLessThanOrEqual(1);
      },
      120_000,
    );

    // one new word a day is all there is room for: a name comes on top of it, not in its place
    it('short sessions, 80% right: hardly later, and no review waits for weeks', async () => {
      const { days, steps, latest } = await playBoth({
        days: 60,
        known,
        p: 0.8,
        length: 'short',
      });
      expect(steps).toBeGreaterThan(6);
      expect(latest).toBeLessThanOrEqual(7);
      expect(Math.max(...days.map(({ longestWait }) => longestWait))).toBeLessThanOrEqual(10);
    }, 120_000);
  });
});
