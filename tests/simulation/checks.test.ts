// @vitest-environment node
// Each check must catch what it is for: otherwise "0 violations" in the simulation proves nothing.
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent, levelIndex } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS as params } from '../../src/engine/params';
import type {
  AttemptLog,
  Box,
  E0Task,
  E1Task,
  E2Task,
  E7Task,
  E8Task,
  EngineEvent,
  EngineParams,
  ItemId,
  ItemProgress,
  LetterId,
  LocalDate,
  ProgressMap,
  StepId,
  Task,
  TaskOption,
  WordId,
} from '../../src/engine/types';
import {
  brakeViolations,
  createLeitnerWatch,
  displayViolations,
  firstWordViolations,
  gateViolations,
  paceViolations,
  taskShapeViolations,
  weakDayViolations,
} from './checks';

const index = indexContent(curriculum);
const TODAY: LocalDate = '2027-01-20';

function record(id: ItemId, extra: Partial<ItemProgress> = {}): ItemProgress {
  return {
    id,
    kind: id.startsWith('syl:') ? 'syllable' : 'letter',
    box: 1,
    dueDate: TODAY,
    introducedAt: '2027-01-04',
    introducedBy: 'engine',
    correctDays: [],
    recent: [],
    gradedCount: 1,
    day: null,
    masteredAt: null,
    ...extra,
  };
}

function progressOf(...ids: ItemId[]): ProgressMap {
  return Object.fromEntries(ids.map((id) => [id, record(id)]));
}

/** An E2 "find the letter" task; options are [item, text] pairs, the first one is right. */
function e2(
  taskIndex: number,
  target: LetterId,
  options: [ItemId, string][],
  extra: Partial<E2Task> = {},
): E2Task {
  return {
    id: `s#${String(taskIndex)}`,
    index: taskIndex,
    exercise: 'E2_FIND_LETTER',
    target,
    graded: true,
    isNew: false,
    introduces: null,
    step: null,
    scheduled: true,
    source: 'review',
    prompt: [],
    requiredAudio: [],
    display: options.map(([, text]) => text),
    options: options.map(([item, text]) => ({ item, text, image: null, audio: null })),
    correctIndex: 0,
    ...extra,
  };
}

function e1(letter: LetterId, glyph: string): E1Task {
  return {
    id: 's#0',
    index: 0,
    exercise: 'E1_INTRO_LETTER',
    target: letter,
    graded: false,
    isNew: true,
    introduces: letter,
    step: null,
    scheduled: true,
    source: 'new',
    prompt: [],
    requiredAudio: [],
    display: [glyph],
    letter,
    glyph,
    cueWord: null,
    image: null,
    touches: 3,
  };
}

/** An E7 "read and match" task; the first option is right. */
function e7(options: WordId[]): E7Task {
  const target = options[0] ?? 'word:ryba';
  const text = index.words.get(target)?.text ?? '';
  return {
    id: 's#0',
    index: 0,
    exercise: 'E7_READ_MATCH',
    target,
    graded: true,
    isNew: false,
    introduces: null,
    step: null,
    scheduled: true,
    source: 'review',
    prompt: [],
    requiredAudio: [],
    display: [text],
    text,
    options: options.map((item) => ({ item, text: null, image: null, audio: null })),
    correctIndex: 0,
    hint: [],
    reward: [target],
  };
}

function shape(task: Task, previous: Task[] = [], progress: ProgressMap = {}) {
  return taskShapeViolations(task, { index, params, today: TODAY, progress, previous });
}

function firstAttempt(target: ItemId, date: LocalDate, correct: boolean): AttemptLog {
  return {
    at: Date.parse(`${date}T09:00:00Z`),
    date,
    sessionId: `${date}#1`,
    taskIndex: 0,
    exercise: 'E2_FIND_LETTER',
    target,
    expected: null,
    chosen: target,
    options: [target],
    correct,
    attemptNo: 1,
    hintUsed: false,
    responseMs: 3000,
    scheduled: true,
  };
}

