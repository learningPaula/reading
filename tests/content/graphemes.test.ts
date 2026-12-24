// @vitest-environment node
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MULTI_LETTER_GRAPHEMES,
  SOFT_I,
  asciiSlug,
  decodingViolations,
  firstSoundOf,
  pronunciationWarnings,
  softens,
  soundAlike,
  soundsOf,
  toGraphemes,
} from '../../src/content/graphemes';

/** Every grapheme a child knows on level 5: the 23 MVP letters (SPEC §6 levels 1-5). */
const LEVEL_5 = new Set('AUIOEYMLTPDWKSBNRGZJCHF');

describe('toGraphemes (G1)', () => {
  it('takes the longest grapheme first', () => {
    expect(toGraphemes('SZAFA')).toEqual(['SZ', 'A', 'F', 'A']);
    expect(toGraphemes('DZIURA')).toEqual(['DZI', 'U', 'R', 'A']);
    expect(toGraphemes('SZCZUR')).toEqual(['SZ', 'CZ', 'U', 'R']);
    expect(toGraphemes('CHMURA')).toEqual(['CH', 'M', 'U', 'R', 'A']);
    expect(toGraphemes('DŻEM')).toEqual(['DŻ', 'E', 'M']);
    expect(toGraphemes('KONIK')).toEqual(['K', 'O', 'NI', 'K']);
  });

  it('splits words of single letters letter by letter, diacritics included', () => {
    expect(toGraphemes('KOTY')).toEqual(['K', 'O', 'T', 'Y']);
    expect(toGraphemes('MIŚ')).toEqual(['M', 'I', 'Ś']);
    expect(toGraphemes('')).toEqual([]);
  });

  it('joins back to the input and never leaves a longer grapheme unmatched (property)', () => {
    const letter = fc.constantFrom(...'AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ');
    fc.assert(
      fc.property(fc.array(letter, { maxLength: 12 }), (letters) => {
        const text = letters.join('');
        const graphemes = toGraphemes(text);
        expect(graphemes.join('')).toBe(text);
        let position = 0;
        for (const grapheme of graphemes) {
          const longer = MULTI_LETTER_GRAPHEMES.filter(
            (multi) => multi.length > grapheme.length && text.startsWith(multi, position),
          );
          expect(longer).toEqual([]);
          position += grapheme.length;
        }
      }),
      { seed: 20261210, numRuns: 500 },
    );
  });
});

