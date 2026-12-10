import type { Content, ContentIndex, ItemId, ItemKind, LetterId, LevelId, WordId } from './types';

/** Program levels in teaching order. Compare levels with levelIndex(), never as strings. */
export const LEVEL_ORDER: readonly LevelId[] = ['0', '1', '2', '2b', '3', '3b', '4', '5'];

/** Position of a level in LEVEL_ORDER ("2b" comes after "2" and before "3"). */
export function levelIndex(level: LevelId): number {
  return LEVEL_ORDER.indexOf(level);
}

/** Kind of an item from its id prefix (`letter:`, `syl:`, `word:`, `phon:`). */
export function itemKindOf(id: ItemId): ItemKind {
  if (id.startsWith('letter:')) return 'letter';
  if (id.startsWith('syl:')) return 'syllable';
  if (id.startsWith('word:')) return 'word';
  if (id.startsWith('phon:')) return 'phoneme';
  throw new Error(`Unknown item id: ${id}`);
}

/** Lookup tables built once from the content (pure; the content is not copied or changed). */
export function indexContent(content: Content): ContentIndex {
  const e3CueWords = new Map<LetterId, readonly WordId[]>(
    content.letters.map((letter) => [
      letter.id,
      content.words
        .filter((word) => word.firstSound === letter.phoneme && word.text.startsWith(letter.glyph))
        .map((word) => word.id),
    ]),
  );
  return {
    content,
    letters: new Map(content.letters.map((letter) => [letter.id, letter])),
    lettersByGlyph: new Map(content.letters.map((letter) => [letter.glyph, letter])),
    syllables: new Map(content.syllables.map((syllable) => [syllable.id, syllable])),
    words: new Map(content.words.map((word) => [word.id, word])),
    phonemes: new Map(content.phonemes.map((phoneme) => [phoneme.id, phoneme])),
    steps: new Map(content.steps.map((step) => [step.id, step])),
    stepOrder: new Map(content.steps.map((step, position) => [step.id, position])),
    e3CueWords,
  };
}