describe('displayViolations (13.4, G1, G2, G3)', () => {
  it('accepts texts made of introduced letters', () => {
    const task = e2(1, 'letter:m', [
      ['letter:m', 'M'],
      ['letter:a', 'A'],
    ]);
    expect(displayViolations(task, index, progressOf('letter:a', 'letter:m'))).toEqual([]);
  });

  it('flags a letter the child has not met', () => {
    const task = e2(1, 'letter:a', [
      ['letter:a', 'A'],
      ['letter:m', 'M'],
    ]);
    expect(displayViolations(task, index, progressOf('letter:a'))).toEqual([
      '13.4 E2_FIND_LETTER: "M": grapheme M is not known yet',
    ]);
  });

  it('lets an E1 task show the letter it introduces', () => {
    expect(displayViolations(e1('letter:m', 'M'), index, progressOf('letter:a'))).toEqual([]);
  });

  it('flags digraphs and the soft I even when every letter of levels 1-5 is known', () => {
    const early = index.content.letters.filter(
      (letter) => levelIndex(letter.level) < levelIndex('6'),
    );
    const all = progressOf(...early.map((letter) => letter.id));
    const task = e2(1, 'letter:a', [['letter:a', 'A']], { display: ['A', 'SZAFA', 'PIES'] });
    const found = displayViolations(task, index, all);
    expect(found).toContain('13.4 E2_FIND_LETTER: "SZAFA": grapheme SZ is not known yet');
    expect(found).toContain(
      '13.4 E2_FIND_LETTER: "PIES": G2: consonant + I + vowel (I only softens)',
    );
  });

  it('flags a cue word on screen (G3) and a shown text missing from display', () => {
    const cue = index.content.words.find((word) => word.role === 'cue');
    if (!cue) throw new Error('the curriculum has no cue word');
    const task = e2(1, 'letter:a', [['letter:a', 'A']], { display: [cue.text] });
    expect(displayViolations(task, index, progressOf('letter:a'))).toEqual(
      expect.arrayContaining([
        '13.4 E2_FIND_LETTER: "A" is shown but missing from display',
        `G3 E2_FIND_LETTER: "${cue.text}" is no letter, syllable, word or sentence`,
      ]),
    );
  });
});

