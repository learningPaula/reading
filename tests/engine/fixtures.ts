/**
 * Hand-made content and builders for the engine tests. The content is small on purpose:
 * vowels A O U I E Y (level 1), M with 6 syllables and L with 5 (level 2), T with 3 (level 2b),
 * then on level 5: G (GA GO), a closed step (LOT = LO+T, TAM = TA+M) and C (CA CO). LATER_CONTENT and
 * SMALL_CONTENT add steps like those of levels 6-7 and of the small letters.
 * It is not the real curriculum (Part A); it only has to satisfy the content contract.
 */
import { SOFT_I, asciiSlug, toGraphemes } from '../../src/content/graphemes';
import { indexContent, itemKindOf, LEVEL_ORDER } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type {
  AttemptLog,
  AudioAvailability,
  AudioKey,
  Content,
  ContentIndex,
  E0Task,
  E2Task,
  EngineContext,
  EngineParams,
  FirstAttempt,
  ItemId,
  ItemProgress,
  LetterDef,
  LetterId,
  LevelId,
  LocalDate,
  PhonemeDef,
  PlanningView,
  ProgressMap,
  SessionRecord,
  SessionState,
  SessionTaskEntry,
  SmallLetterDef,
  StepDef,
  StepId,
  SyllableDef,
  SyllableId,
  TaskAnswer,
  WordDef,
  WordId,
  WordPart,
} from '../../src/engine/types';

export const TODAY: LocalDate = '2027-01-11';
export const YESTERDAY: LocalDate = '2027-01-10';
export const TOMORROW: LocalDate = '2027-01-12';
/** An earlier day for "introduced long ago". */
export const EARLIER: LocalDate = '2027-01-04';

const STOPS = new Set(['T', 'G', 'C']);
const VOWELS = ['A', 'O', 'U', 'I', 'E', 'Y'] as const;

const lower = (s: string): string => s.toLowerCase();

function letter(glyph: string, level: LevelId, cueWord: WordId | null): LetterDef {
  const vowel = (VOWELS as readonly string[]).includes(glyph);
  return {
    id: `letter:${lower(glyph)}`,
    glyph,
    phoneme: lower(glyph),
    vowel,
    continuant: !STOPS.has(glyph),
    level,
    step: `step:${lower(glyph)}`,
    cueWord,
  };
}

const LETTERS: readonly LetterDef[] = [
  letter('A', '1', 'word:auto'),
  letter('O', '1', 'word:oko'),
  letter('U', '1', 'word:ucho'),
  letter('I', '1', 'word:igla'),
  letter('E', '1', 'word:emu'),
  letter('Y', '1', null),
  letter('M', '2', 'word:mis'),
  letter('L', '2', 'word:lis'),
  letter('T', '2b', 'word:tort'),
  letter('G', '5', 'word:gitara'),
  letter('C', '5', 'word:cytryna'),
];

function openSyllable(text: string, level: LevelId): SyllableDef {
  return {
    id: `syl:${lower(text)}`,
    text,
    graphemes: toGraphemes(text),
    kind: 'open',
    blend: [`letter:${lower(text.charAt(0))}`, `letter:${lower(text.charAt(1))}`],
    level,
    step: `step:${lower(text.charAt(0))}`,
  };
}

function closedSyllable(text: string, step: StepId): SyllableDef {
  return {
    id: `syl:${lower(text)}`,
    text,
    graphemes: toGraphemes(text),
    kind: 'closed',
    blend: [`syl:${lower(text.slice(0, 2))}`, `letter:${lower(text.charAt(2))}`],
    level: '5',
    step,
  };
}

const FAMILIES: readonly (readonly [string, LevelId, readonly string[]])[] = [
  ['M', '2', ['MA', 'MO', 'MU', 'MI', 'ME', 'MY']],
  ['L', '2', ['LA', 'LO', 'LU', 'LI', 'LE']],
  ['T', '2b', ['TA', 'TO', 'TY']],
  ['G', '5', ['GA', 'GO']],
  ['C', '5', ['CA', 'CO']],
];

const SYLLABLES: readonly SyllableDef[] = [
  ...FAMILIES.flatMap(([, level, texts]) => texts.map((t) => openSyllable(t, level))),
  closedSyllable('LOT', 'step:closed-1'),
  closedSyllable('TAM', 'step:closed-1'),
];

const familyIds = (glyph: string): SyllableId[] =>
  SYLLABLES.filter((s) => s.kind === 'open' && s.text.startsWith(glyph)).map((s) => s.id);

