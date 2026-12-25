// @vitest-environment node
// Sentences (SPEC §6, level 8): made of words the child has mastered, one in a session.
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { sentenceCandidates } from '../../src/engine/candidates';
import { exercisesFor } from '../../src/engine/eligibility';
import { makePlanner } from '../../src/engine/planner';
import { availableSentences } from '../../src/engine/program';
import { createRng } from '../../src/engine/rng';
import { answerTask, canResume, nextTask, startSession } from '../../src/engine/session';
import { buildTask } from '../../src/engine/taskBuilder';
import type {
  AttemptLog,
  BuildRequest,
  E8Task,
  EngineContext,
  ItemId,
  ItemProgress,
  PlanningView,
  SentenceId,
  SessionKind,
  SessionState,
  Task,
  TaskAnswer,
  TaskGrade,
  WordId,
} from '../../src/engine/types';
import {
  PARAMS,
  TODAY,
  YESTERDAY,
  allAudio,
  attempt,
  audioWithout,
  item,
  masteredItem,
  passingItem,
  progressOf,
  viewOf,
} from './fixtures';

const index = indexContent(curriculum);
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

/** Everything the program has taught when `step` is complete, the words left out. */
const taughtUpTo = (step: string): ItemProgress[] => {
  const last = curriculum.steps.findIndex(({ id }) => id === `step:${step}`);
  return curriculum.steps
    .slice(0, last + 1)
    .flatMap(({ letter, syllables, small }) => [
      ...(letter === null ? [] : [letter]),
      ...syllables,
      ...small,
    ])
    .map((id) => masteredItem(id));
};
const mastered = (words: string) => words.split(' ').map((slug) => masteredItem(`word:${slug}`));

/** After level 3: MAMA, TATA and LAMA; LODY and MEDALE. */
const LEVEL_3 = [...taughtUpTo('w'), ...mastered('mama tata lama lody medale')];

const buildFrom = (
  sentence: string,
  view: PlanningView,
  seed = 1,
  overrides: Partial<BuildRequest> = {},
): Task | null =>
  buildTask(
    {
      item: `sent:${sentence}`,
      exercise: 'E8_READ_SENTENCE',
      source: 'sentence',
      index: 0,
      sessionId: 's1',
      scheduled: true,
      isNew: true,
      introduces: `sent:${sentence}`,
      step: null,
      optionCount: null,
      blockedCorrectIndex: null,
      exclude: new Set(),
      ...overrides,
    },
    view,
    createRng(seed),
  );

const read = (sentence: string, view: PlanningView, seed = 1): E8Task => {
  const task = buildFrom(sentence, view, seed);
  if (task?.exercise !== 'E8_READ_SENTENCE') throw new Error(`no task for ${sentence}`);
  return task;
};
const scenesOf = (task: E8Task): string[] =>
  task.options.map(({ scene }) => (scene ?? []).join('+').replaceAll('word:', ''));

/** Three sentences read before: from now on there are three pictures. */
const READ_BEFORE = ['tata_ma_lody', 'lama_ma_lody', 'sowa_ma_lody'].map((slug) =>
  item(`sent:${slug}`, { box: 1 }),
);

const viewWith = (records: readonly ItemProgress[], overrides: Partial<PlanningView> = {}) =>
  viewOf(progressOf(...records), { index, ...overrides });