describe('taskShapeViolations (G15, options)', () => {
  const ma: [ItemId, string][] = [
    ['letter:m', 'M'],
    ['letter:a', 'A'],
  ];
  const am: [ItemId, string][] = [
    ['letter:a', 'A'],
    ['letter:m', 'M'],
  ];

  it('accepts a review after other tasks', () => {
    const earlier = [e2(0, 'letter:a', ma, { correctIndex: 1 })];
    expect(shape(e2(1, 'letter:m', ma), earlier)).toEqual([]);
  });

  it('flags duplicate options and the same target twice in a row', () => {
    const task = e2(1, 'letter:m', [
      ['letter:m', 'M'],
      ['letter:m', 'M'],
    ]);
    const found = shape(task, [e2(0, 'letter:m', am, { correctIndex: 1 })]);
    expect(found).toContain('duplicate options letter:m,letter:m');
    expect(found).toContain('letter:m twice in a row');
  });

  it('flags a 4th appearance and a too small gap', () => {
    const other = (i: number) => e2(i, 'letter:a', am);
    const earlier = [e2(0, 'letter:m', ma), other(1), other(2), e2(3, 'letter:m', ma)];
    earlier.push(other(4), e2(5, 'letter:m', ma), other(6));
    const found = shape(e2(7, 'letter:m', am, { correctIndex: 1 }), earlier);
    expect(found).toContain('G15 letter:m: appearance 4 (max 3)');
    expect(found).toContain('G15 letter:m: only 1 tasks between');
  });

  it('flags the right answer at one position 3 times in a row and a warm-up that is not easy', () => {
    const task = e2(
      2,
      'letter:m',
      [
        ['letter:m', 'M'],
        ['letter:a', 'A'],
        ['letter:u', 'U'],
      ],
      { source: 'warmup' },
    );
    const ua: [ItemId, string][] = [
      ['letter:u', 'U'],
      ['letter:a', 'A'],
    ];
    // twice in a row at one position is allowed (decision 33)
    const twice = shape(task, [e2(0, 'letter:a', ua, { correctIndex: 1 }), e2(1, 'letter:u', ua)]);
    expect(twice.filter((v) => v.startsWith('correct answer'))).toEqual([]);
    const third = shape(task, [e2(0, 'letter:a', am), e2(1, 'letter:u', ua)]);
    expect(third).toContain('correct answer at position 0 3 times in a row');
    expect(third).toContain('warmup task is not easy: letter:m,letter:a,letter:u');
  });

  it('allows the ending task one appearance over the cap and 1 task between (decision 37)', () => {
    const other = (i: number) => e2(i, 'letter:a', am);
    const earlier = [e2(0, 'letter:m', ma), other(1), other(2), e2(3, 'letter:m', ma)];
    earlier.push(other(4), other(5), e2(6, 'letter:m', ma), other(7));
    const ending = e2(8, 'letter:m', am, { correctIndex: 1, source: 'ending' });
    expect(shape(ending, earlier)).toEqual([]);
    expect(shape({ ...ending, source: 'review' }, earlier)).toEqual([
      'G15 letter:m: appearance 4 (max 3)',
      'G15 letter:m: only 1 tasks between',
    ]);
  });

  it('flags two pictures of a conflict in one E7 task (G14)', () => {
    const word = (id: WordId): TaskOption => ({ item: id, text: null, image: null, audio: null });
    const task: E7Task = {
      id: 's#0',
      index: 0,
      exercise: 'E7_READ_MATCH',
      target: 'word:ryba',
      graded: true,
      isNew: false,
      introduces: null,
      step: null,
      scheduled: true,
      source: 'review',
      prompt: [],
      requiredAudio: [],
      display: ['RYBA'],
      text: 'RYBA',
      options: [word('word:ryba'), word('word:rekiny'), word('word:robaki')],
      correctIndex: 0,
      hint: [],
      reward: ['word:ryba'],
    };
    expect(shape(task)).toEqual(['G14 E7 picture conflict: word:ryba,word:rekiny']);
  });

  it('flags what is wrong with the pictures of a sentence (E8)', () => {
    const tile = (item: ItemId, ...scene: WordId[]): TaskOption => ({
      ...{ item, text: null, image: null, audio: null },
      scene,
    });
    const right = tile('sent:kot_je_rybe', 'word:kot', 'word:ryba');
    const e8 = (options: TaskOption[], change: Partial<E8Task> = {}): E8Task => ({
      ...e7([]),
      exercise: 'E8_READ_SENTENCE',
      target: 'sent:kot_je_rybe',
      display: ['KOT JE RYBĘ.'],
      words: ['KOT', 'JE', 'RYBĘ.'],
      options,
      correctIndex: 0,
      reward: ['sent:kot_je_rybe'],
      ...change,
    });
    const learned = { box: 3, correctDays: ['2027-01-01', '2027-01-02'] } as const;
    const progress: ProgressMap = {
      'word:kot': record('word:kot', learned),
      'word:ryba': record('word:ryba', learned),
      'word:koza': record('word:koza'),
      'word:lody': record('word:lody'),
      'word:rekiny': record('word:rekiny'),
    };
    const goat = tile('word:koza', 'word:koza', 'word:ryba');
    const ices = tile('word:lody', 'word:kot', 'word:lody');
    expect(shape(e8([right, goat, ices]), [], progress)).toEqual([]);
    expect(shape(e8([right, goat, ices], { correctIndex: 1 }), [], progress)).toEqual([
      'E8 wrong scene word:kot+word:ryba,word:koza+word:ryba,word:kot+word:lody',
    ]);
    // the fish and the sharks could both be meant
    expect(
      shape(e8([right, tile('word:rekiny', 'word:kot', 'word:rekiny')]), [], progress),
    ).toEqual(['G14 E8 picture conflict: word:ryba,word:rekiny']);
    expect(shape(e8([right, tile('word:kura', 'word:kura', 'word:ryba')]), [], progress)).toEqual([
      'E8 pictures never met: word:kura',
    ]);
    expect(shape(e8([right, tile('word:koza', 'word:koza')]), [], progress)).toEqual([
      'E8 pictures of sent:kot_je_rybe: word:koza',
    ]);
    const slipped = { ...progress, 'word:ryba': record('word:ryba', { ...learned, box: 1 }) };
    expect(shape(e8([right, goat]), [], slipped)).toEqual([
      'E8 sent:kot_je_rybe: word:ryba is not mastered',
    ]);
    // one sentence in a session, not even the same one again after a mistake
    const before = (target: E8Task['target']) => [
      { ...e8([right, goat]), target, index: 0 },
      ...[1, 2, 3].map((i) => e2(i, i % 2 === 0 ? 'letter:a' : 'letter:u', am)),
    ];
    const again = e8([goat, right], { index: 4, correctIndex: 1 });
    expect(shape(again, before('sent:kot_je_rybe'), progress)).toEqual(['two sentences']);
    expect(shape(again, before('sent:mama_ma_lody'), progress)).toEqual(['two sentences']);
    // in small letters no shape of today
    const small = e8([right, goat], { words: ['Kot', 'je', 'rybę.'] });
    const shapes = (day: string): ProgressMap => ({
      ...progress,
      'small:e': record('small:e', { introducedAt: day }),
    });
    expect(shape(small, [], shapes('2027-01-01'))).toEqual([]);
    expect(shape(small, [], shapes(TODAY))).toEqual(["E8 today's e: Kotjerybę."]);
  });

  it('flags E7 pictures and stems that repeat (G13)', () => {
    // LAMA and LAMY share the picture and the stem; BUT and BUTY only the stem
    expect(shape(e7(['word:lama', 'word:lamy', 'word:ryba']))).toEqual([
      'G13 E7 pictures repeat: word:lama,word:lamy,word:ryba',
      'G13 E7 stems repeat: word:lama,word:lamy,word:ryba',
    ]);
    expect(shape(e7(['word:but', 'word:buty', 'word:ryba']))).toEqual([
      'G13 E7 stems repeat: word:but,word:buty,word:ryba',
    ]);
  });

  it('flags two options new in this session (§4), except in E0, and an easy task with one', () => {
    const met = [e1('letter:m', 'M'), { ...e1('letter:a', 'A'), index: 1 }];
    const task = e2(6, 'letter:m', ma);
    expect(shape(task, met)).toEqual(['two new options letter:m,letter:a']);
    // introduced in an earlier session of the day: no longer new
    const fresh = (id: ItemId) => record(id, { introducedAt: TODAY });
    const progress: ProgressMap = { 'letter:m': fresh('letter:m'), 'letter:a': fresh('letter:a') };
    expect(shape(task, [], progress)).toEqual([]);
    // E0 options are sounds, both new on the first day
    const e0: E0Task = {
      ...task,
      exercise: 'E0_FIRST_SOUND_PIC',
      target: 'phon:k',
      introduces: 'phon:k',
      display: [],
      options: [
        { item: 'phon:k', text: null, image: null, audio: 'ph:k' },
        { item: 'phon:l', text: null, image: null, audio: 'ph:l' },
      ],
      cueWord: 'word:kot',
      image: '1F408',
    };
    const other: E0Task = { ...e0, index: 0, target: 'phon:l', introduces: 'phon:l' };
    expect(shape(e0, [other])).toEqual([]);
    const warmup = e2(6, 'letter:m', ma, { source: 'warmup' });
    expect(shape(warmup, [e1('letter:a', 'A')])).toEqual([
      'warmup task is not easy: letter:m,letter:a',
    ]);
    expect(shape(warmup, [], progress)).toEqual([]);
  });
});