const vowelStep = (glyph: string): StepDef => ({
  id: `step:${lower(glyph)}`,
  level: '1',
  letter: `letter:${lower(glyph)}`,
  syllables: [],
  small: [],
  teaches: [],
});

const consonantStep = (glyph: string, level: LevelId): StepDef => ({
  id: `step:${lower(glyph)}`,
  level,
  letter: `letter:${lower(glyph)}`,
  syllables: familyIds(glyph),
  small: [],
  teaches: [],
});

const STEPS: readonly StepDef[] = [
  ...VOWELS.map(vowelStep),
  consonantStep('M', '2'),
  consonantStep('L', '2'),
  consonantStep('T', '2b'),
  consonantStep('G', '5'),
  {
    id: 'step:closed-1',
    level: '5',
    letter: null,
    syllables: ['syl:lot', 'syl:tam'],
    small: [],
    teaches: [],
  },
  consonantStep('C', '5'),
];

function partOf(text: string): WordPart {
  return toGraphemes(text).length === 1 ? `letter:${lower(text)}` : `syl:${lower(text)}`;
}

function reading(
  slug: string,
  parts: readonly string[],
  level: LevelId,
  number: 'sg' | 'pl',
  e7Eligible: boolean,
  stem: string,
): WordDef {
  const text = parts.join('');
  return {
    id: `word:${slug}`,
    text,
    role: 'reading',
    parts: parts.map(partOf),
    graphemes: toGraphemes(text),
    number,
    image: `IMG_${text}`,
    firstSound: lower(text.charAt(0)),
    level,
    e7Eligible,
    stem,
  };
}

function cue(slug: string, text: string, firstSound: string, level: LevelId): WordDef {
  return {
    id: `word:${slug}`,
    text,
    role: 'cue',
    parts: [],
    graphemes: toGraphemes(text),
    number: 'sg',
    image: `IMG_${slug.toUpperCase()}`,
    firstSound,
    level,
    e7Eligible: false,
    stem: slug,
  };
}

const WORDS: readonly WordDef[] = [
  reading('mama', ['MA', 'MA'], '2', 'sg', false, 'mama'),
  reading('lama', ['LA', 'MA'], '2', 'sg', true, 'lama'),
  reading('lamy', ['LA', 'MY'], '2', 'pl', true, 'lama'),
  reading('emu', ['E', 'MU'], '2', 'sg', true, 'emu'),
  reading('tata', ['TA', 'TA'], '2b', 'sg', false, 'tata'),
  reading('mata', ['MA', 'TA'], '2b', 'sg', true, 'mata'),
  reading('motyle', ['MO', 'TY', 'LE'], '2b', 'pl', true, 'motyl'),
  reading('mamuty', ['MA', 'MU', 'TY'], '2b', 'pl', true, 'mamut'),
  reading('lot', ['LOT'], '5', 'sg', true, 'lot'),
  cue('auto', 'AUTO', 'a', '1'),
  cue('oko', 'OKO', 'o', '1'),
  cue('ucho', 'UCHO', 'u', '1'),
  cue('igla', 'IGŁA', 'i', '1'),
  cue('mis', 'MIŚ', 'm', '0'),
  cue('mysz', 'MYSZ', 'm', '0'),
  cue('lis', 'LIS', 'l', '0'),
  cue('lew', 'LEW', 'l', '0'),
  cue('kot', 'KOT', 'k', '0'),
  cue('kura', 'KURA', 'k', '0'),
  cue('tort', 'TORT', 't', '2b'),
  cue('gitara', 'GITARA', 'g', '5'),
  cue('cytryna', 'CYTRYNA', 'c', '5'),
];

const PHONEMES: readonly PhonemeDef[] = [
  { id: 'phon:k', phoneme: 'k', cueWords: ['word:kot', 'word:kura'] },
  { id: 'phon:l', phoneme: 'l', cueWords: ['word:lis', 'word:lew'] },
  { id: 'phon:m', phoneme: 'm', cueWords: ['word:mis', 'word:mysz'] },
];

export const CONTENT: Content = {
  levelOrder: LEVEL_ORDER,
  letters: LETTERS,
  smallLetters: [],
  syllables: SYLLABLES,
  words: WORDS,
  phonemes: PHONEMES,
  looseSyllables: [],
  sentences: [],
  steps: STEPS,
  visualPairs: [['C', 'G']],
  soundPairs: [],
  pictureConflicts: [],
};

export const INDEX: ContentIndex = indexContent(CONTENT);

/* ---------------------------------------------------------------- levels 6 and 7 */