describe('which sentences the child can read (level 8)', () => {
  const available = (records: readonly ItemProgress[]) =>
    availableSentences(index, progressOf(...records), TODAY, PARAMS);

  it('those whose words it has mastered, in the order of the table', () => {
    expect(available(LEVEL_3)).toEqual([
      'sent:mama_ma_lody',
      'sent:tata_ma_medale',
      'sent:lama_ma_lody',
    ]);
    expect(available(taughtUpTo('w'))).toEqual([]);
  });

  it('not while one of the words is still in learning, nor when it has slipped back', () => {
    const without = LEVEL_3.filter(({ id }) => id !== 'word:lody');
    expect(available([...without, passingItem('word:lody')])).toEqual(['sent:tata_ma_medale']);
    const slipped = masteredItem('word:lody', { box: 1 });
    expect(available([...without, slipped])).toEqual(['sent:tata_ma_medale']);
  });

  it('not before every form is taught: RYBĘ needs Ę, PSA and JEST two consonants together', () => {
    const words = mastered('kot ryba mama pies');
    const known = (step: string) => available([...taughtUpTo(step), ...words]);
    expect(known('f')).toEqual(['sent:mama_ma_kota']);
    expect(known('clusters')).toEqual([
      'sent:mama_ma_kota',
      'sent:to_jest_kot',
      'sent:mama_ma_psa',
    ]);
    expect(known('soft-i')).not.toContain('sent:kot_je_rybe');
    expect(known('e-ogonek')).toContain('sent:kot_je_rybe');
  });

  it('nor on the day on which the last of its letters came', () => {
    const records = [...taughtUpTo('e-ogonek'), ...mastered('kot ryba')].map((p) =>
      p.id === 'letter:ę' ? { ...p, introducedAt: TODAY } : p,
    );
    expect(available(records)).not.toContain('sent:kot_je_rybe');
  });
});

