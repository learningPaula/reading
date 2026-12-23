/**
 * The MVP curriculum (Etap 2): letters, syllable families, words and the introduction sequence.
 * Data from the R1 content draft, with ids in the shared conventions (`letter:m`, `syl:ma`,
 * `word:mis`, `phon:k`, `step:m`). The rows below are the data; the functions under them only
 * derive the content model. tests/content/curriculum.test.ts checks every rule.
 *
 * Owner defaults (easy to change):
 * - D4: uppercase only. Lowercase can come later as new glyph items without renaming these ids.
 * - Vowel order A U I O E Y: reorder the first six STEPS rows to change it.
 * - Y has no cue word, because no Polish word starts with Y (G3). E1 for Y plays its sound alone.
 * - LALA (R1) is left out: OpenMoji 17.0.0 has no plain doll and every word needs a picture.
 */
import { VOWELS, asciiSlug, firstSoundOf, phonemeOf, toGraphemes } from './graphemes';
import { LEVEL_ORDER } from './index';
import type {
  Content,
  LetterDef,
  LetterId,
  LevelId,
  PhonemeDef,
  StepDef,
  StepId,
  SyllableDef,
  SyllableId,
  WordDef,
  WordId,
  WordPart,
  WordPicture,
} from './types';

/**
 * One step of the introduction sequence (G7, D5): a vowel, a consonant with its family of open
 * syllables, or a group of closed syllables (letter null).
 */
type StepRow = readonly [
  slug: string,
  level: LevelId,
  letter: string | null,
  keyWord: WordId | null,
  syllables: readonly string[],
];
/** E0 side path (level 0): a phoneme and its cue words (G8: at least two). */
type PhonemeRow = readonly [phoneme: string, cueWords: readonly WordId[]];
/** Heard with a picture, never displayed (G3). Level: where the word is first used. */
type CueWordRow = readonly [
  text: string,
  level: LevelId,
  number: 'sg' | 'pl',
  stem: string,
  hexcode: string,
  annotation: string,
];
/** Displayed word: hand-written parts (G11), first decodable level, picture, E7 flag (G14). */
type ReadingWordRow = readonly [
  text: string,
  level: LevelId,
  parts: readonly string[],
  number: 'sg' | 'pl',
  stem: string,
  hexcode: string,
  annotation: string,
  copies: 1 | 2 | 3,
  e7Eligible: boolean,
];

/*
 * Why this order (R1). The tests re-check every rule after a change.
 * - Vowels first. A, U and I are the corner vowels (the most different sounds). U and O, and I and
 *   Y, sound alike, so they are kept apart. Y is last: no Polish word starts with Y.
 * - M and L (level 2) can be stretched (mmm) and give MAMA and LAMA. T and P (2b) give LUPA,
 *   MAMUTY, MAPA and MOTYLE, the first words for E7. D comes after P, so T and D are not next to
 *   each other.
 * - B comes 4 steps after D and 5 after P (SPEC §6 similar letters). N stands between B and R
 *   (similar bowls) and far from M. M and W (upside-down shapes) are on different levels.
 * - Closed syllables come in two group steps on level 5, built only from letters of levels 1-4,
 *   each ending in a voiceless or sonorant consonant (no final devoicing).
 * - G comes 4 steps before C (G12: C and G never one after another). J, C, H and F end the program:
 *   few reading words use them (H: HIPOPOTAM; F: FASOLA, FOKA, TELEFONY; J and C: two each).
 * - A family leaves out an open syllable only for a reason the tests know: SI, ZI, CI and NI spell
 *   soft sounds (G2), and UNUSUAL_OPEN_SYLLABLES in graphemes.ts lists the rest (KY, LY, TI, ...).
 */
