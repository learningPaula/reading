/**
 * The curriculum: letters, syllables and the introduction sequence (levels 1-5: the MVP, R1 content
 * draft; levels 6 and 7: docs/superpowers/plans/2026-12-23-poziomy-6-7.md). The words are in
 * words.ts. Ids follow the shared conventions (`letter:m`, `syl:ma`, `word:mis`, `phon:k`,
 * `step:m`). The rows below are the data; the functions under them only derive the content model.
 * tests/content/curriculum.test.ts checks every rule.
 *
 * Owner defaults (easy to change):
 * - D4: capitals first. The small letters come after level 5 (docs/superpowers/plans/
 *   2026-12-23-male-litery.md), or never: the parent decides (Z5).
 * - Vowel order A U I O E Y: reorder the first six STEPS rows to change it.
 * - Y has no cue word, because no Polish word starts with Y (G3). E1 for Y plays its sound alone.
 * - LALA (R1) is left out: OpenMoji 17.0.0 has no plain doll and every word needs a picture.
 */
import {
  SOFT_I,
  VOWELS,
  asciiSlug,
  firstSoundOf,
  hasCluster,
  phonemeOf,
  softens,
  toGraphemes,
} from './graphemes';
import { LEVEL_ORDER } from './index';
import { SENTENCES } from './sentences';
import type { SentenceRow } from './sentences';
import type {
  Content,
  LetterDef,
  LetterId,
  LevelId,
  LooseSyllableDef,
  PhonemeDef,
  SentenceDef,
  SentenceWord,
  SmallId,
  SmallLetterDef,
  StepDef,
  StepId,
  SyllableDef,
  SyllableId,
  WordDef,
  WordId,
  WordPart,
  WordPicture,
} from './types';
import { CUE_WORDS, LATER_WORDS, PICTURE_CONFLICTS, READING_WORDS } from './words';
import type { CueWordRow, ReadingWordRow } from './words';

/**
 * One step of the introduction sequence (G7, D5): a vowel, a letter or digraph with some syllables,
 * only syllables (letter null), or small letters. The last column: spelling that the syllables teach
 * on top.
 */
type StepRow = readonly [
  slug: string,
  level: LevelId,
  letter: string | null,
  keyWord: WordId | null,
  syllablesOrSmall: readonly string[],
  teaches?: readonly string[],
];
/** E0 side path (level 0): a phoneme and its cue words (G8: at least two). */
type PhonemeRow = readonly [phoneme: string, cueWords: readonly WordId[]];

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
 *
 * The small letters (levels 5b-5e, SPEC §11 "after level 5"): only the shape is new, the child knows
 * the sound and the syllables.
 * - First the shapes that are the same as the capital, only smaller (o, k, s, w, y, p), then the rest.
 * - Shapes easily taken for each other (SMALL_LOOK_ALIKES: b d p, a o d g, n u h) never stand in
 *   steps next to each other nor on one level. Among the orders that keep this rule, this one lets
 *   the child read whole words in small letters the soonest: 10 of level 1-5's after 3 steps, 31 after 5.
 *   m, r and u do meet (n, u, h, m and r are more than four levels can keep apart), and so do j and l.
 *
 * Levels 6 and 7 (the SPEC lists their letters; order and syllables were chosen here):
 * - Two consonants side by side come first, without a new letter: most words of these levels have
 *   them (KRO-KO-DYL, MAŁ-PA). STO opens the step, because S can be stretched: „sss, to, sto”.
 * - The letters of both levels are mixed, so that signs easily taken for each other never stand in
 *   steps next to each other nor on one sub-level: Ś Ć Ź, SZ CZ RZ, DZ DŹ DŻ, Ą and Ę, Ś and SZ.
 * - A soft consonant and its spelling with I are one step, as in primers: Ń and NI, Ś and SI. The
 *   slide says it all: N + I is NI, NI + A is NIA. The I that only softens (PI + E is PIE) comes
 *   before them.
 * - Few syllables are taught, because the parent records each (M4). The others stand only in words.
 * - No syllable that is a word of refusal: after a right answer the child would hear „nie” or „źle”.
 */