/** [slug, level, letter and its phoneme, spelling the step teaches, syllable = what slides in E4] */
type LaterStep = readonly [
  slug: string,
  level: LevelId,
  letter: readonly [glyph: string, phoneme: string, continuant: boolean] | null,
  teaches: readonly string[],
  syllables: readonly (readonly [text: string, first: ItemId, second: ItemId])[],
];

/** One step of every kind that levels 6 and 7 have; the syllables only have to be possible. */
// prettier-ignore
const LATER_STEPS: readonly LaterStep[] = [
  ['clusters', '6',  null,              [],       [['GLO', 'letter:g', 'syl:lo'], ['TLE', 'letter:t', 'syl:le']]],
  ['l-stroke', '6',  ['Ł', 'ł', false], [],       [['ŁA', 'letter:ł', 'letter:a'], ['MAŁ', 'syl:ma', 'letter:ł']]],
  ['o-acute',  '6b', ['Ó', 'u', true],  [],       [['MÓ', 'letter:m', 'letter:ó'], ['LÓ', 'letter:l', 'letter:ó']]],
  ['cz',       '7',  ['CZ', 'cz', false], [],     [['CZA', 'letter:cz', 'letter:a']]],
  ['soft-i',   '7',  null,              [SOFT_I], [['MIA', 'syl:mi', 'letter:a'], ['MIE', 'syl:mi', 'letter:e']]],
  ['c-acute',  '7b', ['Ć', 'ć', false], ['CI'],   [['LEĆ', 'syl:le', 'letter:ć'], ['CI', 'letter:c', 'letter:i'], ['CIA', 'syl:ci', 'letter:a']]],
];

/** [text, parts, loose parts with the step they wait for] */
// prettier-ignore
const LATER_WORDS: readonly (readonly [string, readonly string[], Readonly<Record<string, StepId>>])[] = [
  ['TŁOMIA', ['TŁO', 'MIA'], { TŁO: 'step:l-stroke' }],
  ['MAŁY',   ['MA', 'ŁY'],   { ŁY: 'step:l-stroke' }],
  ['MÓL',    ['MÓ', 'L'],    {}],
  ['CIOCIA', ['CIO', 'CIA'], { CIO: 'step:c-acute' }],
  ['LAĆMA',  ['LAĆ', 'MA'],  { LAĆ: 'step:c-acute' }],
];

/** CONTENT followed by steps like those of levels 6 and 7. */
export const LATER_CONTENT: Content = {
  ...CONTENT,
  letters: [
    ...LETTERS,
    ...LATER_STEPS.flatMap(([slug, level, def]): LetterDef[] => {
      if (def === null) return [];
      const [glyph, phoneme, continuant] = def;
      const base = letter(glyph, level, null);
      return [{ ...base, phoneme, continuant, vowel: glyph === 'Ó', step: `step:${slug}` }];
    }),
  ],
  syllables: [
    ...SYLLABLES,
    ...LATER_STEPS.flatMap(([slug, level, , , syllables]) =>
      syllables.map(([text, first, second]): SyllableDef => ({
        id: `syl:${lower(text)}`,
        text,
        graphemes: toGraphemes(text),
        kind: /[AEIOUYĄĘÓ]$/u.test(text) ? 'open' : 'closed',
        blend: [first, second],
        level,
        step: `step:${slug}`,
      })),
    ),
  ],
  looseSyllables: LATER_WORDS.flatMap(([, , loose]) =>
    Object.entries(loose).map(([text, after]) => ({
      id: `syl:${lower(text)}` as const,
      text,
      graphemes: toGraphemes(text),
      after,
    })),
  ),
  words: [
    ...WORDS,
    cue('czapka', 'CZAPKA', 'cz', '7'),
    ...LATER_WORDS.map(([text, parts]) =>
      reading(asciiSlug(text), parts, '7', 'sg', true, asciiSlug(text)),
    ),
  ],
  steps: [
    ...STEPS,
    ...LATER_STEPS.map(([slug, level, def, teaches, syllables]): StepDef => ({
      id: `step:${slug}`,
      level,
      letter: def === null ? null : `letter:${lower(def[0])}`,
      syllables: syllables.map(([text]): SyllableId => `syl:${lower(text)}`),
      small: [],
      teaches,
    })),
  ],
  visualPairs: [
    ['C', 'G'],
    ['L', 'Ł'],
    ['O', 'Ó'],
    ['C', 'CZ'],
  ],
  soundPairs: [['ć', 'cz']],
};

export const LATER_INDEX: ContentIndex = indexContent(LATER_CONTENT);

/* ---------------------------------------------------------------- small letters */