describe('paceViolations (one step a day, however many sessions)', () => {
  const session = (newStep: StepId | null, continuedStep: StepId | null = null) => ({
    newStep,
    continuedStep,
  });

  it('passes one step a day, and the first three letters on one day', () => {
    expect(paceViolations(['step:m'], 3, [], params)).toEqual([]);
    expect(paceViolations(['step:m'], 3, [session(null)], params)).toEqual([]);
    expect(paceViolations([], 9, [session('step:m')], params)).toEqual([]);
    expect(paceViolations(['step:i'], 2, [session('step:a'), session('step:u')], params)).toEqual(
      [],
    );
  });

  it('flags two steps in one session, and a step after another or its rest on the same day', () => {
    expect(paceViolations(['step:a', 'step:u'], 0, [], params)).toEqual([
      'pace: started step:a, step:u in one session',
    ]);
    expect(paceViolations(['step:m'], 3, [session('step:i')], params)).toEqual([
      'pace: started step:m on a day that had step:i',
    ]);
    expect(paceViolations(['step:l'], 7, [session(null, 'step:m')], params)).toEqual([
      'pace: started step:l on a day that had step:m',
    ]);
  });
});

describe('gateViolations (D5/G6 from the attempt log)', () => {
  const vowels = progressOf('letter:a', 'letter:u', 'letter:i');
  const fiveRight = (id: ItemId, days: LocalDate[]): AttemptLog[] =>
    [0, 1, 2, 3, 4].map((n) => firstAttempt(id, days[n % days.length] ?? TODAY, true));

  it('passes when every item of the level has >= 4 of its last 5 right on 2 days', () => {
    const history = ['letter:a', 'letter:u', 'letter:i'].flatMap((id) =>
      fiveRight(id as ItemId, ['2027-01-18', '2027-01-19']),
    );
    expect(gateViolations(index, params, vowels, history)).toEqual([]);
  });

  it('flags an item right on one day only, or with too few first attempts', () => {
    const history = [
      ...fiveRight('letter:a', ['2027-01-18', '2027-01-19']),
      ...fiveRight('letter:u', ['2027-01-19']),
      ...fiveRight('letter:i', ['2027-01-18', '2027-01-19']).slice(0, 4),
    ];
    const found = gateViolations(index, params, vowels, history);
    expect(found).toHaveLength(2);
    expect(found[0]).toMatch(/letter:u has 5\/5 right on 1 day/);
    expect(found[1]).toMatch(/letter:i has 4\/4 right on 2 day/);
  });

  it('lets a parent-known letter in until it has minFirstAttempts graded answers (Z4)', () => {
    const history = ['letter:a', 'letter:u'].flatMap((id) =>
      fiveRight(id as ItemId, ['2027-01-18', '2027-01-19']),
    );
    const known = (gradedCount: number): ProgressMap => ({
      ...vowels,
      'letter:i': record('letter:i', { introducedBy: 'parent', gradedCount }),
    });
    expect(gateViolations(index, params, known(4), history)).toEqual([]);
    expect(gateViolations(index, params, known(5), history)).toHaveLength(1);
  });

  it('lets the first 3 letters in (bootstrap) and never gates a continuation', () => {
    expect(gateViolations(index, params, progressOf('letter:a', 'letter:u'), [])).toEqual([]);
    const gateFree: EngineParams = { ...params, unlock: { ...params.unlock, bootstrapLetters: 9 } };
    expect(gateViolations(index, gateFree, vowels, [])).toHaveLength(3);
    const vowelsAndMa = progressOf(
      ...index.content.letters.filter((letter) => letter.vowel).map((letter) => letter.id),
      'letter:m',
      'syl:ma',
    );
    expect(gateViolations(index, params, vowelsAndMa, [])).toEqual([]);
  });
});