// [slug, level, new letter, E1 key word, syllables in introduction order, what they teach on top]
// A syllable is written with what slides together in E4: 'MA' = M + A, 'KO+T' = KO + T. Without "+"
// its first grapheme slides into the rest: 'KRO' = K + RO, 'NIA' = NI + A. Lowercase is a small letter.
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
  ['small-1',  '5b', null, null,              ['o', 'k', 's']],
  ['small-2',  '5b', null, null,              ['w', 'y', 'p']],
  ['small-3',  '5c', null, null,              ['a', 't', 'n']],
  ['small-4',  '5c', null, null,              ['e', 'j', 'b']],
  ['small-5',  '5d', null, null,              ['m', 'l', 'u']],
  ['small-6',  '5d', null, null,              ['z', 'r', 'd']],
  ['small-7',  '5e', null, null,              ['c', 'i', 'f']],
  ['small-8',  '5e', null, null,              ['h', 'g']],
  ['clusters', '6',  null, null,              ['STO', 'KRO', 'PLA', 'DRA']],
  ['l-stroke', '6',  'Ł',  'word:lopata',     ['ŁA', 'ŁO', 'PI+Ł']],
  ['o-acute',  '6b', 'Ó',  'word:gora',       ['GÓ', 'RÓ']],
  ['z-dot',    '6b', 'Ż',  'word:zaba',       ['ŻA', 'ŻE', 'ŻY']],
  ['soft-i',   '6c', null, null,              ['PI+E', 'WI+E', 'MI+A'], [SOFT_I]],
  ['e-ogonek', '6c', 'Ę',  'word:weze',       ['WĘ', 'RĘ', 'ZĘ']],
  ['sz',       '6d', 'SZ', 'word:szalik',     ['SZA', 'SZY', 'MY+SZ']],
  ['n-acute',  '6d', 'Ń',  'word:kon',        ['KO+Ń', 'N+I', 'NIA'], ['NI']],
  ['a-ogonek', '6e', 'Ą',  'word:waz',        ['WĄ', 'ZĄ', 'GĄ']],
  ['cz',       '6e', 'CZ', 'word:czapka',     ['CZA', 'CZE', 'CZY']],
  ['s-acute',  '7',  'Ś',  'word:slimak',     ['MI+Ś', 'ŚLI', 'S+I', 'SIE'], ['SI']],
  ['rz',       '7',  'RZ', 'word:rzodkiewka', ['RZE', 'RZA']],
  ['c-acute',  '7b', 'Ć',  'word:lisc',       ['PI+Ć', 'C+I', 'CIA', 'CIE'], ['CI']],
  ['dz-dot',   '7b', 'DŻ', 'word:dzem',       ['DŻE', 'DŻI']],
  ['z-acute',  '7c', 'Ź',  'word:zrebak',     ['ŹRE', 'Z+I', 'ZIE', 'ZIA'], ['ZI']],
  ['dz',       '7c', 'DZ', 'word:dzwonek',    ['DZA', 'DZE']],
  ['ch',       '7d', 'CH', 'word:chomik',     ['CHA', 'CHO']],
  ['dz-acute', '7d', 'DŹ', 'word:dzwig',      ['DŹWI', 'DZ+I', 'DZIE', 'DZIA'], ['DZI']],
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

/**
 * G12, each row: a sign and those that look like it, a digraph and its letters included.
 * indexContent() adds the ones that only sound alike (SOUND_PAIRS).
 */
const LOOK_ALIKES: readonly string[] = [
  'C G Ć CI CZ CH',
  'L Ł',
  'O Ó Ą',
  'A Ą',
  'E Ę',
  'N Ń NI',
  'S Ś SI SZ',
  'Z Ż Ź ZI SZ CZ RZ DZ DŹ DŻ',
  'Ż Ź DŻ',
  'Ź DŹ',
  'R RZ',
  'H CH',
  'D DZ DŹ DŻ',
  'SZ CZ RZ DZ DŹ DŻ',
  'CZ CH RZ DZ DŹ DŻ',
  'RZ DZ DŹ DŻ',
  'DZ DZI DŹ DŻ',
  'DŹ DŻ',
];
/**
 * The same for small letters: turned or mirrored shapes, a bowl or an arch with one stroke more. In
 * Andika, as in school handwriting, a and g are one bowl with a stem: ą and g differ only below it.
 */