// [slug, level, new letter, E1 key word, syllables in introduction order]
// A syllable is written with what slides together in E4: 'MA' = M + A, 'KO+T' = KO + T.
// prettier-ignore
const STEPS: readonly StepRow[] = [
  ['a',        '1',  'A',  'word:auto',       []],
  ['u',        '1',  'U',  'word:ucho',       []],
  ['i',        '1',  'I',  'word:igla',       []],
  ['o',        '1',  'O',  'word:oko',        []],
  ['e',        '1',  'E',  'word:elf',        []],
  ['y',        '1',  'Y',  null,              []],
  ['m',        '2',  'M',  'word:mis',        ['MA', 'MO', 'MY', 'ME', 'MI', 'MU']],
  ['l',        '2',  'L',  'word:lis',        ['LA', 'LO', 'LE', 'LI', 'LU']],
  ['t',        '2b', 'T',  'word:tecza',      ['TA', 'TY', 'TO', 'TU', 'TE']],
  ['p',        '2b', 'P',  'word:papuga',     ['PA', 'PO', 'PU', 'PE', 'PI', 'PY']],
  ['d',        '3',  'D',  'word:dom',        ['DA', 'DO', 'DY', 'DU', 'DE']],
  ['w',        '3',  'W',  'word:waz',        ['WA', 'WO', 'WE', 'WI', 'WY', 'WU']],
  ['k',        '3b', 'K',  'word:kot',        ['KA', 'KO', 'KI', 'KU', 'KE']],
  ['s',        '3b', 'S',  'word:sowa',       ['SA', 'SO', 'SY', 'SU', 'SE']],
  ['b',        '4',  'B',  'word:balon',      ['BA', 'BO', 'BU', 'BY', 'BE', 'BI']],
  ['n',        '4',  'N',  'word:nos',        ['NA', 'NY', 'NO', 'NU', 'NE']],
  ['r',        '4',  'R',  'word:rakieta',    ['RA', 'RO', 'RY', 'RE', 'RU']],
  ['closed-1', '5',  null, null,              ['KO+T', 'DO+M', 'NO+S', 'SO+K', 'LI+S', 'SE+R', 'BU+T']],
  ['g',        '5',  'G',  'word:goryl',      ['GA', 'GO', 'GI', 'GU', 'GE']],
  ['z',        '5',  'Z',  'word:zebra',      ['ZA', 'ZU', 'ZE', 'ZO', 'ZY']],
  ['closed-2', '5',  null, null,              ['NA+N', 'WE+R', 'LO+N', 'LO+T', 'BO+T', 'TY+L', 'PA+N', 'TA+M']],
  ['j',        '5',  'J',  'word:jez',        ['JA', 'JO', 'JU', 'JE']],
  ['c',        '5',  'C',  'word:cytryna',    ['CE', 'CA', 'CO', 'CU', 'CY']],
  ['h',        '5',  'H',  'word:helikopter', ['HI', 'HA', 'HO', 'HU', 'HE']],
  ['f',        '5',  'F',  'word:foka',       ['FA', 'FO', 'FU', 'FE', 'FI']],
];

// [phoneme, cue words]
// prettier-ignore
const E0_PHONEMES: readonly PhonemeRow[] = [
  ['k', ['word:kot', 'word:kura']],
  ['l', ['word:lis', 'word:lew']],
  ['m', ['word:mis', 'word:mysz']],
  ['s', ['word:sowa', 'word:sok']],
  ['d', ['word:dom', 'word:delfin']],
];

// To check with the child (R1): does the child know UFO, INDYK, ELF, IGŁA, OSIOŁ and ARBUZ?
// [text, level of first use, number, stem, OpenMoji hexcode, OpenMoji annotation]
// prettier-ignore
const CUE_WORDS: readonly CueWordRow[] = [
  ['AUTO',       '1',  'sg', 'auto',       '1F697', 'automobile'],
  ['ANANAS',     '1',  'sg', 'ananas',     '1F34D', 'pineapple'],
  ['ARBUZ',      '1',  'sg', 'arbuz',      '1F349', 'watermelon'],
  ['OSIOŁ',      '1',  'sg', 'osiol',      '1FACF', 'donkey'],
  ['UCHO',       '1',  'sg', 'ucho',       '1F442', 'ear'],
  ['USTA',       '1',  'pl', 'usta',       '1F444', 'mouth'],
  ['UFO',        '1',  'sg', 'ufo',        '1F6F8', 'flying saucer'],
  ['IGŁA',       '1',  'sg', 'igla',       '1FAA1', 'sewing needle'],
  ['INDYK',      '1',  'sg', 'indyk',      '1F983', 'turkey'],
  ['ELF',        '1',  'sg', 'elf',        '1F9DD', 'elf'],
  ['MIŚ',        '0',  'sg', 'mis',        '1F9F8', 'teddy bear'],
  ['MYSZ',       '0',  'sg', 'mysz',       '1F42D', 'mouse face'],
  ['LEW',        '0',  'sg', 'lew',        '1F981', 'lion'],
  ['TĘCZA',      '2b', 'sg', 'tecza',      '1F308', 'rainbow'],
  ['TORT',       '2b', 'sg', 'tort',       '1F382', 'birthday cake'],
  ['POMIDOR',    '2b', 'sg', 'pomidor',    '1F345', 'tomato'],
  ['DELFIN',     '0',  'sg', 'delfin',     '1F42C', 'dolphin'],
  ['WĄŻ',        '3',  'sg', 'waz',        '1F40D', 'snake'],
  ['WILK',       '3',  'sg', 'wilk',       '1F43A', 'wolf'],
  ['RAKIETA',    '4',  'sg', 'rakieta',    '1F680', 'rocket'],
  ['GORYL',      '5',  'sg', 'goryl',      '1F98D', 'gorilla'],
  ['ZEBRA',      '5',  'sg', 'zebra',      '1F993', 'zebra'],
  ['ZAMEK',      '5',  'sg', 'zamek',      '1F3F0', 'castle'],
  ['JEŻ',        '5',  'sg', 'jez',        '1F994', 'hedgehog'],
  ['JABŁKO',     '5',  'sg', 'jablko',     '1F34E', 'red apple'],
  ['CYTRYNA',    '5',  'sg', 'cytryna',    '1F34B', 'lemon'],
  ['HELIKOPTER', '5',  'sg', 'helikopter', '1F681', 'helicopter'],
  ['FRYTKI',     '5',  'pl', 'frytki',     '1F35F', 'french fries'],
];

