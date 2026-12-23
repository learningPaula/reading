// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { toGraphemes } from '../../src/content/graphemes';
import { LEVEL_ORDER, indexContent, itemKindOf, levelIndex } from '../../src/content/index';
import type { Content, ItemId, LevelId, SyllableDef, WordDef } from '../../src/content/types';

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
  smallLetters: [],
  looseSyllables: [],
  sentences: [],
  phonemes: [{ id: 'phon:l', phoneme: 'l', cueWords: ['word:lis', 'word:lew'] }],
  steps: [
    { id: 'step:a', level: '1', letter: 'letter:a', syllables: [], small: [], teaches: [] },
    { id: 'step:l', level: '2', letter: 'letter:l', syllables: ['syl:la'], small: [], teaches: [] },
    { id: 'step:s', level: '3b', letter: 'letter:s', syllables: [], small: [], teaches: [] },
    { id: 'step:c', level: '5', letter: 'letter:c', syllables: [], small: [], teaches: [] },
  ],
  visualPairs: [],
  soundPairs: [],
  pictureConflicts: [],
};

describe('levels', () => {
  it('orders the program levels with 2b and 3b in between', () => {
    expect(LEVEL_ORDER.slice(0, 8)).toEqual(['0', '1', '2', '2b', '3', '3b', '4', '5']);
    expect(LEVEL_ORDER.slice(8).join(' ')).toBe('5b 5c 5d 5e 6 6b 6c 6d 6e 7 7b 7c 7d');
    expect(levelIndex('2b')).toBeGreaterThan(levelIndex('2'));
    expect(levelIndex('2b')).toBeLessThan(levelIndex('3'));
    expect(levelIndex('5')).toBe(7);
  });
});

describe('itemKindOf', () => {
  it('reads the kind from the id prefix', () => {
    expect(itemKindOf('letter:m')).toBe('letter');
    expect(itemKindOf('small:m')).toBe('small');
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

  it('gives syllables that sound the same one audio key, the one the program teaches first', () => {
    const syllable = (text: string, blend: SyllableDef['blend']): SyllableDef => ({
      id: `syl:${text.toLowerCase()}`,
      text,
      graphemes: toGraphemes(text),
      kind: 'open',
      blend,
      level: '5',
      step: 'step:c',
    });
    const loose = (text: string) => ({
      id: `syl:${text.toLowerCase()}` as const,
      text,
      graphemes: toGraphemes(text),
      after: 'step:c' as const,
    });
    const { syllableAudio } = indexContent({
      ...tiny,
      syllables: [
        ...tiny.syllables,
        syllable('GU', ['letter:g', 'letter:u']),
        syllable('GÓ', ['letter:g', 'letter:ó']),
        syllable('ZE', ['letter:z', 'letter:e']),
        syllable('ZĘ', ['letter:z', 'letter:ę']),
      ],
      looseSyllables: [loose('RÓW'), loose('RUW'), loose('CHU')],
    });
    expect(Object.fromEntries(syllableAudio)).toEqual({
      'syl:la': 'syl:la',
      'syl:gu': 'syl:gu',
      'syl:gó': 'syl:gu',
      // ZĘ has a file of its own, with a clear ę
      'syl:ze': 'syl:ze',
      'syl:zę': 'syl:zę',
      'syl:rów': 'syl:rów',
      'syl:ruw': 'syl:rów',
      'syl:chu': 'syl:chu',
    });
  });

  it('never offers a word without a first sound (CHOMIK, SIANO) as an E3 cue', () => {
    expect(index.e3CueWords.get('letter:c')).toEqual([]);
    expect(index.e3CueWords.get('letter:s')).toEqual([]);
  });

  it('pairs the signs that look alike, and every spelling of two sounds that sound alike', () => {
    const letter = (glyph: string, phoneme: string) => ({
      ...tiny.letters[2]!,
      id: `letter:${glyph.toLowerCase()}` as const,
      glyph,
      phoneme,
    });
    const { similar } = indexContent({
      ...tiny,
      letters: [...tiny.letters, letter('CZ', 'cz'), letter('Ć', 'ć')],
      steps: tiny.steps.map((step) => (step.id === 'step:c' ? { ...step, teaches: ['CI'] } : step)),
      visualPairs: [['C', 'CZ']],
      soundPairs: [['ć', 'cz']],
    });
    const partners = Object.fromEntries([...similar].map(([a, set]) => [a, [...set].sort()]));
    // Ć and CI are one sound, so both sound like CZ
    expect(partners).toEqual({ C: ['CZ'], CZ: ['C', 'CI', 'Ć'], CI: ['CZ'], Ć: ['CZ'] });
  });

  it('lets a word wait for a syllable of the program that is the whole word (LAL from LA + L)', () => {
    const lal: SyllableDef = {
      id: 'syl:lal',
      text: 'LAL',
      graphemes: ['L', 'A', 'L'],
      kind: 'closed',
      blend: ['syl:la', 'letter:l'],
      level: '5',
      step: 'step:c',
    };
    const reading: WordDef = {
      ...word('LAL', 'lal', 'l', '5'),
      role: 'reading',
      parts: ['syl:la', 'letter:l'],
      graphemes: ['L', 'A', 'L'],
    };
    const { wordNeeds } = indexContent({
      ...tiny,
      syllables: [...tiny.syllables, lal],
      words: [...tiny.words, reading],
      steps: tiny.steps.map((step) =>
        step.id === 'step:c' ? { ...step, syllables: ['syl:lal'] } : step,
      ),
    });
    expect(wordNeeds.get('word:lal')?.[0]).toBe('syl:lal');
    expect([...(wordNeeds.get('word:lal') ?? [])].sort()).toEqual(
      ['letter:a', 'letter:l', 'syl:la', 'syl:lal'].sort(),
    );
  });
});
