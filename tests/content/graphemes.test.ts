// @vitest-environment node
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MULTI_LETTER_GRAPHEMES,
  asciiSlug,
  decodingViolations,
  firstSoundOf,
  pronunciationWarnings,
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
    expect(decodingViolations('ZIMA', LEVEL_5)).toEqual([
      'grapheme ZI is not known yet',
      'G2: S, Z, C, N or DZ before I (soft sound)',
    ]);
  });

  it('depends on what the child knows', () => {
    expect(decodingViolations('MAMA', new Set(['A']))).toEqual(['grapheme M is not known yet']);
    expect(decodingViolations('MAMA', new Set(['A', 'M']))).toEqual([]);
  });

  it('rejects lowercase, decomposed and non-letter text', () => {
    expect(decodingViolations('mama', LEVEL_5)).toContain('not uppercase');
    expect(decodingViolations('MIS\u0301', LEVEL_5)).toContain('not NFC');
    expect(decodingViolations('KOT!', LEVEL_5)).toContain('"!" is not a Polish uppercase letter');
    expect(decodingViolations('', LEVEL_5)).toEqual(['empty text']);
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

  it('is null when the first sound is not a single letter of the word', () => {
    expect(firstSoundOf('CHOMIK')).toBeNull();
    expect(firstSoundOf('SIANO')).toBeNull();
    expect(firstSoundOf('PIES')).toBeNull();
    expect(firstSoundOf('')).toBeNull();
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