describe('decodingViolations (G1, G2)', () => {
  it.each(['SZAFA', 'CZAPKA', 'RZEKA', 'MUCHA', 'DZWON', 'PIES', 'ZIMA', 'KONIK'])(
    'rejects %s on level 5 (all MVP letters known)',
    (word) => {
      expect(decodingViolations(word, LEVEL_5)).not.toEqual([]);
    },
  );

  it.each(['NIEBO', 'SIANO', 'RAKIETA', 'BIEDRONKA', 'MIŚ', 'ŻABA', 'KUKURYDZA', 'DZIURA'])(
    'also rejects %s on level 5',
    (word) => {
      expect(decodingViolations(word, LEVEL_5)).not.toEqual([]);
    },
  );

  it.each(['MAMA', 'KOTY', 'LODY', 'KIWI', 'GITARA', 'HIPOPOTAM', 'KOALA', 'PANDA', 'SERCE'])(
    'accepts %s on level 5',
    (word) => {
      expect(decodingViolations(word, LEVEL_5)).toEqual([]);
    },
  );

  it('names the reasons', () => {
    expect(decodingViolations('SZAFA', LEVEL_5)).toEqual(['grapheme SZ is not known yet']);
    expect(decodingViolations('PIES', LEVEL_5)).toEqual([
      'G2: consonant + I + vowel (I only softens)',
    ]);
    // ZI is one grapheme: the soft sound needs no reason of its own
    expect(decodingViolations('ZIMA', LEVEL_5)).toEqual(['grapheme ZI is not known yet']);
    expect(decodingViolations('SIANO', LEVEL_5)).toEqual(['grapheme SI is not known yet']);
  });

  it('accepts digraphs and the soft I once the program has taught them (levels 6 and 7)', () => {
    const knows = (...more: string[]) => new Set([...LEVEL_5, ...more]);
    expect(decodingViolations('SZAFA', knows('SZ'))).toEqual([]);
    expect(decodingViolations('SZCZUR', knows('SZ', 'CZ'))).toEqual([]);
    expect(decodingViolations('SZCZUR', knows('SZ'))).toEqual(['grapheme CZ is not known yet']);
    expect(decodingViolations('PIES', knows(SOFT_I))).toEqual([]);
    expect(decodingViolations('CHIŃCZYK', knows('CH', 'CZ', 'Ń'))).toEqual([]);
    expect(decodingViolations('KONIE', knows('NI'))).toEqual([]);
    // knowing the letter Ń says nothing about NI, and NI nothing about the I of PIES
    expect(decodingViolations('KONIE', knows('Ń'))).toEqual(['grapheme NI is not known yet']);
    expect(decodingViolations('PIES', knows('NI', 'SI'))).toHaveLength(1);
  });

  it('depends on what the child knows', () => {
    expect(decodingViolations('MAMA', new Set(['A']))).toEqual(['grapheme M is not known yet']);
    expect(decodingViolations('MAMA', new Set(['A', 'M']))).toEqual([]);
  });

  it('rejects mixed, decomposed and non-letter text', () => {
    expect(decodingViolations('Mama', new Set([...LEVEL_5, 'm', 'a']))).toEqual([
      'capitals and small letters together',
    ]);
    expect(decodingViolations('MIS\u0301', LEVEL_5)).toContain('not NFC');
    expect(decodingViolations('KOT!', LEVEL_5)).toContain('"!" is not a Polish letter');
    expect(decodingViolations('', LEVEL_5)).toEqual(['empty text']);
  });

  it('asks for the small shapes of a text in small letters', () => {
    expect(decodingViolations('mama', LEVEL_5)).toEqual([
      'grapheme m is not known yet',
      'grapheme a is not known yet',
    ]);
    // the shape is enough: the capital is not on the tile
    expect(decodingViolations('mama', new Set(['m', 'a']))).toEqual([]);
    expect(decodingViolations('szafa', new Set(['s', 'z', 'a', 'f']))).toEqual([
      'grapheme sz is not known yet',
    ]);
    expect(decodingViolations('łódź', new Set(['ł', 'ó', 'dź']))).toEqual([]);
    expect(decodingViolations('pies', new Set([...'pies']))).toEqual([
      'G2: consonant + I + vowel (I only softens)',
    ]);
    expect(decodingViolations('pies', new Set([...'pies', SOFT_I]))).toEqual([]);
  });
});

describe('pronunciationWarnings (G2)', () => {
  it.each(['LEW', 'RYBKA', 'PIZZA', 'AUTO', 'KANGUR', 'ARBUZ', 'EURO', 'WALIZKA', 'TIPI', 'YETI'])(
    'warns about %s',
    (word) => {
      expect(pronunciationWarnings(word)).not.toEqual([]);
    },
  );

  it.each(['MAMA', 'KIWI', 'GITARA', 'HIPOPOTAM', 'KOALA', 'PANDA', 'SERCE', 'LISY', 'REKINY'])(
    'has nothing to say about %s',
    (word) => {
      expect(pronunciationWarnings(word)).toEqual([]);
    },
  );

  it('explains the warning', () => {
    expect(pronunciationWarnings('LEW')).toEqual([
      'final devoicing: final W is pronounced voiceless',
    ]);
    expect(pronunciationWarnings('RYBKA')).toEqual(['voicing assimilation in BK']);
    expect(pronunciationWarnings('KANGUR')).toEqual(['N before G is pronounced [ŋ]']);
    expect(pronunciationWarnings('TIPI')).toEqual([
      'contains TI: loanwords only (TIPI); the native spelling is TY',
    ]);
    expect(pronunciationWarnings('YETI')).toEqual([
      'starts with Y (no Polish word does)',
      'contains TI: loanwords only (TIPI); the native spelling is TY',
    ]);
  });
});