describe('E8: read a sentence and find its picture', () => {
  it('shows the sentence, and says nothing of it before the answer', () => {
    const task = read('mama_ma_lody', viewWith([...LEVEL_3, ...READ_BEFORE]));
    expect(task).toMatchObject({
      target: 'sent:mama_ma_lody',
      words: ['MAMA', 'MA', 'LODY.'],
      display: ['MAMA MA LODY.'],
      prompt: ['phr:przeczytaj_i_pokaz_obrazek'],
      hint: ['word:mama', 'syl:ma', 'word:lody'],
      reward: ['sent:mama_ma_lody'],
      graded: true,
    });
    expect(task.requiredAudio.map(({ key }) => key)).toEqual([
      ...task.prompt,
      ...task.hint,
      ...task.reward,
    ]);
    expect(task.options[task.correctIndex]).toMatchObject({
      item: 'sent:mama_ma_lody',
      scene: ['word:mama', 'word:lody'],
    });
  });

  it('is written in small letters when the child knows them, with a capital at the beginning', () => {
    const records = [...taughtUpTo('e-ogonek'), ...mastered('kot ryba pies pilka')];
    expect(read('kot_je_rybe', viewWith(records)).words).toEqual(['Kot', 'je', 'rybę.']);
    const capitals = viewWith(records, { letterCase: 'upper' });
    expect(read('kot_je_rybe', capitals).words).toEqual(['KOT', 'JE', 'RYBĘ.']);
    const before = records.filter(({ id }) => id !== 'small:y');
    expect(read('kot_je_rybe', viewWith(before)).words).toEqual(['KOT', 'JE', 'RYBĘ.']);
  });

  it('stands in capitals on the day on which one of its small letters came', () => {
    const records = [...taughtUpTo('e-ogonek'), ...mastered('kot ryba pies pilka')];
    const words = (id: ItemId) => {
      const today = records.map((p) => (p.id === id ? { ...p, introducedAt: TODAY } : p));
      return read('kot_je_rybe', viewWith(today)).words.join(' ');
    };
    expect(words('small:y')).toBe('KOT JE RYBĘ.');
    expect(words('small:e')).toBe('KOT JE RYBĘ.'); // the shape under the tail of ę
    expect(words('small:m')).toBe('Kot je rybę.');
  });

  it('has two pictures in the first three sentences, then three', () => {
    const count = (records: readonly ItemProgress[]) =>
      new Set(SEEDS.map((seed) => read('mama_ma_lody', viewWith(records), seed).options.length));
    expect(count(LEVEL_3)).toEqual(new Set([2]));
    expect(count([...LEVEL_3, ...READ_BEFORE.slice(0, 2)])).toEqual(new Set([2]));
    expect(count([...LEVEL_3, ...READ_BEFORE])).toEqual(new Set([3]));
  });

  it('shows somebody else, something else or both, so that only reading finds the right one', () => {
    const view = viewWith([...LEVEL_3, ...READ_BEFORE]);
    const kinds = new Map<string, number>();
    for (const seed of Array.from({ length: 600 }, (_, i) => i + 1)) {
      const task = read('mama_ma_lody', view, seed);
      const scenes = scenesOf(task);
      expect(new Set(scenes).size).toBe(3);
      expect(scenes[task.correctIndex]).toBe('mama+lody');
      // how many of its two pictures each option shares with the other two
      const shared = scenes.map((scene, i) =>
        scene
          .split('+')
          .reduce(
            (n, part) => n + scenes.filter((s, j) => j !== i && s.split('+').includes(part)).length,
            0,
          ),
      );
      const most = shared.indexOf(Math.max(...shared));
      const kind = most === task.correctIndex ? 'right' : 'wrong';
      kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    }
    // the picture that has something in common with both others is the right one as often as by chance
    expect((kinds.get('right') ?? 0) / 600).toBeCloseTo(1 / 3, 1);
  });

  it('names in every wrong picture the word that does not belong there', () => {
    const view = viewWith([...LEVEL_3, ...READ_BEFORE]);
    for (const seed of SEEDS) {
      const { options, correctIndex } = read('mama_ma_lody', view, seed);
      expect(new Set(options.map((option) => option.item)).size).toBe(options.length);
      for (const [i, { item: id, scene }] of options.entries()) {
        if (i === correctIndex) continue;
        expect(scene).toContain(id);
        expect(['word:mama', 'word:lody']).not.toContain(id);
      }
    }
  });

  it('takes others that begin alike when it can: KOZA next to KOT', () => {
    const view = viewWith([
      ...taughtUpTo('e-ogonek'),
      ...mastered('kot ryba koza sowa zyrafa robot rower'),
      ...READ_BEFORE,
    ]);
    const others = SEEDS.flatMap((seed) => {
      const { options } = read('kot_je_rybe', view, seed);
      return options.map(({ scene }) => scene?.[0]).filter((id) => id !== 'word:kot');
    });
    expect(new Set(others)).toEqual(new Set(['word:koza']));
  });

  it('never shows two pictures that could both be meant, nor one the child has not met', () => {
    // PANDA and MIŚ, SER and GĄBKA…: the same rules as in E7 (G14)
    const words = curriculum.words.filter(({ role }) => role === 'reading').map(({ id }) => id);
    const records = [
      ...taughtUpTo('dz-acute'),
      ...words.map((id) => masteredItem(id)),
      ...READ_BEFORE,
    ];
    const view = viewWith(records);
    const conflicts = new Set(
      curriculum.pictureConflicts.flatMap(([a, b]) => [`${a} ${b}`, `${b} ${a}`]),
    );
    for (const { id, scene } of curriculum.sentences) {
      for (const seed of [1, 2, 3, 4]) {
        const { options } = read(id.slice('sent:'.length), view, seed);
        expect(options).toHaveLength(3);
        for (const option of options) {
          expect(option.scene).toHaveLength(scene.length);
          expect(new Set(option.scene).size).toBe(scene.length);
        }
        const places = scene.map((_, place) =>
          [...new Set(options.map((option) => option.scene?.[place]))].filter(
            (word): word is WordId => word !== undefined,
          ),
        );
        for (const there of places) {
          for (const a of there) {
            for (const b of there) {
              expect(conflicts.has(`${a} ${b}`), `${id}: ${a} and ${b}`).toBe(false);
            }
          }
        }
      }
    }
    const met = new Set(records.map(({ id }) => id));
    const early = viewWith([...LEVEL_3, ...READ_BEFORE]);
    for (const seed of SEEDS) {
      for (const { scene = [] } of read('mama_ma_lody', early, seed).options) {
        expect(scene.every((id) => met.has(id) && early.progress[id] !== undefined)).toBe(true);
      }
    }
  });

  it('is not planned without another picture or without a sound', () => {
    const alone = [...taughtUpTo('w'), ...mastered('mama lody')];
    expect(buildFrom('mama_ma_lody', viewWith(alone))).toBeNull();
    // one other is enough for two pictures, not for three
    const one = [...alone, ...mastered('tata')];
    expect(buildFrom('mama_ma_lody', viewWith(one))).not.toBeNull();
    expect(buildFrom('mama_ma_lody', viewWith([...one, ...READ_BEFORE]))).toBeNull();
    for (const key of ['syl:ma', 'sent:mama_ma_lody', 'word:lody'] as const) {
      expect(buildFrom('mama_ma_lody', viewWith(LEVEL_3, { audio: audioWithout(key) }))).toBeNull();
    }
  });

  it('shows one picture for TO JEST KOT', () => {
    const view = viewWith([
      ...taughtUpTo('clusters'),
      ...mastered('kot lis koza koala krowa'),
      ...READ_BEFORE,
    ]);
    const task = read('to_jest_kot', view);
    expect(task.hint).toEqual(['syl:to', 'form:jest', 'word:kot']);
    expect(task.options.map(({ scene }) => scene?.length)).toEqual([1, 1, 1]);
    expect(task.options[task.correctIndex]?.scene).toEqual(['word:kot']);
  });
});

