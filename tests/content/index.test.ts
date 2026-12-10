// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { LEVEL_ORDER, indexContent, itemKindOf, levelIndex } from '../../src/content/index';
import type { Content, ItemId, LevelId, WordDef } from '../../src/content/types';

function word(text: string, slug: string, firstSound: string | null, level: LevelId): WordDef {
  return {
    id: `word:${slug}`,
    text,
    role: 'cue',
    parts: [],
    graphemes: [],
    number: 'sg',
    image: '1F600',
    firstSound,
    level,
    e7Eligible: false,
    stem: slug,
  };
}

/** Four letters, one syllable and five cue words, two of which (CHOMIK, SIANO) have no first sound. */
const tiny: Content = {
  levelOrder: LEVEL_ORDER,
  letters: [
    {
      id: 'letter:a',
      glyph: 'A',
      phoneme: 'a',
      vowel: true,
      continuant: true,
      level: '1',
      step: 'step:a',
      cueWord: 'word:auto',
    },
    {
      id: 'letter:l',
      glyph: 'L',
      phoneme: 'l',
      vowel: false,
      continuant: true,
      level: '2',
      step: 'step:l',
      cueWord: 'word:lis',
    },
    {
      id: 'letter:c',
      glyph: 'C',
      phoneme: 'c',
      vowel: false,
      continuant: false,
      level: '5',
      step: 'step:c',
      cueWord: null,
    },
    {
      id: 'letter:s',
      glyph: 'S',
      phoneme: 's',
      vowel: false,
      continuant: true,
      level: '3b',
      step: 'step:s',
      cueWord: null,
    },
  ],
  syllables: [
    {
      id: 'syl:la',
      text: 'LA',
      graphemes: ['L', 'A'],
      kind: 'open',
      blend: ['letter:l', 'letter:a'],
      level: '2',
      step: 'step:l',
    },
  ],
  words: [
    word('AUTO', 'auto', 'a', '1'),
    word('LIS', 'lis', 'l', '0'),
    word('LEW', 'lew', 'l', '0'),
    word('CHOMIK', 'chomik', null, '5'),
    word('SIANO', 'siano', null, '3b'),
  ],
  phonemes: [{ id: 'phon:l', phoneme: 'l', cueWords: ['word:lis', 'word:lew'] }],
  steps: [
    { id: 'step:a', level: '1', kind: 'vowel', letter: 'letter:a', syllables: [] },
    { id: 'step:l', level: '2', kind: 'consonant', letter: 'letter:l', syllables: ['syl:la'] },
    { id: 'step:s', level: '3b', kind: 'consonant', letter: 'letter:s', syllables: [] },
    { id: 'step:c', level: '5', kind: 'consonant', letter: 'letter:c', syllables: [] },
  ],
  visualPairs: [],
  pictureConflicts: [],
};

describe('levels', () => {
  it('orders the program levels with 2b and 3b in between', () => {
    expect(LEVEL_ORDER).toEqual(['0', '1', '2', '2b', '3', '3b', '4', '5']);
    expect(levelIndex('2b')).toBeGreaterThan(levelIndex('2'));
    expect(levelIndex('2b')).toBeLessThan(levelIndex('3'));
    expect(levelIndex('5')).toBe(7);
  });
});

describe('itemKindOf', () => {
  it('reads the kind from the id prefix', () => {
    expect(itemKindOf('letter:m')).toBe('letter');
    expect(itemKindOf('syl:ma')).toBe('syllable');
    expect(itemKindOf('word:mis')).toBe('word');
    expect(itemKindOf('phon:k')).toBe('phoneme');
  });

  it('throws on an unknown prefix (e.g. a corrupted stored id)', () => {
    const stored: string = 'glyph:b';
    expect(() => itemKindOf(stored as ItemId)).toThrow('Unknown item id: glyph:b');
  });
});

describe('indexContent', () => {
  const index = indexContent(tiny);

  it('keeps the content and maps ids and glyphs', () => {
    expect(index.content).toBe(tiny);
    expect(index.lettersByGlyph.get('L')?.id).toBe('letter:l');
    expect(index.letters.get('letter:a')?.glyph).toBe('A');
    expect(index.syllables.get('syl:la')?.text).toBe('LA');
    expect(index.words.get('word:lew')?.text).toBe('LEW');
    expect(index.phonemes.get('phon:l')?.cueWords).toEqual(['word:lis', 'word:lew']);
    expect(index.steps.get('step:s')?.level).toBe('3b');
  });

  it('keeps the step order of the introduction sequence', () => {
    expect([...index.stepOrder]).toEqual([
      ['step:a', 0],
      ['step:l', 1],
      ['step:s', 2],
      ['step:c', 3],
    ]);
  });

  it('lists E3 cue words by first sound and first letter (G3)', () => {
    expect(index.e3CueWords.get('letter:a')).toEqual(['word:auto']);
    expect(index.e3CueWords.get('letter:l')).toEqual(['word:lis', 'word:lew']);
  });

  it('never offers a word without a first sound (CHOMIK, SIANO) as an E3 cue', () => {
    expect(index.e3CueWords.get('letter:c')).toEqual([]);
    expect(index.e3CueWords.get('letter:s')).toEqual([]);
  });
});