const SMALL_LOOK_ALIKES: readonly string[] = [
  'a o d g',
  'o d g',
  'b d p h',
  'd p g',
  'p g',
  'c e o',
  'e o',
  'n u h m r',
  'h m r u',
  'u y',
  'h k',
  'm w',
  'i j l',
  'l t',
  't f ł',
  'y g',
  'g j ą',
];
/** Phonemes that only a trained ear tells apart. */
const SOUND_PAIRS: readonly (readonly [string, string])[] = [
  ['ś', 'sz'],
  ['ć', 'cz'],
  ['ź', 'ż'],
  ['dź', 'dż'],
  ['dź', 'dz'],
  ['dż', 'dz'],
  ['ą', 'ę'],
];

/**
 * G10: sounds that can be stretched ("mmm"). Ł is not one of them: held for a second it is „uuu”, the
 * sound of U and Ó.
 */
const CONTINUANTS: ReadonlySet<string> = new Set(
  'A O U I E Y Ó Ą Ę M L S W Z F R N J H Ż Ń Ś Ź SZ RZ CH'.split(' '),
);

const letterId = (glyph: string): LetterId => `letter:${glyph.toLowerCase()}`;
const syllableId = (text: string): SyllableId => `syl:${text.toLowerCase()}`;
const smallId = (glyph: string): SmallId => `small:${glyph}`;
/** A row of a step holds small letters when it is written in lowercase. */
const isSmall = (text: string): boolean => text !== text.toUpperCase();
const wordId = (text: string): WordId => `word:${asciiSlug(text)}`;
const stepId = (slug: string): StepId => `step:${slug}`;
const LETTERS: ReadonlySet<string> = new Set(STEPS.flatMap(([, , letter]) => letter ?? []));
/** G11: a part that is one letter (the O of O-KO, the T of KO + T) is that letter's item. */
const partId = (text: string): WordPart => (LETTERS.has(text) ? letterId(text) : syllableId(text));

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
  const [first = '', second = ''] = row.includes('+') ? row.split('+') : [start, rest.join('')];
  return { text, blend: [partId(first), partId(second)] };
}

function smallLettersOf([slug, level, , , rows]: StepRow): SmallLetterDef[] {
  return rows.filter(isSmall).map((glyph) => ({
    id: smallId(glyph),
    glyph,
    letter: letterId(glyph),
    level,
    step: stepId(slug),
  }));
}