describe('the sentence of a session', () => {
  const context = (overrides: Partial<EngineContext> = {}): EngineContext => ({
    index,
    params: PARAMS,
    audio: allAudio,
    letterCase: 'lower',
    tracing: false,
    ...overrides,
  });
  const started = (
    records: readonly ItemProgress[],
    {
      kind = 'regular',
      seed = 1,
      attempts = [],
    }: { kind?: SessionKind; seed?: number; attempts?: readonly AttemptLog[] } = {},
  ): SessionState =>
    startSession(context(), {
      id: 's1',
      kind,
      today: TODAY,
      now: 0,
      seed,
      length: 'normal',
      progress: progressOf(...records),
      attempts,
      sessions: [],
    });
  const candidates = (state: SessionState): ItemId[] =>
    sentenceCandidates(makePlanner(context(), state, createRng(1))).map(({ item: id }) => id);

  const due = (slug: string, box: 0 | 1 | 2 | 3, days: string, readings = 5) =>
    item(`sent:${slug}`, {
      ...{ box, dueDate: days, introducedAt: '2027-01-02', gradedCount: readings },
      day: { date: YESTERDAY, startBox: box, graded: 1, rose: false, dropped: false },
    });
  const wrong = (slug: string, date = YESTERDAY) =>
    attempt({ target: `sent:${slug}`, exercise: 'E8_READ_SENTENCE', correct: false, date });

  it('is one that went wrong, then a new one, then the one that has waited the longest', () => {
    const records = [
      ...LEVEL_3,
      ...taughtUpTo('s'),
      ...mastered('sowa samoloty kiwi koala'),
      due('tata_ma_medale', 2, YESTERDAY),
      due('lama_ma_lody', 1, '2027-01-05'),
      due('sowa_ma_lody', 1, TODAY),
      due('mama_ma_kiwi', 3, '2027-01-20'),
    ];
    // a wrong tap long before the last reading does not count any more
    const attempts = [wrong('sowa_ma_lody'), wrong('lama_ma_lody', '2027-01-04')];
    expect(candidates(started(records, { attempts }))).toEqual([
      'sent:sowa_ma_lody',
      'sent:mama_ma_lody',
      'sent:koala_ma_medale',
      'sent:tata_ma_samoloty',
      'sent:lama_ma_lody',
      'sent:tata_ma_medale',
    ]);
  });

  it('is one that was read with help the first time, but only once: then a new one comes', () => {
    const next = (readings: number) =>
      candidates(started([...LEVEL_3, due('tata_ma_medale', 0, TODAY, readings)]))[0];
    expect(next(1)).toBe('sent:tata_ma_medale');
    expect(next(2)).toBe('sent:mama_ma_lody');
  });

  it('is never a new one in an extra session', () => {
    const records = [...LEVEL_3, due('tata_ma_medale', 2, YESTERDAY)];
    expect(candidates(started(records, { kind: 'extra' }))).toEqual(['sent:tata_ma_medale']);
  });

  it.each([
    ['a weak day', { weakDay: true, box0Items: 0 }],
    ['the brake', { weakDay: false, box0Items: PARAMS.brake.maxBox0Items + 1 }],
  ])('is no new one after %s (G6)', (_, found) => {
    const state = started([...LEVEL_3, due('tata_ma_medale', 2, YESTERDAY)]);
    const checkpoint: SessionState['checkpoint'] = {
      ...{ atTaskIndex: 5, answers: 5, correct: 2 },
      ...found,
      gate: { level: null, passed: true, bootstrap: true, items: [] },
      decision: { kind: 'none', reason: 'weakDay' },
    };
    expect(candidates({ ...state, checkpoint })).toEqual(['sent:tata_ma_medale']);
  });

  /** Plays a whole session; `grade` decides every answer. */
  const play = (state: SessionState, grade: (task: Task) => TaskGrade): Task[] => {
    const tasks: Task[] = [];
    let current = state;
    for (;;) {
      const next = nextTask(context(), current, { activeMs: 0 });
      if (next.kind === 'end') return tasks;
      const { task } = next;
      tasks.push(task);
      const answer: TaskAnswer = task.graded ? grade(task) : 'ungraded';
      const log = (attemptNo: 1 | 2, correct: boolean) =>
        attempt({
          ...{ taskIndex: task.index, exercise: task.exercise, target: task.target },
          ...{ correct, attemptNo, hintUsed: answer === 'hinted', scheduled: task.scheduled },
        });
      const attempts = {
        ungraded: [],
        correct: [log(1, true)],
        hinted: [log(1, true)],
        secondTry: [log(1, false), log(2, true)],
        wrong: [log(1, false), log(2, false)],
      }[answer];
      const result = { taskId: task.id, answer, attempts, at: 0 };
      current = answerTask(context(), next.state, result).state;
    }
  };
  const sentencesIn = (tasks: readonly Task[]) =>
    tasks.filter(({ exercise }) => exercise === 'E8_READ_SENTENCE');

  it('comes once, in the middle of it, and never as a review, a warm-up or an easy task', () => {
    const records = [
      ...LEVEL_3,
      ...['mama_ma_lody', 'tata_ma_medale', 'lama_ma_lody'].map((slug) => due(slug, 1, YESTERDAY)),
    ];
    for (const seed of SEEDS.slice(0, 20)) {
      const tasks = play(started(records, { seed }), () => 'correct');
      const [sentence, ...more] = sentencesIn(tasks);
      expect(more).toEqual([]);
      expect(sentence?.source).toBe('sentence');
      expect(sentence?.index).toBeGreaterThanOrEqual(PARAMS.session.warmupTasks);
      expect(sentence?.index).toBeLessThan(tasks.length - 1);
    }
  });

  // a letter would come back two tasks later; the child knows the sentence by heart then
  it.each(['hinted', 'secondTry', 'wrong'] as const)(
    'does not come back in the same session after "%s"',
    (grade) => {
      const tasks = play(started(LEVEL_3), ({ exercise }) =>
        exercise === 'E8_READ_SENTENCE' ? grade : 'correct',
      );
      expect(sentencesIn(tasks)).toHaveLength(1);
    },
  );

  it('is only for reading: no other exercise, nothing easy', () => {
    const view = viewWith(LEVEL_3);
    const id: SentenceId = 'sent:mama_ma_lody';
    expect(exercisesFor(id, view, 'sentence')).toEqual(['E8_READ_SENTENCE']);
    expect(exercisesFor(id, view, 'requeue')).toEqual(['E8_READ_SENTENCE']);
    expect(exercisesFor(id, view, 'ending')).toEqual([]);
  });

  it('is found again after an interruption, unless its sentence or a picture has gone', () => {
    const state = started(LEVEL_3);
    const sentence = read('mama_ma_lody', viewWith(LEVEL_3));
    const interrupted = { ...state, tasks: [{ task: sentence, result: null }] };
    expect(canResume(context(), interrupted, TODAY)).toBe(true);
    const gone = {
      ...sentence,
      options: sentence.options.map((option) => ({
        ...option,
        scene: ['word:unknown', 'word:lody'] as const,
      })),
    };
    expect(canResume(context(), { ...state, tasks: [{ task: gone, result: null }] }, TODAY)).toBe(
      false,
    );
    const renamed = { ...sentence, target: 'sent:unknown' as const };
    expect(
      canResume(context(), { ...state, tasks: [{ task: renamed, result: null }] }, TODAY),
    ).toBe(false);
  });
});
