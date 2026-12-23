import { itemKindOf } from '../content/index';
import type {
  ContentIndex,
  ItemId,
  LetterId,
  LevelId,
  PhonemeId,
  SentenceId,
  SmallId,
  SmallLetterDef,
  SyllableId,
  WordId,
} from './types';

/** Type guards over item ids (the kind is the id prefix, see itemKindOf). */
export function isLetterId(id: ItemId): id is LetterId {
  return itemKindOf(id) === 'letter';
}

export function isSmallId(id: ItemId): id is SmallId {
  return itemKindOf(id) === 'small';
}

export function isSyllableId(id: ItemId): id is SyllableId {
  return itemKindOf(id) === 'syllable';
}

export function isWordId(id: ItemId): id is WordId {
  return itemKindOf(id) === 'word';
}

export function isSentenceId(id: ItemId): id is SentenceId {
  return itemKindOf(id) === 'sentence';
}

export function isPhonemeId(id: ItemId): id is PhonemeId {
  return itemKindOf(id) === 'phoneme';
}

/** The small shape of a letter, when it is an item of its own (levels 1-5, G12). */
export function smallOf(index: ContentIndex, id: LetterId): SmallLetterDef | undefined {
  return index.smallLetters.get(`small:${id.slice('letter:'.length)}`);
}

/** The item is defined in the content (false after a content change removed it). */
export function itemExists(index: ContentIndex, id: ItemId): boolean {
  if (isLetterId(id)) return index.letters.has(id);
  if (isSmallId(id)) return index.smallLetters.has(id);
  if (isSyllableId(id)) return index.syllables.has(id);
  if (isWordId(id)) return index.words.has(id);
  if (isSentenceId(id)) return index.sentences.has(id);
  return index.phonemes.has(id);
}

/**
 * The item in writing, as the content has it: a small letter in lowercase, everything else (glyph,
 * syllable, also a loose one, word, sentence) in capitals; null for phonemes and unknown items.
 */
export function itemText(index: ContentIndex, id: ItemId): string | null {
  if (isLetterId(id)) return index.letters.get(id)?.glyph ?? null;
  if (isSmallId(id)) return index.smallLetters.get(id)?.glyph ?? null;
  if (isSyllableId(id)) return index.tiles.get(id)?.text ?? null;
  if (isWordId(id)) return index.words.get(id)?.text ?? null;
  if (isSentenceId(id)) return index.sentences.get(id)?.text ?? null;
  return null;
}

/** Program level of a letter, small letter or syllable; null for the other items. */
export function itemLevel(index: ContentIndex, id: ItemId): LevelId | null {
  if (isLetterId(id)) return index.letters.get(id)?.level ?? null;
  if (isSmallId(id)) return index.smallLetters.get(id)?.level ?? null;
  if (isSyllableId(id)) return index.syllables.get(id)?.level ?? null;
  return null;
}
