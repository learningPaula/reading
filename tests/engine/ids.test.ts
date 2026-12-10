// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  isLetterId,
  isPhonemeId,
  isSyllableId,
  isWordId,
  itemExists,
  itemLevel,
  itemText,
} from '../../src/engine/ids';
import type { ItemId } from '../../src/engine/types';
import { INDEX } from './fixtures';

const ids: readonly ItemId[] = ['letter:m', 'syl:ma', 'word:mama', 'phon:m'];

describe('item id guards', () => {
  it('recognise exactly one kind per id', () => {
    expect(ids.map(isLetterId)).toEqual([true, false, false, false]);
    expect(ids.map(isSyllableId)).toEqual([false, true, false, false]);
    expect(ids.map(isWordId)).toEqual([false, false, true, false]);
    expect(ids.map(isPhonemeId)).toEqual([false, false, false, true]);
  });
});

describe('content lookups', () => {
  it('knows which items exist', () => {
    expect(ids.map((id) => itemExists(INDEX, id))).toEqual([true, true, true, true]);
    const gone: readonly ItemId[] = ['letter:q', 'syl:qa', 'word:qq', 'phon:q'];
    expect(gone.map((id) => itemExists(INDEX, id))).toEqual([false, false, false, false]);
  });

  it('gives the displayed text of letters, syllables and words only', () => {
    expect(ids.map((id) => itemText(INDEX, id))).toEqual(['M', 'MA', 'MAMA', null]);
    expect(itemText(INDEX, 'letter:q')).toBeNull();
  });

  it('gives the level of letters and syllables only', () => {
    expect(ids.map((id) => itemLevel(INDEX, id))).toEqual(['2', '2', null, null]);
    expect(itemLevel(INDEX, 'syl:lot')).toBe('5');
  });
});