/** Look-alikes (a/o, a/g, l/t) are in different steps; m, a, t make whole words at once. */
const SMALL_STEPS: readonly (readonly [slug: string, level: LevelId, glyphs: string])[] = [
  ['small-1', '5b', 'mat'],
  ['small-2', '5b', 'loy'],
  ['small-3', '5c', 'gue'],
  ['small-4', '5c', 'ci'],
];

/** LATER_CONTENT with the small letters of CONTENT between level 5 and level 6. */
export const SMALL_CONTENT: Content = {
  ...LATER_CONTENT,
  smallLetters: SMALL_STEPS.flatMap(([slug, level, glyphs]) =>
    [...glyphs].map((glyph): SmallLetterDef => ({
      id: `small:${glyph}`,
      glyph,
      letter: `letter:${glyph}`,
      level,
      step: `step:${slug}`,
    })),
  ),
  steps: [
    ...STEPS,
    ...SMALL_STEPS.map(([slug, level, glyphs]): StepDef => ({
      id: `step:${slug}`,
      level,
      letter: null,
      syllables: [],
      small: [...glyphs].map((glyph) => `small:${glyph}` as const),
      teaches: [],
    })),
    ...LATER_CONTENT.steps.slice(STEPS.length),
  ],
  visualPairs: [...LATER_CONTENT.visualPairs, ['a', 'o'], ['a', 'g'], ['l', 't']],
};

export const SMALL_INDEX: ContentIndex = indexContent(SMALL_CONTENT);

export const PARAMS: EngineParams = DEFAULT_ENGINE_PARAMS;

/* ---------------------------------------------------------------- audio fakes */

export const allAudio: AudioAvailability = { has: () => true, isRecorded: () => true };
export const noAudio: AudioAvailability = { has: () => false, isRecorded: () => false };
/** Generated files exist for everything, but the parent recorded only the phonemes. */
export const recordedOnlyPhonemes: AudioAvailability = {
  has: () => true,
  isRecorded: (key: AudioKey) => key.startsWith('ph:'),
};
/** Everything available except the given keys (neither generated nor recorded). */
export function audioWithout(...missing: AudioKey[]): AudioAvailability {
  const gone = new Set<AudioKey>(missing);
  return { has: (key) => !gone.has(key), isRecorded: (key) => !gone.has(key) };
}

export function ctxOf(
  audio: AudioAvailability = allAudio,
  params: EngineParams = PARAMS,
): EngineContext {
  // E9 has tests of its own (tracing.test.ts); without it the other orders stay easy to read
  return { index: INDEX, params, audio, letterCase: 'lower', tracing: false };
}

/** A planning view over `progress` with all audio, nothing new today and no confusions. */
export function viewOf(progress: ProgressMap, overrides: Partial<PlanningView> = {}): PlanningView {
  return {
    index: INDEX,
    params: PARAMS,
    audio: allAudio,
    letterCase: 'lower',
    today: TODAY,
    progress,
    newToday: new Set<ItemId>(),
    confusions: new Map<ItemId, ReadonlyMap<ItemId, number>>(),
    e0Done: false,
    ...overrides,
  };
}

/* ---------------------------------------------------------------- progress builders */

/** "1101" -> first attempts on `date`, oldest first ("1" = correct). */
export function recentOf(pattern: string, date: LocalDate = YESTERDAY): FirstAttempt[] {
  return [...pattern].map((c) => ({ date, correct: c === '1' }));
}

/** An introduced item, by default learned long ago, box 0, due today, never answered. */
export function item(id: ItemId, overrides: Partial<ItemProgress> = {}): ItemProgress {
  return {
    id,
    kind: itemKindOf(id),
    box: 0,
    dueDate: TODAY,
    introducedAt: EARLIER,
    introducedBy: 'engine',
    correctDays: [],
    recent: [],
    gradedCount: 0,
    day: null,
    masteredAt: null,
    ...overrides,
  };
}

/** A mastered item: box 3, two correct days, not due today. */
export function masteredItem(id: ItemId, overrides: Partial<ItemProgress> = {}): ItemProgress {
  return item(id, {
    box: 3,
    dueDate: TOMORROW,
    correctDays: [EARLIER, YESTERDAY],
    recent: recentOf('11111'),
    gradedCount: 5,
    masteredAt: YESTERDAY,
    ...overrides,
  });
}

/** An item that passes the D5 gate: 5 first attempts, 4 correct, correct on 2 days. */
export function passingItem(id: ItemId, overrides: Partial<ItemProgress> = {}): ItemProgress {
  return item(id, {
    box: 2,
    dueDate: TOMORROW,
    correctDays: [EARLIER, YESTERDAY],
    recent: recentOf('11011'),
    gradedCount: 5,
    ...overrides,
  });
}