describe('weakDayViolations and brakeViolations', () => {
  it('flags new material after >= 5 answers with < 60% right; E0 and ungraded do not count', () => {
    const answers = [
      { exercise: 'E2_FIND_LETTER' as const, answer: 'correct' as const },
      { exercise: 'E2_FIND_LETTER' as const, answer: 'wrong' as const },
      { exercise: 'E3_FIRST_LETTER' as const, answer: 'secondTry' as const },
      { exercise: 'E2_FIND_LETTER' as const, answer: 'correct' as const },
      { exercise: 'E0_FIRST_SOUND_PIC' as const, answer: 'wrong' as const },
      { exercise: 'E1_INTRO_LETTER' as const, answer: 'ungraded' as const },
    ];
    expect(weakDayViolations(answers, params)).toEqual([]);
    const fifth = { exercise: 'E2_FIND_LETTER' as const, answer: 'hinted' as const };
    expect(weakDayViolations([...answers, fifth], params)).toEqual([
      'weak day: new material after 2/5 right',
    ]);
  });

  it('flags new material with more than 2 answered items in box 0', () => {
    const zero = (id: ItemId, gradedCount: number) => record(id, { box: 0, gradedCount });
    const three: ProgressMap = {
      'letter:a': zero('letter:a', 1),
      'letter:u': zero('letter:u', 2),
      'letter:i': zero('letter:i', 1),
    };
    expect(brakeViolations(three, params)).toEqual([
      'brake: new material with 3 answered items in box 0',
    ]);
    expect(brakeViolations({ ...three, 'letter:i': zero('letter:i', 0) }, params)).toEqual([]);
  });

  it('flags a first word after a checkpoint that found a weak day or the brake (decision 27)', () => {
    const right = { exercise: 'E2_FIND_LETTER' as const, answer: 'correct' as const };
    const wrong = { exercise: 'E2_FIND_LETTER' as const, answer: 'wrong' as const };
    const zero = (id: ItemId) => record(id, { box: 0, gradedCount: 1 });
    const braking: ProgressMap = {
      'letter:a': zero('letter:a'),
      'letter:u': zero('letter:u'),
      'letter:i': zero('letter:i'),
    };
    const good = [right, right, right, wrong, wrong];
    const weak = [right, right, wrong, wrong, wrong];
    expect(firstWordViolations('word:mama', good, {}, params)).toEqual([]);
    expect(firstWordViolations('word:mama', weak, {}, params)).toEqual([
      'new to read: word:mama: weak day: new material after 2/5 right',
    ]);
    expect(firstWordViolations('word:mama', good, braking, params)).toEqual([
      'new to read: word:mama: brake: new material with 3 answered items in box 0',
    ]);
  });
});

