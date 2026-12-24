import { isLetterId } from './ids';
import { addDays } from './dates';
import { itemState } from './leitner';
import { availableWords } from './program';
import type {
  ContentIndex,
  EngineParams,
  ItemState,
  LocalDate,
  ProgressMap,
  WordId,
} from './types';

/** How far the child is with a word of the parent (G30), for the list of these words in the panel. */
export type WordStage =
  /** Its spelling comes later: the level of the program, and the letters not mastered yet. */
  | { kind: 'later'; level: number; letters: readonly string[] }
  /** One of the next sessions brings it, once it is recorded. */
  | { kind: 'ready' }
  | { kind: Exclude<ItemState, 'new'> };

/** Null for a word the content does not have: damaged, or the program teaches it by now. */
export function stageOfWord(
  index: ContentIndex,
  id: WordId,
  progress: ProgressMap,
  today: LocalDate,
  params: EngineParams,
): WordStage | null {
  const word = index.words.get(id);
  if (word === undefined) return null;
  const state = itemState(progress[id], params);
  if (state !== 'new') return { kind: state };
  // what the child met today can be read tomorrow
  const soon = addDays(today, params.words.delayDays);
  if (availableWords(index, progress, soon, params).includes(id)) return { kind: 'ready' };
  const waiting = new Set(
    index.wordNeeds
      .get(id)
      ?.filter((need) => isLetterId(need) && progress[need]?.masteredAt == null)
      .map((need) => index.letters.get(need as `letter:${string}`)?.glyph),
  );
  return {
    kind: 'later',
    level: Number.parseInt(word.level, 10),
    letters: [...new Set(word.graphemes)].filter((grapheme) => waiting.has(grapheme)),
  };
}
