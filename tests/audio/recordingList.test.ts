import { describe, expect, it } from 'vitest';
import { CHILD_NAME_KEY, isRecordable, recordingList } from '../../src/audio/recordingList';
import { curriculum } from '../../src/content/curriculum';

describe('recordingList (SPEC §7.2)', () => {
  const list = recordingList(curriculum);

  it("has the child's name, 23 phonemes and 103 syllables, each once", () => {
    expect(list.allKeys[0]).toBe(CHILD_NAME_KEY);
    expect(list.phonemes).toHaveLength(23);
    expect(list.syllables.flatMap((g) => g.entries)).toHaveLength(103);
    expect(list.allKeys).toHaveLength(127);
    expect(new Set(list.allKeys).size).toBe(127);
  });

  it('has only keys whose recording the player looks for, and never a phrase or a word', () => {
    expect(list.allKeys.filter((key) => !isRecordable(key))).toEqual([]);
    expect(isRecordable('phr:gdzie_jest')).toBe(false);
    for (const word of curriculum.words) expect(isRecordable(word.id)).toBe(false);
  });

  it('covers every syllable and every phoneme the program uses', () => {
    const keys = new Set<string>(list.allKeys);
    for (const s of curriculum.syllables) expect(keys).toContain(s.id);
    for (const l of curriculum.letters) expect(keys).toContain(`ph:${l.phoneme}`);
    for (const p of curriculum.phonemes) expect(keys).toContain(`ph:${p.phoneme}`);
  });

  it('starts with the first steps of the program', () => {
    expect(list.phonemes[0]).toEqual({ key: 'ph:a', label: 'A', hint: 'stretch' });
    expect(list.syllables[0]?.letter).toBe('M');
    expect(list.syllables[0]?.entries[0]).toEqual({ key: 'syl:ma', label: 'MA' });
  });

  it('asks to stretch continuants and to keep stops short', () => {
    const hint = (glyph: string) => list.phonemes.find((p) => p.label === glyph)?.hint;
    for (const g of [
      'A',
      'O',
      'U',
      'I',
      'E',
      'Y',
      'M',
      'L',
      'S',
      'W',
      'Z',
      'F',
      'R',
      'N',
      'J',
      'H',
    ])
      expect(hint(g)).toBe('stretch');
    for (const g of ['P', 'T', 'K', 'B', 'D', 'G', 'C']) expect(hint(g)).toBe('short');
  });

  it('groups closed syllables under a step without a letter', () => {
    const closed = list.syllables.filter((g) => g.letter === null);
    expect(closed.flatMap((g) => g.entries)).toHaveLength(15);
  });
});
