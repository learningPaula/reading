// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { toGraphemes } from '../../src/content/graphemes';
import { indexContent } from '../../src/content/index';
import {
  MAX_PARTS,
  cleanWord,
  partsProblem,
  personalWordId,
  textProblem,
  withPersonalWords,
  type PersonalWord,
} from '../../src/content/personalWords';
import { splitWord } from '../../src/content/syllables';
import type { StepId } from '../../src/content/types';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { stepOfWord } from '../../src/engine/program';
import { DRAWING, own, photoOf } from '../personalWords.helper';

const indexWith = (...words: PersonalWord[]) => indexContent(withPersonalWords(curriculum, words));
const defOf = (added: PersonalWord) => indexWith(added).words.get(added.id);

describe('cleanWord', () => {
  it('writes the text as the content does: capitals, NFC, no spaces around', () => {
    expect(cleanWord('  Łukasz ')).toBe('ŁUKASZ');
    expect(cleanWord('Zosia'.normalize('NFD'))).toBe('ZOSIA');
    expect(cleanWord('mis\u0301')).toBe('MIŚ');
  });
});

describe('textProblem', () => {
  const problem = (text: string, others: readonly PersonalWord[] = []) =>
    textProblem(text, curriculum, others);

  it.each(['ZOSIA', 'ŁUKASZ', 'MAKSYMILIAN', 'OŚ', 'JAN'])('accepts %s', (text) => {
    expect(problem(text)).toBeNull();
  });

  it.each([
    ['', 'empty'],
    ['MAX', 'foreign'],
    ['XAWERY', 'foreign'],
    ['VIKI', 'foreign'],
    ['ANNA MARIA', 'letters'],
    ['ZO-SIA', 'letters'],
    ['R2D2', 'letters'],
    ['ZOË', 'letters'],
    ['A', 'length'],
    ['PRZEDSZKOLANKA', 'length'],
    ['PSST', 'noVowel'],
    ['KOT', 'inProgram'],
    ['MAMA', 'inProgram'],
  ])('refuses "%s": %s', (text, reason) => {
    expect(problem(text)).toBe(reason);
  });

  it.each(['MIKOŁAJ', 'RÓŻA'])('accepts %s, a word of the program that is also a name', (text) => {
    expect(curriculum.words.map((word) => word.text)).toContain(text);
    expect(problem(text)).toBeNull();
  });

  it('lets the parent add a word that the program only says aloud (LEW), but none twice', () => {
    expect(problem('LEW')).toBeNull();
    expect(problem('ZOSIA', [own('ZOSIA')])).toBe('twice');
    expect(problem('KASIA', [own('ZOSIA')])).toBeNull();
  });
});

describe('partsProblem', () => {
  it.each([
    [['ZO', 'SIA'], null],
    [['JA', 'N'], null],
    [['A', 'DAM'], null],
    [['O', 'Ś'], null],
    [['ZOSIA'], 'tooFew'],
    [['E', 'LE', 'O', 'NO', 'RA'], 'tooMany'],
    [['KRZ', 'YŚ'], 'noVowel'],
    [['PRZEDSZKO', 'LE'], 'tooLong'],
  ])('%j: %s', (parts, reason) => {
    expect(partsProblem(parts)).toBe(reason);
  });

  it('allows as many parts as a task has tiles', () => {
    expect(MAX_PARTS).toBe(DEFAULT_ENGINE_PARAMS.words.e6MaxTiles);
  });
});