describe('createLeitnerWatch (G5)', () => {
  const task = e2(0, 'letter:m', [
    ['letter:m', 'M'],
    ['letter:a', 'A'],
  ]);
  const changed = (from: Box, to: Box) => [
    { type: 'boxChanged' as const, item: task.target, from, to },
  ];
  /** A watch for a session that starts with letter:m due today. */
  const watchFrom = (progress: ProgressMap = { 'letter:m': record('letter:m') }) => {
    const watch = createLeitnerWatch(params);
    watch.startSession(progress, TODAY);
    return watch;
  };

  it('accepts one rise on the first answer of the day and a drop of at most 2 later', () => {
    const watch = watchFrom();
    expect(watch.check(task, 'correct', changed(3, 4), TODAY)).toEqual([]);
    expect(watch.check({ ...task, index: 3 }, 'wrong', changed(4, 1), TODAY)).toEqual([]);
    expect(watch.check({ ...task, index: 6 }, 'correct', [], TODAY)).toEqual([]);
  });

  it('flags a rise on a later answer and a drop of more than 2 from the start of the day', () => {
    const watch = watchFrom();
    expect(watch.check(task, 'secondTry', [], TODAY)).toEqual([]);
    expect(watch.check({ ...task, index: 3 }, 'correct', changed(4, 5), TODAY)).toEqual([
      `G5 letter:m@${TODAY} rose on a later answer of the day`,
    ]);
    expect(watch.check({ ...task, index: 6 }, 'wrong', changed(5, 1), TODAY)).toEqual([
      `G5 letter:m@${TODAY} dropped from 4 to 1`,
    ]);
  });

  it('flags any change of the box in a later session of the day than the one that graded it', () => {
    const watch = watchFrom();
    const shown = { ...task, graded: false };
    expect(watch.check(shown, 'ungraded', [], TODAY)).toEqual([]);
    const later = { 'letter:m': record('letter:m', { dueDate: '2027-01-21' }) };
    const practice = { ...task, scheduled: false };
    // only shown before: the second session is the first one to grade it
    watch.startSession({ 'letter:m': record('letter:m') }, TODAY);
    expect(watch.check(task, 'correct', changed(3, 4), TODAY)).toEqual([]);
    expect(watch.check(task, 'wrong', changed(4, 1), TODAY)).toEqual([]);
    watch.startSession(later, TODAY);
    expect(watch.check(practice, 'correct', [], TODAY)).toEqual([]);
    expect(watch.check(practice, 'wrong', changed(1, 1), TODAY)).toEqual([
      `G5 letter:m@${TODAY} changed box in a later session of the day`,
    ]);
    // the next day it may change again
    watch.startSession(later, '2027-01-21');
    expect(watch.check(task, 'correct', changed(1, 2), '2027-01-21')).toEqual([]);
  });

  it('flags a rise on an answer that is not "correct", a second rise and another item\'s box', () => {
    const watch = watchFrom();
    expect(watch.check(task, 'hinted', changed(1, 2), TODAY)).toEqual([
      `G5 letter:m@${TODAY} rose on a "hinted" answer`,
    ]);
    expect(watch.check({ ...task, index: 3 }, 'correct', changed(2, 3), TODAY)).toEqual([
      `G5 letter:m@${TODAY} rose on a later answer of the day`,
      `G5 letter:m@${TODAY} rose twice`,
    ]);
    const other: EngineEvent[] = [{ type: 'boxChanged', item: 'letter:a', from: 1, to: 0 }];
    expect(watch.check({ ...task, index: 6 }, 'wrong', other, TODAY)).toEqual([
      'G5 letter:a changed box on a task for letter:m',
    ]);
  });

  it('flags a rise on an unscheduled task and a rise by more than 1', () => {
    const notDue = { 'letter:m': record('letter:m', { dueDate: '2027-01-21' }) };
    const watch = watchFrom(notDue);
    expect(watch.check({ ...task, scheduled: false }, 'correct', changed(1, 3), TODAY)).toEqual([
      `G5 letter:m@${TODAY} rose on an unscheduled task`,
      `G5 letter:m@${TODAY} rose by 2`,
      `G5 letter:m@${TODAY} rose, but it was not due at the session start`,
    ]);
  });

  it('works out from the session start which items are scheduled, not from task.scheduled', () => {
    // not due at the start: a rise is wrong even when the engine marks the task scheduled
    const notDue = { 'letter:m': record('letter:m', { dueDate: '2027-01-21' }) };
    expect(watchFrom(notDue).check(task, 'correct', changed(1, 2), TODAY)).toEqual([
      `G5 letter:m@${TODAY}: task.scheduled is true, but it was not due at the session start`,
      `G5 letter:m@${TODAY} rose, but it was not due at the session start`,
    ]);
    // due at the start, but the engine marks the task unscheduled
    expect(watchFrom().check({ ...task, scheduled: false }, 'correct', [], TODAY)).toEqual([
      `G5 letter:m@${TODAY}: task.scheduled is false, but it was due at the session start`,
    ]);
    // first met in this session, or only shown in an earlier one of the day: scheduled
    expect(watchFrom({}).check(task, 'correct', changed(0, 1), TODAY)).toEqual([]);
    const shown = { 'letter:m': record('letter:m', { introducedAt: TODAY }) };
    expect(watchFrom(shown).check(task, 'correct', changed(0, 1), TODAY)).toEqual([]);
    // answered there too: its next answer that counts is tomorrow's
    const answered = {
      'letter:m': record('letter:m', { introducedAt: TODAY, dueDate: '2027-01-21' }),
    };
    expect(watchFrom(answered).check(task, 'correct', [], TODAY)).toEqual([
      `G5 letter:m@${TODAY}: task.scheduled is true, but it was not due at the session start`,
    ]);
  });

  it('flags an answer on a day with no session start', () => {
    expect(createLeitnerWatch(params).check(task, 'correct', [], TODAY)).toEqual([
      `G5 letter:m@${TODAY}: no session started on ${TODAY}`,
    ]);
  });
});