/*
 * To check with the child (R1):
 * - e7Eligible true (the picture alone must name the word): LUPA, MAMUTY, LOKOMOTYWA, NUTY, SOK,
 *   TULIPANY (the weakest picture), JAJO, MEDUZA, PARASOLE and TELEFONY.
 * - e7Eligible false (could become true): PALETA, AWOKADO, ZUPA and JAGODY.
 * - Does the child know LUPA, MEDUZA, AWOKADO, MAMUTY and KOALA?
 */
// [text, level, parts, number, stem, OpenMoji hexcode, OpenMoji annotation, copies, e7Eligible]
// prettier-ignore
const READING_WORDS: readonly ReadingWordRow[] = [
  // Level 2
  ['LAMA',       '2',  ['LA', 'MA'],                   'sg', 'lama',       '1F999',            'llama',                        1, true],
  ['LAMY',       '2',  ['LA', 'MY'],                   'pl', 'lama',       '1F999',            'llama',                        3, true],
  ['MAMA',       '2',  ['MA', 'MA'],                   'sg', 'mama',       '1F469-200D-1F467', 'family: woman, girl',          1, false],
  // Level 2b
  ['LUPA',       '2b', ['LU', 'PA'],                   'sg', 'lupa',       '1F50D',            'magnifying glass tilted left', 1, true],
  ['MAMUTY',     '2b', ['MA', 'MU', 'TY'],             'pl', 'mamut',      '1F9A3',            'mammoth',                      3, true],
  ['MAPA',       '2b', ['MA', 'PA'],                   'sg', 'mapa',       '1F5FA',            'world map',                    1, true],
  ['MOTYLE',     '2b', ['MO', 'TY', 'LE'],             'pl', 'motyl',      '1F98B',            'butterfly',                    3, true],
  ['PALETA',     '2b', ['PA', 'LE', 'TA'],             'sg', 'paleta',     '1F3A8',            'artist palette',               1, false],
  ['TATA',       '2b', ['TA', 'TA'],                   'sg', 'tata',       '1F468-200D-1F467', 'family: man, girl',            1, false],
  // Level 3
  ['DOMY',       '3',  ['DO', 'MY'],                   'pl', 'dom',        '1F3D8',            'houses',                       1, true],
  ['LODY',       '3',  ['LO', 'DY'],                   'pl', 'lody',       '1F366',            'soft ice cream',               1, true],
  ['MEDALE',     '3',  ['ME', 'DA', 'LE'],             'pl', 'medal',      '1F3C5',            'sports medal',                 3, true],
  ['WODA',       '3',  ['WO', 'DA'],                   'sg', 'woda',       '1F4A7',            'droplet',                      1, false],
  // Level 3b
  ['AWOKADO',    '3b', ['A', 'WO', 'KA', 'DO'],        'sg', 'awokado',    '1F951',            'avocado',                      1, false],
  ['KAWA',       '3b', ['KA', 'WA'],                   'sg', 'kawa',       '2615',             'hot beverage',                 1, false],
  ['KIWI',       '3b', ['KI', 'WI'],                   'sg', 'kiwi',       '1F95D',            'kiwi fruit',                   1, true],
  ['KOALA',      '3b', ['KO', 'A', 'LA'],              'sg', 'koala',      '1F428',            'koala',                        1, true],
  ['KOTY',       '3b', ['KO', 'TY'],                   'pl', 'kot',        '1F408',            'cat',                          3, true],
  ['LISY',       '3b', ['LI', 'SY'],                   'pl', 'lis',        '1F98A',            'fox',                          3, true],
  ['LOKOMOTYWA', '3b', ['LO', 'KO', 'MO', 'TY', 'WA'], 'sg', 'lokomotywa', '1F682',            'locomotive',                   1, true],
  ['OKO',        '3b', ['O', 'KO'],                    'sg', 'oko',        '1F441',            'eye',                          1, true],
  ['SAMOLOTY',   '3b', ['SA', 'MO', 'LO', 'TY'],       'pl', 'samolot',    '2708',             'airplane',                     3, true],
  ['SOWA',       '3b', ['SO', 'WA'],                   'sg', 'sowa',       '1F989',            'owl',                          1, true],
  // Level 4
  ['ANANASY',    '4',  ['A', 'NA', 'NA', 'SY'],        'pl', 'ananas',     '1F34D',            'pineapple',                    3, true],
  ['BALONY',     '4',  ['BA', 'LO', 'NY'],             'pl', 'balon',      '1F388',            'balloon',                      3, true],
  ['BANANY',     '4',  ['BA', 'NA', 'NY'],             'pl', 'banan',      '1F34C',            'banana',                       3, true],
  ['BUTY',       '4',  ['BU', 'TY'],                   'pl', 'but',        '1F45F',            'running shoe',                 2, true],
  ['KANAPA',     '4',  ['KA', 'NA', 'PA'],             'sg', 'kanapa',     '1F6CB',            'couch and lamp',               1, false],
  ['KORONA',     '4',  ['KO', 'RO', 'NA'],             'sg', 'korona',     '1F451',            'crown',                        1, true],
  ['KURA',       '4',  ['KU', 'RA'],                   'sg', 'kura',       '1F414',            'chicken',                      1, true],
  ['MOTORY',     '4',  ['MO', 'TO', 'RY'],             'pl', 'motor',      '1F3CD',            'motorcycle',                   3, true],
  ['NUTY',       '4',  ['NU', 'TY'],                   'pl', 'nuta',       '1F3B5',            'musical note',                 1, true],
  ['OKULARY',    '4',  ['O', 'KU', 'LA', 'RY'],        'pl', 'okulary',    '1F453',            'glasses',                      1, true],
  ['PARASOLE',   '4',  ['PA', 'RA', 'SO', 'LE'],       'pl', 'parasol',    '2602',             'umbrella',                     3, true],
  ['POMIDORY',   '4',  ['PO', 'MI', 'DO', 'RY'],       'pl', 'pomidor',    '1F345',            'tomato',                       3, true],
  ['REKINY',     '4',  ['RE', 'KI', 'NY'],             'pl', 'rekin',      '1F988',            'shark',                        3, true],
  ['ROBAKI',     '4',  ['RO', 'BA', 'KI'],             'pl', 'robak',      '1FAB1',            'worm',                         3, true],
  ['ROBOTY',     '4',  ['RO', 'BO', 'TY'],             'pl', 'robot',      '1F916',            'robot',                        3, true],
  ['ROWERY',     '4',  ['RO', 'WE', 'RY'],             'pl', 'rower',      '1F6B2',            'bicycle',                      3, true],
  ['RYBA',       '4',  ['RY', 'BA'],                   'sg', 'ryba',       '1F41F',            'fish',                         1, true],
  ['TULIPANY',   '4',  ['TU', 'LI', 'PA', 'NY'],       'pl', 'tulipan',    '1F337',            'tulip',                        3, true],
  // Level 5
  ['BALON',      '5',  ['BA', 'LON'],                  'sg', 'balon',      '1F388',            'balloon',                      1, true],
  ['BANAN',      '5',  ['BA', 'NAN'],                  'sg', 'banan',      '1F34C',            'banana',                       1, true],
  ['BUT',        '5',  ['BUT'],                        'sg', 'but',        '1F45E',            'man’s shoe',                   1, true],
  ['CEBULA',     '5',  ['CE', 'BU', 'LA'],             'sg', 'cebula',     '1F9C5',            'onion',                        1, true],
  ['DOM',        '5',  ['DOM'],                        'sg', 'dom',        '1F3E0',            'house',                        1, true],
  ['FASOLA',     '5',  ['FA', 'SO', 'LA'],             'sg', 'fasola',     '1FAD8',            'beans',                        1, false],
  ['FOKA',       '5',  ['FO', 'KA'],                   'sg', 'foka',       '1F9AD',            'seal',                         1, true],
  ['GAZETA',     '5',  ['GA', 'ZE', 'TA'],             'sg', 'gazeta',     '1F4F0',            'newspaper',                    1, false],
  ['GITARA',     '5',  ['GI', 'TA', 'RA'],             'sg', 'gitara',     '1F3B8',            'guitar',                       1, true],
  ['GORYLE',     '5',  ['GO', 'RY', 'LE'],             'pl', 'goryl',      '1F98D',            'gorilla',                      3, true],
  ['HIPOPOTAM',  '5',  ['HI', 'PO', 'PO', 'TAM'],      'sg', 'hipopotam',  '1F99B',            'hippopotamus',                 1, true],
  ['JAGODY',     '5',  ['JA', 'GO', 'DY'],             'pl', 'jagoda',     '1FAD0',            'blueberries',                  1, false],
  ['JAJO',       '5',  ['JA', 'JO'],                   'sg', 'jajo',       '1F95A',            'egg',                          1, true],
  ['KOT',        '5',  ['KOT'],                        'sg', 'kot',        '1F408',            'cat',                          1, true],
  ['KOZA',       '5',  ['KO', 'ZA'],                   'sg', 'koza',       '1F410',            'goat',                         1, true],
  ['LIS',        '5',  ['LIS'],                        'sg', 'lis',        '1F98A',            'fox',                          1, true],
  ['MEDUZA',     '5',  ['ME', 'DU', 'ZA'],             'sg', 'meduza',     '1FABC',            'jellyfish',                    1, true],
  ['MOTYL',      '5',  ['MO', 'TYL'],                  'sg', 'motyl',      '1F98B',            'butterfly',                    1, true],
  ['NOGA',       '5',  ['NO', 'GA'],                   'sg', 'noga',       '1F9B5',            'leg',                          1, true],
  ['NOS',        '5',  ['NOS'],                        'sg', 'nos',        '1F443',            'nose',                         1, true],
  ['PANDA',      '5',  ['PAN', 'DA'],                  'sg', 'panda',      '1F43C',            'panda',                        1, true],
  ['PAPUGA',     '5',  ['PA', 'PU', 'GA'],             'sg', 'papuga',     '1F99C',            'parrot',                       1, true],
  ['ROBOT',      '5',  ['RO', 'BOT'],                  'sg', 'robot',      '1F916',            'robot',                        1, true],
  ['ROWER',      '5',  ['RO', 'WER'],                  'sg', 'rower',      '1F6B2',            'bicycle',                      1, true],
  ['SAMOLOT',    '5',  ['SA', 'MO', 'LOT'],            'sg', 'samolot',    '2708',             'airplane',                     1, true],
  ['SER',        '5',  ['SER'],                        'sg', 'ser',        '1F9C0',            'cheese wedge',                 1, true],
  ['SERCE',      '5',  ['SER', 'CE'],                  'sg', 'serce',      '2764',             'red heart',                    1, true],
  ['SOK',        '5',  ['SOK'],                        'sg', 'sok',        '1F9C3',            'beverage box',                 1, true],
  ['TELEFONY',   '5',  ['TE', 'LE', 'FO', 'NY'],       'pl', 'telefon',    '1F4F1',            'mobile phone',                 3, true],
  ['TULIPAN',    '5',  ['TU', 'LI', 'PAN'],            'sg', 'tulipan',    '1F337',            'tulip',                        1, true],
  ['ZUPA',       '5',  ['ZU', 'PA'],                   'sg', 'zupa',       '1F372',            'pot of food',                  1, false],
];