export function progressOf(...items: readonly ItemProgress[]): ProgressMap {
  const out: Partial<Record<ItemId, ItemProgress>> = {};
  for (const p of items) out[p.id] = p;
  return out;
}

export const VOWEL_IDS: readonly LetterId[] = VOWELS.map((v): LetterId => `letter:${lower(v)}`);
export const M_FAMILY: readonly SyllableId[] = familyIds('M');
export const L_FAMILY: readonly SyllableId[] = familyIds('L');

/* ---------------------------------------------------------------- log builders */

export function attempt(overrides: Partial<AttemptLog> = {}): AttemptLog {
  return {
    at: 0,
    date: TODAY,
    sessionId: 's1',
    taskIndex: 0,
    exercise: 'E2_FIND_LETTER',
    target: 'letter:a',
    expected: null,
    chosen: 'letter:a',
    options: ['letter:a', 'letter:o'],
    correct: true,
    attemptNo: 1,
    hintUsed: false,
    responseMs: 1500,
    scheduled: true,
    ...overrides,
  };
}

export function sessionRecord(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: 'rec',
    date: TODAY,
    kind: 'regular',
    length: 'normal',
    startedAt: 0,
    endedAt: 1,
    endReason: 'complete',
    tasks: 0,
    graded: 0,
    correct: 0,
    newStep: null,
    continuedStep: null,
    introduced: [],
    e0: { total: 0, correct: 0 },
    checkpoint: null,
    mastered: [],
    ...overrides,
  };
}

/* ---------------------------------------------------------------- task and state builders */

/** A minimal E2 task (for tests that only need a task shape). */
export function e2Task(overrides: Partial<E2Task> = {}): E2Task {
  return {
    id: 's1#0',
    index: 0,
    exercise: 'E2_FIND_LETTER',
    target: 'letter:a',
    graded: true,
    isNew: false,
    introduces: null,
    step: null,
    scheduled: true,
    source: 'review',
    prompt: ['phr:gdzie_jest', 'ph:a'],
    requiredAudio: [],
    display: ['A', 'O'],
    options: [
      { item: 'letter:a', text: 'A', image: null, audio: null },
      { item: 'letter:o', text: 'O', image: null, audio: null },
    ],
    correctIndex: 0,
    ...overrides,
  };
}

/** A minimal E0 task. */
export function e0Task(overrides: Partial<E0Task> = {}): E0Task {
  return {
    id: 's1#0',
    index: 0,
    exercise: 'E0_FIRST_SOUND_PIC',
    target: 'phon:k',
    graded: true,
    isNew: false,
    introduces: null,
    step: null,
    scheduled: true,
    source: 'e0',
    prompt: ['phr:posluchaj', 'word:kot', 'phr:na_jaka_gloske_zaczyna_sie_to_slowo'],
    requiredAudio: [],
    display: [],
    options: [
      { item: 'phon:k', text: null, image: null, audio: 'ph:k' },
      { item: 'phon:l', text: null, image: null, audio: 'ph:l' },
    ],
    correctIndex: 0,
    cueWord: 'word:kot',
    image: 'IMG_KOT',
    ...overrides,
  };
}

/** A task entry with an answer (or none when `answer` is null). */
export function entry(task: E2Task | E0Task, answer: TaskAnswer | null): SessionTaskEntry {
  return {
    task,
    result: answer === null ? null : { taskId: task.id, answer, attempts: [], at: 0 },
  };
}

/** A session state literal with nothing planned yet. */
export function sessionState(overrides: Partial<SessionState> = {}): SessionState {
  return {
    version: 1,
    id: 's1',
    kind: 'regular',
    date: TODAY,
    length: 'normal',
    startedAt: 0,
    activeMs: 0,
    rngState: 1,
    progress: {},
    attempts: [],
    sessions: [],
    scheduledAtStart: [],
    tasks: [],
    errors: {},
    removed: [],
    requeue: [],
    masteredInSession: [],
    forceEasy: false,
    warmupTarget: 3,
    checkpoint: null,
    block: null,
    lateStartPending: false,
    end: null,
    ...overrides,
  };
}

/* ---------------------------------------------------------------- immutability */

/** Recursively freezes plain objects and arrays (Maps and Sets are left alone). */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    if (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype) {
      Object.freeze(value);
      for (const child of Object.values(value)) deepFreeze(child);
    }
  }
  return value;
}
