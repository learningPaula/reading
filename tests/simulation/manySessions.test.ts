// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { progressRecords } from '../../src/engine/leitner';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { FAMILY } from '../personalWords.helper';
import {
  knownBefore,
  meetsProgressCriterion,
  simulate,
  simulationIndex,
  type SimulationOptions,
  type SimulationResult,
} from './simulate';

/** Without breaking a rule; a session without any task would be such a break too. */
async function play(options: SimulationOptions) {
  const result = await simulate(options);
  expect(result.violations.slice(0, 10)).toEqual([]);
  return result;
}

/** No later session is shorter than the very first one, when the child has only A. */
function expectEnoughToDo({ days }: SimulationResult) {
  const [first, ...later] = days.map(({ tasks }) => tasks);
  expect(Math.min(...later)).toBeGreaterThanOrEqual(first ?? Infinity);
}

const masteredLetters = ({ progress }: SimulationResult): number =>
  progressRecords(progress).filter((p) => p.kind === 'letter' && p.masteredAt !== null).length;

// By default ▶ has another session after every one. One a day is what the other simulations play.
describe('many sessions a day', () => {
  it.each([
    { seed: 1, length: 'normal' },
    { seed: 2, length: 'short' },
  ] as const)(
    'three a day for a month: no slower than one a day (seed $seed, $length)',
    async (options) => {
      const one = await play({ p: 0.85, ...options });
      const three = await play({ p: 0.85, ...options, perDay: 3 });
      expectEnoughToDo(three);
      expect(meetsProgressCriterion(simulationIndex, three)).toBe(true);
      expect(three.stepDays.size).toBeGreaterThan(one.stepDays.size);
    },
    120_000,
  );

  // Were a miss in a later session to lower the box, such a child would master next to nothing.
  it.each(['normal', 'short'] as const)(
    'a child right 6 times in 10: practice takes no letter away, nor is it a way around the rules (%s)',
    async (length) => {
      let one = 0;
      let three = 0;
      for (const seed of [1, 2, 3, 4]) {
        one += masteredLetters(await play({ p: 0.6, length, seed }));
        const result = await play({ p: 0.6, length, seed, perDay: 3 });
        three += masteredLetters(result);
        expect(result.stepDays.size).toBeLessThan(8);
        // now and then a session is shorter than the first one, as with one a day
        expect(Math.min(...result.days.map(({ tasks }) => tasks))).toBeGreaterThan(1);
      }
      expect(three).toBeGreaterThanOrEqual(one);
    },
    120_000,
  );

  it.each(['normal', 'short'] as const)(
    'eight a day from the first day on: always something to do (%s)',
    async (length) => {
      expectEnoughToDo(await play({ p: 0.85, length, seed: 4, perDay: 8, days: 6 }));
    },
    120_000,
  );

  it('a child on level 6 with words of the parent: every session is full, nothing waits', async () => {
    const known = knownBefore('6', DEFAULT_ENGINE_PARAMS);
    const options = { p: 0.85, length: 'normal', seed: 1, days: 20, known, own: FAMILY } as const;
    const one = await play(options);
    const three = await play({ ...options, perDay: 3 });
    expectEnoughToDo(three);
    expect(three.stepDays.size).toBeGreaterThan(one.stepDays.size);
    expect(Math.max(...three.days.map(({ longestWait }) => longestWait))).toBeLessThanOrEqual(3);
    // a word of the parent comes at most once a session, and never twice as new
    const mine = three.days.flatMap(({ introduced }) =>
      introduced.filter((id) => id.startsWith('word:my-')),
    );
    expect(new Set(mine).size).toBe(mine.length);
    expect(mine.length).toBeGreaterThan(8);
  }, 120_000);
});