/** G10: sounds that can be stretched ("mmm"): the vowels and M L S W Z F R N J H. */
const CONTINUANTS: ReadonlySet<string> = new Set('AOUIEYMLSWZFRNJH');

const letterId = (glyph: string): LetterId => `letter:${glyph.toLowerCase()}`;
const syllableId = (text: string): SyllableId => `syl:${text.toLowerCase()}`;
const wordId = (text: string): WordId => `word:${asciiSlug(text)}`;
const stepId = (slug: string): StepId => `step:${slug}`;
/** G11: a one-letter part (the O of O-KO) is the vowel's letter item, not a syllable. */
const partId = (text: string): WordPart =>
  toGraphemes(text).length === 1 && VOWELS.has(text) ? letterId(text) : syllableId(text);
const LETTERS: ReadonlySet<string> = new Set(STEPS.flatMap(([, , letter]) => letter ?? []));

function lettersOf([slug, level, glyph, keyWord]: StepRow): LetterDef[] {
  if (glyph === null) return [];
  return [
    {
      id: letterId(glyph),
      glyph,
      phoneme: phonemeOf(glyph),
      vowel: VOWELS.has(glyph),
      continuant: CONTINUANTS.has(glyph),
      level,
      step: stepId(slug),
      cueWord: keyWord,
    },
  ];
}

