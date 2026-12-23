import { describe, expect, it } from 'vitest';
import {
  CHILD_NAME_KEY,
  isRecordable,
  recordingList,
  type PhonemeEntry,
  type RecordingList,
} from '../../src/audio/recordingList';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { strings } from '../../src/content/strings.pl';
import { LATER_CONTENT } from '../engine/fixtures';

const phonemesOf = (list: RecordingList) => list.parts.flatMap((part) => part.phonemes);
const groupsOf = (list: RecordingList) => list.parts.flatMap((part) => part.syllables);
const entriesOf = (list: RecordingList) => groupsOf(list).flatMap((group) => group.entries);

describe('recordingList (SPEC §7.2)', () => {
  const list = recordingList(curriculum);

  it("has the child's name, 36 phonemes and 151 syllables, each once", () => {
    expect(list.allKeys[0]).toBe(CHILD_NAME_KEY);
    expect(phonemesOf(list)).toHaveLength(36);
    expect(entriesOf(list)).toHaveLength(151);
    expect(list.allKeys).toHaveLength(188);
    expect(new Set(list.allKeys).size).toBe(188);
  });

  it('splits them by the lands of the map: 127 are enough for levels 1-5', () => {
    expect(list.parts.map((part) => part.keys.length)).toEqual([127, 35, 26]);
    const labels = list.parts.map((part) => part.phonemes.map((p) => p.label));
    expect(labels[0]).toHaveLength(23);
    expect(labels.slice(1)).toEqual([
      ['Ł', 'Ż', 'Ę', 'SZ', 'Ń', 'Ą', 'CZ'],
      ['Ś', 'Ć', 'DŻ', 'Ź', 'DZ', 'DŹ'],
    ]);
  });

  it('has only keys whose recording the player looks for, and never a phrase or a word', () => {
    expect(list.allKeys.filter((key) => !isRecordable(key))).toEqual([]);
    expect(isRecordable('phr:gdzie_jest')).toBe(false);
    for (const word of curriculum.words) expect(isRecordable(word.id)).toBe(false);
  });

  it('covers every syllable and every phoneme the program uses', () => {
    const keys = new Set<string>(list.allKeys);
    const { syllableAudio } = indexContent(curriculum);
    for (const s of curriculum.syllables) expect(keys).toContain(syllableAudio.get(s.id));
    for (const l of curriculum.letters) expect(keys).toContain(`ph:${l.phoneme}`);
    for (const p of curriculum.phonemes) expect(keys).toContain(`ph:${p.phoneme}`);
  });

  it('starts with the first steps of the program', () => {
    expect(phonemesOf(list)[0]).toEqual({ key: 'ph:a', label: 'A', hint: 'stretch' });
    expect(groupsOf(list)[0]?.title).toEqual({ letter: 'M' });
    expect(entriesOf(list)[0]).toEqual({ key: 'syl:ma', label: 'MA', word: 'LAMA' });
  });

  it('asks to stretch continuants and to keep stops short', () => {
    const labels = (hint: PhonemeEntry['hint']) =>
      phonemesOf(list)
        .filter((p) => p.hint === hint)
        .map((p) => p.label);
    expect(labels('stretch').sort()).toEqual(
      [...'AOUIEYMLSWZFRNJH', 'Ż', 'Ę', 'SZ', 'Ń', 'Ą', 'Ś', 'Ź'].sort(),
    );
    expect(labels('short').sort()).toEqual([...'PTKBDGC', 'Ł', 'CZ', 'Ć', 'DŻ', 'DZ', 'DŹ'].sort());
  });

  it('tells where to listen for every sound of levels 6 and 7', () => {
    const tips: Partial<Record<string, string>> = strings.recordings.tips;
    const later = list.parts.slice(1).flatMap((part) => part.phonemes);
    expect(Object.keys(tips).sort()).toEqual(later.map((p) => p.key).sort());
    for (const { key, hint } of later) {
      expect(tips[key], key).toMatch(hint === 'stretch' ? /^przeciągnij/ : /^krótko/);
    }
  });

  it('gives a word for a syllable, unless the syllable is a word itself', () => {
    const word = (key: string) => entriesOf(list).find((e) => e.key === key)?.word;
    expect(word('syl:zę')).toBe('ZĘBY');
    expect(word('syl:cia')).toBe('BABCIA');
    expect(word('syl:koń')).toBeNull();
    const bare = list.parts
      .slice(1)
      .flatMap((part) => part.syllables.flatMap((group) => group.entries))
      .filter((e) => e.word === null)
      .map((e) => e.label);
    expect(bare).toEqual(['MYSZ', 'KOŃ', 'MIŚ', 'PIĆ', 'ZI']);
  });

  it('groups closed syllables under a step without a letter', () => {
    const closed = groupsOf(list).filter((g) => g.title === 'closed');
    expect(closed.flatMap((g) => g.entries)).toHaveLength(15);
  });
});

describe('recordingList of levels 6 and 7', () => {
  const list = recordingList(LATER_CONTENT);

  it('asks once for a sound with two spellings (U and Ó)', () => {
    expect(phonemesOf(list).filter((p) => p.key === 'ph:u')).toEqual([
      { key: 'ph:u', label: 'U', hint: 'stretch' },
    ]);
    expect(phonemesOf(list).find((p) => p.key === 'ph:cz')?.label).toBe('CZ');
    expect(new Set(list.allKeys).size).toBe(list.allKeys.length);
  });

  it('asks once for syllables that sound the same (MU and MÓ), under the first of them', () => {
    const entries = entriesOf(list);
    expect(entries.find((e) => e.key === 'syl:mu')?.label).toBe('MU');
    expect(entries.some((e) => (e.key as string) === 'syl:mó')).toBe(false);
  });

  it('names what the syllables of a step have in common', () => {
    const titles = new Map(groupsOf(list).map((g) => [g.step, g.title]));
    expect(titles.get('step:clusters')).toBe('cluster');
    expect(titles.get('step:closed-1')).toBe('closed');
    expect(titles.get('step:l-stroke')).toEqual({ letter: 'Ł' });
    // MÓ and LÓ are heard as MU and LU: nothing to record there
    expect(titles.has('step:o-acute')).toBe(false);
    expect(titles.get('step:soft-i')).toBe('softI');
    expect(titles.get('step:c-acute')).toEqual({ letter: 'Ć' });
  });

  it('never asks for the loose syllables inside words', () => {
    const loose = LATER_CONTENT.looseSyllables.map((s) => s.id);
    expect(loose.length).toBeGreaterThan(0);
    expect(list.allKeys.filter((key) => (loose as string[]).includes(key))).toEqual([]);
  });
});
