import { isLetterId } from './ids';
import { addDays } from './dates';
import { itemState } from './leitner';
import { availableWords, programStatus } from './program';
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
  /** Its spelling comes later: the letters not mastered yet, the level of the program, and the child's. */
  | { kind: 'later'; letters: readonly string[]; level: number; now: number }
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
  // as the parent spells it: the NI of ANIA is N and I
  const spelled = word.graphemes
    .flatMap((sign) => (index.lettersByGlyph.has(sign) ? [sign] : [...sign]))
    .flatMap((glyph) => index.lettersByGlyph.get(glyph)?.id ?? []);
  // SI comes with Ś: the word has no such letter, but waits for it once the child is learning it
  const met = (index.wordNeeds.get(id) ?? []).filter(isLetterId).filter((need) => progress[need]);
  const waiting = [...new Set([...spelled, ...met])].filter(
    (letter) => progress[letter]?.masteredAt == null,
  );
  return {
    kind: 'later',
    letters: waiting.flatMap((letter) => index.letters.get(letter)?.glyph ?? []),
    level: Number.parseInt(word.level, 10),
    now: Number.parseInt(programStatus(index, progress).currentLevel ?? '1', 10),
  };
}
