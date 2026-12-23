// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { levelIndex } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type { ItemId, StepId } from '../../src/engine/types';
import { isWordId } from './childModel';
import { knownBefore, simulate, simulationIndex as index } from './simulate';

const DAYS = 100;
/** So many words of a step (or all it has) the child meets within so many days of its start. */
const WORDS = 4;
const SOON = 10;

const later = index.content.steps.filter((step) => levelIndex(step.level) >= levelIndex('6'));
const stepOf = new Map<ItemId, StepId>(
  index.content.steps.flatMap((step) =>
    [...(step.letter === null ? [] : [step.letter]), ...step.syllables].map(
      (id): [ItemId, StepId] => [id, step.id],
    ),
  ),
);
/** The step after which a word can be read: the last of those that teach its parts. */
const stepOfWord = new Map<ItemId, StepId | undefined>(
  [...index.wordNeeds].map(([word, needs]) => [
    word,
    later.findLast((step) => needs.some((id) => stepOf.get(id) === step.id))?.id,
  ]),
);

// SPEC §4: after level 5 the program goes on. Reviews of what the child already knows must leave
// room for the new letters, and for words made of them.
describe('levels 6 and 7: 100 days of a child who has mastered levels 1-5', () => {
  const known = knownBefore('6', DEFAULT_ENGINE_PARAMS);

  it.each([1, 2])(
    'seed %i: every step comes, its first words soon after it; no violations',
    async (seed) => {
      const result = await simulate({ p: 0.9, length: 'normal', seed, days: DAYS, known });
      expect(result.violations.slice(0, 10)).toEqual([]);
      const { stepDays, days } = result;
      expect(later.map(({ id }) => id).filter((id) => !stepDays.has(id))).toEqual([]);
      const slow = later.flatMap(({ id }) => {
        const start = stepDays.get(id) ?? DAYS;
        const met = days
          .filter(({ day }) => day <= start + SOON)
          .flatMap(({ introduced }) => introduced.filter((item) => stepOfWord.get(item) === id));
        const all = [...stepOfWord.values()].filter((step) => step === id).length;
        const enough = Math.min(WORDS, all);
        return met.length < enough ? [`${id}: ${String(met.length)} words of ${String(all)}`] : [];
      });
      expect(slow).toEqual([]);
    },
    120_000,
  );

  // 12 tasks a day cannot hold every review: new words must not push the others back for weeks
  it('short sessions, 80% right: new words come, and nothing in learning waits over 10 days', async () => {
    const result = await simulate({ p: 0.8, length: 'short', seed: 1, days: 160, known });
    expect(result.violations.slice(0, 10)).toEqual([]);
    expect(Math.max(...result.days.map(({ longestWait }) => longestWait))).toBeLessThanOrEqual(10);
    const words = result.days.flatMap(({ introduced }) => introduced.filter(isWordId));
    expect(words.length).toBeGreaterThan(90);
  }, 120_000);
});