describe('firstSoundOf (G3)', () => {
  it('gives the first letter as a lowercase phoneme', () => {
    expect(firstSoundOf('LIS')).toBe('l');
    expect(firstSoundOf('AUTO')).toBe('a');
    expect(firstSoundOf('MIŚ')).toBe('m');
  });

  it('gives the sound of a digraph and of a second spelling', () => {
    expect(firstSoundOf('SZALIK')).toBe('sz');
    expect(firstSoundOf('DŹWIG')).toBe('dź');
    expect(firstSoundOf('CHOMIK')).toBe('h');
    expect(firstSoundOf('RZEKA')).toBe('ż');
    expect(firstSoundOf('ÓSEMKA')).toBe('u');
    expect(firstSoundOf('SIANO')).toBe('ś');
    expect(firstSoundOf('DZIK')).toBe('dź');
  });

  it('is null when the first sound is softened by I (PIES), or there is none', () => {
    expect(firstSoundOf('PIES')).toBeNull();
    expect(firstSoundOf('MIASTO')).toBeNull();
    expect(firstSoundOf('')).toBeNull();
  });

  it('is null when D or T melts with RZ: DRZEWO is heard as „dżewo”, TRZY as „czszy”', () => {
    expect(firstSoundOf('DRZEWO')).toBeNull();
    expect(firstSoundOf('TRZY')).toBeNull();
    expect(firstSoundOf('DRABINA')).toBe('d');
    expect(firstSoundOf('GRZYB')).toBe('g');
    expect(firstSoundOf('KRZESŁO')).toBe('k');
  });

  it('is null for a word that begins with Y: YETI is heard as „jeti”', () => {
    expect(firstSoundOf('YETI')).toBeNull();
    expect(firstSoundOf('RYBA')).toBe('r');
  });
});

describe('soundsOf: what a tile sounds like', () => {
  it.each([
    ['GÓ', 'GU'],
    ['RZE', 'ŻE'],
    ['CHA', 'HA'],
    ['Ó', 'U'],
  ])('%s sounds like %s', (a, b) => {
    expect(soundsOf(a)).toBe(soundsOf(b));
  });

  it.each([
    ['SZA', 'SA'],
    ['SIA', 'SA'],
    ['CZA', 'CA'],
    ['ZĄ', 'ZO'],
    ['PIE', 'PE'],
    ['NI', 'NIE'],
    ['KRO', 'KOR'],
  ])('%s does not sound like %s', (a, b) => {
    expect(soundsOf(a)).not.toBe(soundsOf(b));
  });

  it('names the sounds with the symbols of the recordings', () => {
    expect(soundsOf('KRO')).toBe('k r o');
    expect(soundsOf('SIA')).toBe('ś a');
    expect(soundsOf('NI')).toBe('ń i');
    expect(soundsOf('DZIEŃ')).toBe('dź e ń');
  });
});

describe('soundAlike: two tiles that no question by ear can tell apart', () => {
  it.each([
    ['GÓ', 'GU'],
    // ę at the end is normally said e: „Gdzie jest zę?” has two answers when ZE stands next to it
    ['ZĘ', 'ZE'],
    ['KRĘ', 'KRE'],
    // held for a second, as the parent records them, Ł turns into „uuu” and J into „iii”
    ['Ł', 'U'],
    ['Ł', 'Ó'],
    ['J', 'I'],
  ])('%s and %s', (a, b) => {
    expect(soundAlike(a, b)).toBe(true);
    expect(soundAlike(b, a)).toBe(true);
  });

  it.each([
    ['Ę', 'E'],
    ['ZĄ', 'ZO'],
    ['ŁA', 'LA'],
    ['ŁA', 'UA'],
    ['BĘB', 'BEB'],
  ])('but not %s and %s', (a, b) => {
    expect(soundAlike(a, b)).toBe(false);
  });
});

describe('softens', () => {
  it('finds the I that only softens the consonant before it', () => {
    expect(['PIES', 'KWIAT', 'MIÓD', 'PIĘ', 'KIE'].map(softens)).toEqual(Array(5).fill(true));
    // KIWI has a real I; in KONIE and SIANO the I belongs to the graphemes NI and SI
    expect(['KIWI', 'PIŁA', 'KONIE', 'SIANO', 'ZIEMIA'].map(softens)).toEqual([
      false,
      false,
      false,
      false,
      true,
    ]);
  });
});

describe('asciiSlug', () => {
  it('folds Polish letters and lowercases', () => {
    expect(asciiSlug('MIŚ')).toBe('mis');
    expect(asciiSlug('JABŁKO')).toBe('jablko');
    expect(asciiSlug('WĄŻ')).toBe('waz');
    expect(asciiSlug('TĘCZA')).toBe('tecza');
  });
});
