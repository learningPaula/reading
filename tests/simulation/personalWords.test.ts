// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isPersonalWord } from '../../src/content/personalWords';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type { SessionLength } from '../../src/engine/types';
import { FAMILY, own } from '../personalWords.helper';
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
  // other answers: a step comes some days sooner or later with any other seed too
  const days = [...alone.stepDays].map(
    ([step, day]) => (family.stepDays.get(step) ?? options.days + 1) - day,
  );
  return {
    days: family.days,
    steps: alone.stepDays.size,
    /** How many days later the steps came because of the words, on average. */
    later: days.reduce((a, b) => a + b, 0) / days.length,
  };
}

// SPEC §6, G30: 18 words added on the first day, far more than a family needs
describe('words the parent added', () => {
  it.each([1, 2])(
    'seed %i: a new child reads MIMI, ALA and OLA in the third week, and learns letters as fast',
    async (seed) => {
      const { days, later } = await playBoth({ seed, days: 60 });
      const early = days.slice(0, 21).flatMap(ofParent);
      expect(early.sort()).toEqual(['word:my-ala', 'word:my-mimi', 'word:my-ola']);
      expect(later).toBeLessThanOrEqual(4);
    },
    120_000,
  );

  describe('a child on level 6, for whom most of them wait', () => {
    const known = knownBefore('6', DEFAULT_ENGINE_PARAMS);

    it.each(['lower', 'upper'] as const)(
      'gets one a day, and every step as soon as without them (%s)',
      async (letterCase) => {
        const { days, steps, later } = await playBoth({ days: 40, known, letterCase });
        expect(days.slice(0, 5).map(ofParent)).toEqual([
          ['word:my-ala'],
          ['word:my-ola'],
          ['word:my-adam'],
          ['word:my-tomek'],
          ['word:my-mimi'],
        ]);
        expect(steps).toBeGreaterThan(6);
        expect(later).toBeLessThanOrEqual(1);
      },
      120_000,
    );

    // one new word a day is all there is room for: a name comes on top of it, not in its place
    it('short sessions, 80% right: a week later, and no review waits for weeks', async () => {
      const { days, steps, later } = await playBoth({ days: 60, known, p: 0.8, length: 'short' });
      expect(steps).toBeGreaterThan(6);
      expect(later).toBeLessThanOrEqual(7);
      expect(Math.max(...days.map(({ longestWait }) => longestWait))).toBeLessThanOrEqual(10);
    }, 120_000);
  });

  describe('that the child cannot read yet', () => {
    const { hearAgainDays } = DEFAULT_ENGINE_PARAMS.own;
    /** On which days it heard them, counted from the first one on which it could. */
    async function heard(text: string, options: Options & { length: SessionLength }) {
      const word = own(text);
      const letter = `letter:${text.charAt(0).toLowerCase()}`;
      const { days, violations } = await simulate({ p: 0.9, seed: 1, ...options, own: [word] });
      expect(violations.slice(0, 10)).toEqual([]);
      const met = days.find(({ introduced }) => introduced.some((id) => id === letter));
      const from = Math.max(met?.day ?? 1, options.ownFrom ?? 1);
      return days.filter((day) => day.heard.includes(word.id)).map(({ day }) => day - from);
    }

    it.each([
      ['normal', 'KASIA', 1],
      ['normal', 'MAMUSIA', 30],
      ['short', 'TOMEK', 1],
      ['short', 'MAMUSIA', 40],
    ] as const)(
      '%s sessions: it hears %s (added on day %i) at once, and then every two weeks',
      async (length, text, ownFrom) => {
        const on = await heard(text, { length, ownFrom, days: 70 });
        expect(on[0]).toBeLessThanOrEqual(1);
        expect(on.length).toBeGreaterThan(2);
        // by chance also in a task that would have had a word of the program
        const breaks = on.slice(1).map((day, i) => day - (on[i] ?? 0));
        expect(Math.max(...breaks)).toBeLessThanOrEqual(hearAgainDays + 2);
      },
      120_000,
    );
  });
});