/** 'MA' -> M + A, 'KO+T' -> KO + T. */
function slideOf(row: string): {
  text: string;
  blend: [LetterId | SyllableId, LetterId | SyllableId];
} {
  const text = row.replace('+', '');
  const [start = '', ...rest] = toGraphemes(text);
  const [first, second] = row.includes('+') ? row.split('+') : [start, rest.join('')];
  const item = (part = '') => (LETTERS.has(part) ? letterId(part) : syllableId(part));
  return { text, blend: [item(first), item(second)] };
}

function syllablesOf([slug, level, , , rows]: StepRow): SyllableDef[] {
  return rows.map((row): SyllableDef => {
    const { text, blend } = slideOf(row);
    return {
      id: syllableId(text),
      text,
      graphemes: toGraphemes(text),
      kind: VOWELS.has(text.slice(-1)) ? 'open' : 'closed',
      blend,
      level,
      step: stepId(slug),
    };
  });
}

function stepOf([slug, level, glyph, , rows]: StepRow): StepDef {
  return {
    id: stepId(slug),
    level,
    letter: glyph === null ? null : letterId(glyph),
    syllables: rows.map((row) => syllableId(slideOf(row).text)),
    teaches: [],
  };
}

function cueWordOf([text, level, number, stem, hexcode]: CueWordRow): WordDef {
  return {
    id: wordId(text),
    text,
    role: 'cue',
    parts: [],
    graphemes: toGraphemes(text),
    number,
    image: hexcode,
    firstSound: firstSoundOf(text),
    level,
    e7Eligible: false,
    stem,
  };
}