function syllablesOf([slug, level, , , rows]: StepRow): SyllableDef[] {
  return rows
    .filter((row) => !isSmall(row))
    .map((row): SyllableDef => {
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

function stepOf([slug, level, glyph, , rows, teaches = []]: StepRow): StepDef {
  return {
    id: stepId(slug),
    level,
    letter: glyph === null ? null : letterId(glyph),
    syllables: rows.filter((row) => !isSmall(row)).map((row) => syllableId(slideOf(row).text)),
    small: rows.filter(isSmall).map(smallId),
    teaches,
  };
}

/** The words of levels 6 and 7 as reading rows: the step they stand under gives the level. */
const LATER_ROWS: readonly ReadingWordRow[] = STEPS.flatMap(([slug, level]) =>
  (LATER_WORDS[slug] ?? []).map(([tiles, ...rest]): ReadingWordRow => {
    const parts = tiles.split(/[-+]/);
    return [parts.join(''), level, parts, ...rest];
  }),
);
const ALL_READING_WORDS: readonly ReadingWordRow[] = [...READING_WORDS, ...LATER_ROWS];

/**
 * The syllables that stand only in words. A loose syllable waits for the last step that teaches
 * something of its spelling, and at least for the first step of level 6: two consonants side by side.
 */
function looseSyllablesOf(rows: readonly ReadingWordRow[]): LooseSyllableDef[] {
  const taught = new Set(
    STEPS.flatMap(([, , , , syllables]) => syllables.map((s) => slideOf(s).text)),
  );
  const stepWith = (spelling: string) =>
    STEPS.findIndex(([, , letter, , , teaches = []]) => [letter, ...teaches].includes(spelling));
  const clusters = STEPS.findIndex(([slug]) => slug === 'clusters');
  const texts = new Set(rows.flatMap(([, , parts]) => parts));
  return [...texts]
    .filter((text) => !LETTERS.has(text) && !taught.has(text))
    .map((text): LooseSyllableDef => {
      const graphemes = toGraphemes(text);
      const spelling = softens(text) ? [...graphemes, SOFT_I] : graphemes;
      const [slug = ''] = STEPS[Math.max(clusters, ...spelling.map(stepWith))] ?? [];
      return { id: syllableId(text), text, graphemes, after: stepId(slug) };
    });
}

const READING_TEXTS: ReadonlySet<string> = new Set(ALL_READING_WORDS.map(([text]) => text));
const SYLLABLE_TEXTS: ReadonlySet<string> = new Set(
  STEPS.flatMap(syllablesOf).map(({ text }) => text),
);

/** MA, JE, NA and TO are syllables too: the child knows them, maybe in the parent's voice. */
function audioOf(word: string): SentenceWord['audio'] {
  if (READING_TEXTS.has(word)) return wordId(word);
  return SYLLABLE_TEXTS.has(word) ? syllableId(word) : `form:${word.toLowerCase()}`;
}

/**
 * Every step whose letter or spelling stands in the words. Two consonants side by side in a form (JEST,
 * PSA) wait for the step that teaches them; the words of the program (PANDA) have their own needs.
 */
function stepsOf(words: readonly string[]): StepId[] {
  const spelling = new Set(words.flatMap((word) => toGraphemes(word)));
  if (words.some(softens)) spelling.add(SOFT_I);
  const cluster = words.some((word) => !READING_TEXTS.has(word) && hasCluster(word));
  return STEPS.filter(
    ([slug, , letter, , , teaches = []]) =>
      [letter, ...teaches].some((part) => part !== null && spelling.has(part)) ||
      (cluster && slug === 'clusters'),
  ).map(([slug]) => stepId(slug));
}

function sentenceOf([text, scene]: SentenceRow): SentenceDef {
  const words = text.split(' ');
  return {
    id: `sent:${words.map(asciiSlug).join('_')}`,
    text: `${text}.`,
    words: words.map((text): SentenceWord => ({ text, audio: audioOf(text) })),
    scene: scene.split(' ').map(wordId),
    steps: stepsOf(words),
  };
}

/** The first of each row paired with each of the others. */
const pairsOf = (rows: readonly string[]): [string, string][] =>
  rows.flatMap((row) => {
    const [first = '', ...others] = row.split(' ');
    return others.map((other): [string, string] => [first, other]);
  });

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

/** The whole content. The engine reads it through indexContent(curriculum). */
export const curriculum: Content = {
  levelOrder: LEVEL_ORDER,
  letters: STEPS.flatMap(lettersOf),
  smallLetters: STEPS.flatMap(smallLettersOf),
  syllables: STEPS.flatMap(syllablesOf),
  looseSyllables: looseSyllablesOf(ALL_READING_WORDS),
  words: [...CUE_WORDS.map(cueWordOf), ...ALL_READING_WORDS.map(readingWordOf)],
  sentences: Object.values(SENTENCES).flat().map(sentenceOf),
  phonemes: E0_PHONEMES.map(([phoneme, cueWords]): PhonemeDef => ({
    id: `phon:${phoneme}`,
    phoneme,
    cueWords,
  })),
  steps: STEPS.map(stepOf),
  visualPairs: pairsOf([...LOOK_ALIKES, ...SMALL_LOOK_ALIKES]),
  soundPairs: SOUND_PAIRS,
  pictureConflicts: pairsOf(PICTURE_CONFLICTS).map(([a, b]) => [wordId(a), wordId(b)]),
};

/** How the UI draws each word's picture (OpenMoji 17.0.0; plurals may repeat the emoji, G13). */
export const wordPictures: ReadonlyMap<WordId, WordPicture> = new Map([
  ...CUE_WORDS.map(([text, , , , hexcode, annotation]): [WordId, WordPicture] => [
    wordId(text),
    { hexcode, annotation, copies: 1 },
  ]),
  ...ALL_READING_WORDS.map(([text, , , , , hexcode, annotation, copies]): [WordId, WordPicture] => [
    wordId(text),
    { hexcode, annotation, copies },
  ]),
]);