describe('withPersonalWords', () => {
  it('leaves the program alone when there is no word', () => {
    expect(withPersonalWords(curriculum, [])).toBe(curriculum);
  });

  it('adds a word to read after those of the program', () => {
    const zosia = own('ZOSIA');
    const content = withPersonalWords(curriculum, [zosia]);
    expect(content.words.slice(0, -1)).toEqual(curriculum.words);
    expect(content.words.at(-1)).toEqual({
      id: 'word:my-zosia',
      text: 'ZOSIA',
      role: 'reading',
      parts: ['syl:zo', 'syl:sia'],
      graphemes: ['Z', 'O', 'SI', 'A'],
      number: 'sg',
      image: 'word:my-zosia',
      firstSound: 'z',
      level: '7',
      e7Eligible: true,
      stem: 'zosia',
      own: { name: true, waitsFor: ['step:s-acute'] },
    });
  });

  it('a drawing is no answer in E7: the parent may give a dog the picture of PIES', () => {
    const azor = own('AZOR', { picture: DRAWING });
    expect(defOf(azor)).toMatchObject({ image: '1F436', e7Eligible: false });
  });

  it('one photo of two words is one picture, so they are never two answers of a task', () => {
    const [zosia, nowak, basia] = [
      own('ZOSIA'),
      own('NOWAK', { picture: photoOf('ZOSIA') }),
      own('BASIA', { picture: photoOf('ZOSIE') }),
    ];
    const { words } = indexWith(zosia, nowak, basia);
    const [first, same, other] = [zosia, nowak, basia].map(({ id }) => words.get(id)?.image);
    expect(same).toBe(first);
    expect(other).not.toBe(first);
  });

  it('a child called Mikołaj has its own name next to the word with Santa Claus', () => {
    const mikolaj = own('MIKOŁAJ');
    const { words, wordNeeds } = indexWith(mikolaj);
    expect(words.get('word:mikolaj')).toMatchObject({ text: 'MIKOŁAJ', image: '1F385' });
    expect(words.get(mikolaj.id)).toMatchObject({ text: 'MIKOŁAJ', image: mikolaj.id });
    expect(wordNeeds.has(mikolaj.id)).toBe(true);
  });

  it('keeps Polish letters in the id, so two words never share a recording', () => {
    expect(personalWordId('JAŚ')).toBe('word:my-jaś');
    expect(personalWordId('JAS')).toBe('word:my-jas');
  });

  it('divides one letter off as the item of that letter (O-KO, KO + T)', () => {
    expect(defOf(own('ADAM'))?.parts).toEqual(['letter:a', 'syl:dam']);
    expect(defOf(own('JAŚ'))?.parts).toEqual(['syl:ja', 'letter:ś']);
  });

  it('is heard in E3 once recorded, as a word of its first letter', () => {
    const zosia = own('ZOSIA');
    expect(indexWith(zosia).e3CueWords.get('letter:z')).toContain(zosia.id);
  });

  it('is never asked about by a letter that says another sound than the word begins with', () => {
    // PIOTR does not begin with the P of PALEC, and in YETI the child hears J
    const [piotr, yeti] = [own('PIOTR'), own('YETI')];
    expect(defOf(piotr)?.firstSound).toBeNull();
    expect(defOf(yeti)?.firstSound).toBeNull();
    const cues = [...indexWith(piotr, yeti).e3CueWords.values()].flat();
    expect(cues).not.toContain(piotr.id);
    expect(cues).not.toContain(yeti.id);
  });

  it.each<[string, readonly StepId[], string]>([
    // every part is taught: only its letters and syllables count
    ['MALA', [], '2'],
    // open syllable: the last of its letters
    ['MARINA', ['step:r'], '4'],
    // closed: at least the first step of closed syllables
    ['ADAM', ['step:closed-1'], '5'],
    ['ANTEK', ['step:closed-1'], '5'],
    ['KAROL', ['step:closed-1'], '5'],
    ['JUREK', ['step:closed-1'], '5'],
    // one closed syllable: its tiles TO + M alone would let it in on level 2
    ['TOM', ['step:closed-1'], '5'],
    ['AS', ['step:closed-1'], '5'],
    ['MAKS', ['step:closed-1', 'step:clusters'], '6'],
    ['JAŚ', ['step:s-acute'], '7'],
    // a syllable that the program teaches: with its step
    ['PAN', [], '5'],
    // two consonants side by side in one tile
    ['BRUNO', ['step:clusters'], '6'],
    // the I that only softens
    ['MARIA', ['step:soft-i'], '6c'],
    ['ŁUKASZ', ['step:l-stroke', 'step:sz'], '6d'],
    ['FRANEK', ['step:clusters', 'step:closed-1'], '6'],
  ])('%s waits for %j, level %s', (text, waitsFor, level) => {
    const added = own(text);
    const def = defOf(added);
    expect(def?.own?.waitsFor).toEqual(waitsFor);
    expect(def?.level).toBe(level);
  });

  it('waits for the I that only softens also when the parent cuts the word right after it', () => {
    const maria = own('MARIA', { parts: ['MA', 'RI', 'A'] });
    expect(defOf(maria)?.own?.waitsFor).toContain('step:soft-i');
  });

  it('waits for its closed syllable and its clusters also when the parent cuts them', () => {
    const waitsFor = (text: string, parts: string[]) => defOf(own(text, { parts }))?.own?.waitsFor;
    expect(waitsFor('TOMEK', ['TO', 'ME', 'K'])).toEqual(['step:closed-1']);
    expect(waitsFor('ADAM', ['A', 'DA', 'M'])).toEqual(['step:closed-1']);
    expect(waitsFor('ANTEK', ['AN', 'TE', 'K'])).toEqual(['step:closed-1']);
    expect(waitsFor('KLARA', ['K', 'LA', 'RA'])).toEqual(['step:clusters']);
    // WER, BUT and DRA are syllables of the program, but no tile has them
    expect(waitsFor('WERKA', ['WE', 'R', 'KA'])).toEqual(['step:closed-2']);
    expect(waitsFor('BUTKI', ['BU', 'T', 'KI'])).toEqual(['step:closed-1']);
    expect(waitsFor('SANDRA', ['SAN', 'D', 'RA'])).toEqual(['step:closed-1', 'step:clusters']);
    expect(waitsFor('WERKA', ['WER', 'KA'])).toEqual([]);
  });

  it('comes at the same step or later, however the parent divides it', () => {
    const stepOf = (text: string, parts: readonly string[]): number => {
      const word = own(text, { parts });
      return stepOfWord(indexWith(word), word.id);
    };
    /** Every way to cut a word between its signs that the form accepts. */
    const divisions = (text: string): string[][] =>
      toGraphemes(text)
        .reduce<string[][]>(
          (all, sign) =>
            all.length === 0
              ? [[sign]]
              : all.flatMap((parts) => [
                  [...parts, sign],
                  [...parts.slice(0, -1), `${parts.at(-1) ?? ''}${sign}`],
                ]),
          [],
        )
        .filter((parts) => partsProblem(parts) === null);
    const early = ['WERKA', 'BUTKI', 'SANDRA', 'TOMEK', 'KLARA', 'LENA'].flatMap((text) => {
      const step = stepOf(text, splitWord(text));
      expect(divisions(text).length).toBeGreaterThan(3);
      return divisions(text).filter((parts) => stepOf(text, parts) < step);
    });
    expect(early.map((parts) => parts.join('-'))).toEqual([]);
  });

  it('can always be read one day: every spelling of Polish has its step', () => {
    const names =
      'JADZIA GRAŻYNA MAŁGOSIA DŻORDŻ DŹWINA STANISŁAW KRZYŚ CHRZEST MAŃKA WĘGIEL KĄTEK CIOCIA NIUNIA ' +
      'ZIUTA DZIADZIO DZBANEK RZEPKA SZCZEPAN ŹRÓDŁO FRYDERYK HUBERT CYPRIAN';
    const added = names.split(' ').map((text) => own(text));
    const index = indexWith(...added);
    expect(added.filter(({ id }) => !index.wordNeeds.has(id)).map(({ text }) => text)).toEqual([]);
  });

  it('needs everything it is written with, the latest first', () => {
    const adam = own('ADAM');
    const needs = indexWith(adam).wordNeeds.get(adam.id) ?? [];
    expect(needs).toEqual(expect.arrayContaining(['letter:a', 'letter:d', 'letter:m', 'syl:kot']));
    expect(needs[0]).toMatch(/^syl:(kot|dom|nos|sok|lis|ser|but)$/);
    expect(needs).not.toContain('syl:dam');
  });

  it('gives a tile to a syllable that the program does not have, and only then', () => {
    const content = withPersonalWords(curriculum, [own('ADAM'), own('MADAM'), own('MALA')]);
    const added = content.looseSyllables.slice(curriculum.looseSyllables.length);
    expect(added).toEqual([
      {
        id: 'syl:dam',
        text: 'DAM',
        graphemes: ['D', 'A', 'M'],
        after: 'step:closed-1',
        own: true,
      },
    ]);
    // TEK is a syllable of the program that waits for level 6 there; ANTEK need not
    const tek = indexWith(own('ANTEK'));
    expect(tek.content.looseSyllables.filter(({ id }) => id === 'syl:tek')).toEqual(
      curriculum.looseSyllables.filter(({ id }) => id === 'syl:tek'),
    );
  });

  it('shares a recording only with the program, never with another word of the parent', () => {
    const words = [own('KATARZYNKA'), own('GRAŻYNKA'), own('JÓZEK')];
    for (const added of [words, words.toReversed(), words.slice(1)]) {
      const { syllableAudio } = indexWith(...added);
      // either word can be deleted, and its recordings with it
      expect(syllableAudio.get('syl:żyn')).toBe('syl:żyn');
      if (added.length === 3) expect(syllableAudio.get('syl:rzyn')).toBe('syl:rzyn');
      // these two the program says: it has files for them
      expect(syllableAudio.get('syl:jó')).toBe('syl:ju');
    }
  });

  it('leaves out what breaks a rule instead of breaking a session', () => {
    const broken: PersonalWord[] = [
      own('ZOSIA', { parts: ['ZO', 'SI'] }),
      own('ANNA MARIA', { parts: ['ANNA ', 'MARIA'] }),
      own('KOT'),
      own('KASIA', { parts: ['KASIA'] }),
      own('ASIA', { id: 'word:my-basia' }),
      own('BASIA', { picture: { kind: 'drawing', hexcode: 'NOPE' } }),
    ];
    expect(withPersonalWords(curriculum, broken)).toBe(curriculum);
    const zosia = own('ZOSIA');
    const twice = withPersonalWords(curriculum, [zosia, ...broken, zosia]);
    expect(twice.words).toHaveLength(curriculum.words.length + 1);
  });
});