function readingWordOf(row: ReadingWordRow): WordDef {
  const [text, level, parts, number, stem, hexcode, , , e7Eligible] = row;
  return {
    id: wordId(text),
    text,
    role: 'reading',
    parts: parts.map(partId),
    graphemes: toGraphemes(text),
    number,
    image: hexcode,
    firstSound: firstSoundOf(text),
    level,
    e7Eligible,
    stem,
  };
}

/** The whole MVP content. The engine reads it through indexContent(curriculum). */
export const curriculum: Content = {
  levelOrder: LEVEL_ORDER,
  letters: STEPS.flatMap(lettersOf),
  syllables: STEPS.flatMap(syllablesOf),
  looseSyllables: [],
  words: [...CUE_WORDS.map(cueWordOf), ...READING_WORDS.map(readingWordOf)],
  phonemes: E0_PHONEMES.map(([phoneme, cueWords]): PhonemeDef => ({
    id: `phon:${phoneme}`,
    phoneme,
    cueWords,
  })),
  steps: STEPS.map(stepOf),
  visualPairs: [['C', 'G']],
  // A shark is a fish: REKINY would also answer RYBA (G14). Add any new pair of this kind here.
  pictureConflicts: [['word:ryba', 'word:rekiny']],
};

/** How the UI draws each word's picture (OpenMoji 17.0.0; plurals may repeat the emoji, G13). */
export const wordPictures: ReadonlyMap<WordId, WordPicture> = new Map([
  ...CUE_WORDS.map(([text, , , , hexcode, annotation]): [WordId, WordPicture] => [
    wordId(text),
    { hexcode, annotation, copies: 1 },
  ]),
  ...READING_WORDS.map(([text, , , , , hexcode, annotation, copies]): [WordId, WordPicture] => [
    wordId(text),
    { hexcode, annotation, copies },
  ]),
]);
