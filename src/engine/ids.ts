import { itemKindOf } from '../content/index';
import type {
  ContentIndex,
  ItemId,
  LetterId,
  LevelId,
  PhonemeId,
  SyllableId,
  WordId,
} from './types';

/** Type guards over item ids (the kind is the id prefix, see itemKindOf). */
export function isLetterId(id: ItemId): id is LetterId {
  return itemKindOf(id) === 'letter';
}

export function isSyllableId(id: ItemId): id is SyllableId {
  return itemKindOf(id) === 'syllable';
}

export function isWordId(id: ItemId): id is WordId {
  return itemKindOf(id) === 'word';
}

export function isPhonemeId(id: ItemId): id is PhonemeId {
  return itemKindOf(id) === 'phoneme';
}

/** The item is defined in the content (false after a content change removed it). */
export function itemExists(index: ContentIndex, id: ItemId): boolean {
  if (isLetterId(id)) return index.letters.has(id);
  if (isSyllableId(id)) return index.syllables.has(id);
  if (isWordId(id)) return index.words.has(id);
  return index.phonemes.has(id);
}

/** Text shown on a tile: glyph, syllable (also a loose one) or word; null for phonemes and unknown items. */
export function itemText(index: ContentIndex, id: ItemId): string | null {
  if (isLetterId(id)) return index.letters.get(id)?.glyph ?? null;
  if (isSyllableId(id)) return index.tiles.get(id)?.text ?? null;
  if (isWordId(id)) return index.words.get(id)?.text ?? null;
  return null;
}

/** Program level of a letter or syllable; null for words, phonemes and unknown items. */
export function itemLevel(index: ContentIndex, id: ItemId): LevelId | null {
  if (isLetterId(id)) return index.letters.get(id)?.level ?? null;
  if (isSyllableId(id)) return index.syllables.get(id)?.level ?? null;
  return null;
}
