// @vitest-environment node
// The parent's words (G30): when a child meets them and how they are written. Real program, because
// names need its letters; the rules of the words themselves are in tests/content/personalWords.test.ts.
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import {
  isPersonalWord,
  withPersonalWords,
  type PersonalWord,
} from '../../src/content/personalWords';
import type { ContentIndex, StepId, WordId } from '../../src/content/types';
import {
  firstWordCandidates,
  wordToHearCandidates,
  wordsBeforeReviews,
} from '../../src/engine/candidates';
import { addDays } from '../../src/engine/dates';
import { exercisesFor } from '../../src/engine/eligibility';
import { stageOfWord } from '../../src/engine/ownWords';
import { makePlanner, tryCandidates } from '../../src/engine/planner';
import { availableWords, wordsToMeet } from '../../src/engine/program';
import { createRng } from '../../src/engine/rng';
import { sessionRecordOf } from '../../src/engine/sessionAnswer';
import { buildTask } from '../../src/engine/taskBuilder';
import type {
  BuildRequest,
  ExerciseId,
  ItemId,
  ItemProgress,
  PlanningView,
  ProgressMap,
  SessionLength,
  SessionRecord,
  Task,
  TaskResult,
} from '../../src/engine/types';
import {
  PARAMS,
  TODAY,
  YESTERDAY,
  allAudio,
  audioWithout,
  e2Task,
  item,
  masteredItem,
  passingItem,
  progressOf,
  sessionRecord,
  sessionState,
  viewOf,
} from './fixtures';
import { DRAWING, own, photoOf } from '../personalWords.helper';

const indexWith = (...words: readonly PersonalWord[]): ContentIndex =>
  indexContent(withPersonalWords(curriculum, words));

/** Everything the program teaches up to a step, that step included. */
function taughtUntil(last: StepId, record = masteredItem): ItemProgress[] {
  const end = curriculum.steps.findIndex(({ id }) => id === last);
  return curriculum.steps
    .slice(0, end + 1)
    .flatMap(({ letter, syllables, small }): ItemId[] => [
      ...(letter === null ? [] : [letter]),
      ...syllables,
      ...small,
    ])
    .map((id) => record(id));
}
const ALL: StepId = 'step:dz-acute';

const request = (target: ItemId, exercise: ExerciseId): BuildRequest => ({
  item: target,
  exercise,
  source: 'review',
  index: 4,
  sessionId: 's1',
  scheduled: true,
  isNew: false,
  introduces: null,
  step: null,
  optionCount: null,
  blockedCorrectIndex: null,
  exclude: new Set(),
});
function build(target: ItemId, exercise: ExerciseId, view: PlanningView, seed = 1): Task {
  const task = buildTask(request(target, exercise), view, createRng(seed));
  if (task === null) throw new Error(`no ${exercise} for ${target}`);
  return task;
}

describe('availableWords: a word of the parent (SPEC §6)', () => {
  const ala = own('ALA');
  const index = indexWith(ala);
  const base = taughtUntil('step:l');
  const without = (...ids: ItemId[]) => base.filter(({ id }) => !ids.includes(id));
  const available = (progress: ProgressMap) => availableWords(index, progress, TODAY, PARAMS);

  it('waits until every letter of it is mastered, unlike a word of the program', () => {
    const learning = progressOf(...without('letter:l'), passingItem('letter:l'));
    expect(available(learning)).not.toContain(ala.id);
    expect(available(learning)).toContain('word:lama');
    expect(available(progressOf(...base))).toContain(ala.id);
  });

  it('stays once the letters were mastered, whatever happens later', () => {
    const slipped = item('letter:l', { box: 0, masteredAt: YESTERDAY });
    expect(available(progressOf(...without('letter:l'), slipped))).toContain(ala.id);
  });

  it('needs its syllables only introduced, the day before', () => {
    const met = (introducedAt: string) =>
      progressOf(...without('syl:la'), passingItem('syl:la', { introducedAt }));
    expect(available(met(YESTERDAY))).toContain(ala.id);
    expect(available(met(TODAY))).not.toContain(ala.id);
  });

  it('a closed syllable waits for the first step of them', () => {
    const adam = own('ADAM');
    const words = (last: StepId) =>
      availableWords(indexWith(adam), progressOf(...taughtUntil(last)), TODAY, PARAMS);
    expect(words('step:r')).not.toContain(adam.id);
    expect(words('step:closed-1')).toContain(adam.id);
  });
});

describe('stageOfWord: what the parent is told', () => {
  const [ala, zosia, ania] = [own('ALA'), own('ZOSIA'), own('ANIA')];
  const index = indexWith(ala, zosia, ania);
  const stage = (word: PersonalWord, ...known: ItemProgress[]) =>
    stageOfWord(index, word.id, progressOf(...known), TODAY, PARAMS);
  const base = taughtUntil('step:l');

  it('the letters it waits for, in its own order, and the level', () => {
    expect(stage(ala)).toEqual({ kind: 'later', level: 2, now: 1, letters: ['A', 'L'] });
    const learning = [
      ...base.filter(({ id }) => id !== 'letter:l'),
      item('letter:l', { box: 2, masteredAt: null }),
    ];
    expect(stage(ala, ...learning)).toEqual({ kind: 'later', level: 2, now: 2, letters: ['L'] });
  });

  it('also the letters of NI and SI, which are signs of their own (G1)', () => {
    expect(stage(ania)).toMatchObject({ letters: ['A', 'N', 'I'] });
    expect(stage(ania, masteredItem('letter:a'))).toMatchObject({ letters: ['N', 'I'] });
    expect(stage(zosia, ...base)).toMatchObject({ letters: ['Z', 'S'] });
  });

  it('only the level, when the letters are known and the spelling is not (SI comes with Ś)', () => {
    const level5 = taughtUntil('step:small-8');
    expect(stage(zosia, ...level5)).toEqual({ kind: 'later', level: 7, now: 5, letters: [] });
    expect(stage(zosia, ...taughtUntil(ALL))).toEqual({ kind: 'ready' });
  });

  it('Ś itself, once the child is learning it', () => {
    const learning = taughtUntil('step:s-acute').map((record) =>
      record.id === 'letter:ś' ? item('letter:ś', { box: 2, masteredAt: null }) : record,
    );
    expect(stage(zosia, ...learning)).toEqual({ kind: 'later', level: 7, now: 7, letters: ['Ś'] });
  });

  it('is ready the same day: the next session may bring it', () => {
    const today = base.map((record) =>
      record.id === 'syl:la' ? { ...record, introducedAt: TODAY } : record,
    );
    expect(availableWords(index, progressOf(...today), TODAY, PARAMS)).not.toContain(ala.id);
    expect(stage(ala, ...today)).toEqual({ kind: 'ready' });
  });

  it('then the child learns it, and knows it', () => {
    expect(stage(ala, ...base, item(ala.id))).toEqual({ kind: 'learning' });
    expect(stage(ala, ...base, masteredItem(ala.id))).toEqual({ kind: 'mastered' });
    // it met the word before a letter was forgotten, or before a reset of the words
    expect(stage(ala, item(ala.id))).toEqual({ kind: 'learning' });
  });

  it('nothing for a word that the content does not have', () => {
    expect(stage(own('OLA'))).toBeNull();
  });
});

describe('wordsToMeet: words of the parent', () => {
  it('neither hold the next step nor open it', () => {
    const progress = progressOf(...taughtUntil('step:l'));
    const toMeet = (index: ContentIndex, met: ProgressMap = {}) =>
      wordsToMeet(
        { index, progress: { ...progress, ...met }, audio: allAudio, params: PARAMS },
        TODAY,
      );
    const names = ['ALA', 'OLA', 'LILA', 'LOLA', 'MILA'].map((text) => own(text));
    const program = toMeet(indexWith());
    expect(program).toBeGreaterThan(0);
    expect(toMeet(indexWith(...names))).toBe(program);
    expect(toMeet(indexWith(...names), progressOf(...names.map(({ id }) => item(id))))).toBe(
      program,
    );
  });
});

describe('firstWordCandidates: a word of the parent', () => {
  const [ala, ola, lila] = [own('ALA'), own('OLA'), own('LILA')];
  const index = indexWith(ola, ala, lila);
  const learned = taughtUntil('step:t');
  /** New words after those of the session so far: before the reviews, and in all. */
  const next = (length: SessionLength, met: readonly WordId[], known: readonly WordId[] = []) => {
    const tasks = met.map((target, i) => ({
      task: e2Task({ index: i, target, source: 'firstWord' }),
      result: null,
    }));
    const progress = progressOf(...learned, ...[...known, ...met].map((id) => passingItem(id)));
    const state = sessionState({ progress, tasks, length });
    const ctx = { index, params: PARAMS, audio: allAudio, tracing: false };
    const planner = makePlanner({ ...ctx, letterCase: 'lower' }, state, createRng(1));
    const ids = (candidates: ReturnType<typeof firstWordCandidates>) =>
      candidates.map((c) => c.item as WordId);
    return { early: ids(wordsBeforeReviews(planner)), all: ids(firstWordCandidates(planner)) };
  };
  const LENGTHS = ['short', 'normal'] as const;

  it.each(LENGTHS)('comes before the other new words, in the order they were added (%s)', (l) => {
    const { early, all } = next(l, []);
    expect(early.slice(0, 3)).toEqual([ola.id, ala.id, lila.id]);
    expect(early).toContain('word:lama');
    expect(all).toEqual(early);
  });

  it.each(LENGTHS)('takes no place from the words of the program (%s)', (length) => {
    const { early, all } = next(length, [ola.id]);
    expect(early[0]).toMatch(/^word:(?!my-)/);
    // the other names only when nothing else can come, and they do need a place
    expect(early.filter(isPersonalWord)).toEqual([]);
    expect(all.filter(isPersonalWord)).toEqual(length === 'short' ? [] : [ala.id, lila.id]);
  });

  it('one name a session, then as many words of the program as without it', () => {
    expect(next('short', [ola.id, 'word:mama']).all).toEqual([]);
    expect(next('normal', [ola.id, 'word:mama']).early).toEqual([]);
    expect(next('normal', [ola.id, 'word:mama']).all.filter(isPersonalWord)).toEqual([]);
    expect(next('normal', [ola.id, 'word:mama']).all).toContain('word:tata');
    expect(next('normal', [ola.id, 'word:mama', 'word:tata']).all).toEqual([]);
  });

  it('a second name comes when the program has no word left, after the reviews', () => {
    const rest = availableWords(index, progressOf(...learned), TODAY, PARAMS).filter(
      (id) => !isPersonalWord(id),
    );
    const { early, all } = next('normal', [ola.id], rest);
    expect(early).toEqual([]);
    expect(all).toEqual([ala.id, lila.id]);
    expect(next('normal', [ola.id, ala.id], rest).all).toEqual([]);
    expect(next('short', [ola.id], rest).all).toEqual([]);
  });
});

describe('a word of the parent is heard until the child can read it', () => {
  const [kasia, krzys, nina] = [own('KASIA'), own('KRZYŚ'), own('NINA')];
  const index = indexWith(kasia, krzys, nina);
  const known = taughtUntil('step:small-8');
  const again = PARAMS.own.hearAgainDays;
  interface Case {
    before?: readonly Task[];
    records?: readonly ItemProgress[];
    audio?: PlanningView['audio'];
    sessions?: readonly SessionRecord[];
  }
  const planner = ({ before = [], records = known, audio = allAudio, sessions = [] }: Case = {}) =>
    makePlanner(
      { index, params: PARAMS, audio, tracing: false, letterCase: 'lower' },
      sessionState({
        progress: progressOf(...records),
        sessions,
        tasks: before.map((task) => ({ task, result: null })),
      }),
      createRng(1),
    );
  const toHear = (options?: Case) => wordToHearCandidates(planner(options)).map(({ cue }) => cue);
  const daysAgo = (days: number, ...heard: WordId[]) =>
    sessionRecord({ id: String(days), date: addDays(TODAY, -days), heard });
  const task = (options?: Case): Task | null => {
    const pl = planner(options);
    return tryCandidates(pl, wordToHearCandidates(pl));
  };

  it('in the task about its first letter, also in a session with every other kind of practice', () => {
    const view = viewOf(progressOf(...known), { index });
    const busy = [
      build('letter:a', 'E2_FIND_LETTER', view),
      build('syl:ma', 'E5_FIND_SYLLABLE', view),
      build('syl:mo', 'E4_BLEND', view),
      build('word:mama', 'E6_BUILD_WORD', view),
    ];
    for (const before of [[], busy]) {
      expect(task({ before })).toMatchObject({
        exercise: 'E3_FIRST_LETTER',
        target: 'letter:k',
        cueWord: kasia.id,
        introduces: null,
      });
    }
  });

  it('one a session, each again after own.hearAgainDays, the one heard the longest ago first', () => {
    expect(toHear()).toEqual([kasia.id, krzys.id]);
    expect(toHear({ sessions: [daysAgo(again - 1, kasia.id)] })).toEqual([krzys.id]);
    expect(toHear({ sessions: [daysAgo(again, kasia.id)] })).toEqual([krzys.id, kasia.id]);
    const both = [daysAgo(30, kasia.id), daysAgo(again + 1, krzys.id), daysAgo(again, kasia.id)];
    expect(toHear({ sessions: both })).toEqual([krzys.id, kasia.id]);
    const today = task();
    expect(toHear({ before: today === null ? [] : [today] })).toEqual([]);
  });

  it('a session remembers which one it was, once the child has answered', () => {
    const heard = task();
    if (heard === null) throw new Error('no task');
    const recordOf = (result: TaskResult | null) =>
      sessionRecordOf(sessionState({ tasks: [{ task: heard, result }] }), null);
    expect(recordOf(null).heard).toEqual([]);
    const result: TaskResult = { taskId: heard.id, answer: 'correct', attempts: [], at: 1 };
    expect(recordOf(result).heard).toEqual([kasia.id]);
  });

  it('not before the child knows the letter, not once it reads the word, not without a recording', () => {
    const early = known.filter(({ id }) => id !== 'letter:k');
    expect(toHear({ records: early })).toEqual([]);
    expect(toHear({ records: [...known, item(kasia.id)] })).toEqual([krzys.id]);
    expect(toHear({ audio: audioWithout(kasia.id) })).toEqual([krzys.id]);
  });

  it('not one that begins softly: NINA does not begin with the sound of N', () => {
    expect(toHear()).not.toContain(nina.id);
  });

  it('not about a letter that had to leave the session', () => {
    const pl = planner();
    pl.state = { ...pl.state, removed: ['letter:k'] };
    expect(wordToHearCandidates(pl)).toEqual([]);
  });
});

describe('tasks with a word of the parent', () => {
  const zosia = own('ZOSIA');
  const kasia = own('KASIA');
  const tomek = own('TOMEK');
  const azor = own('AZOR', { picture: DRAWING });
  const rowerek = own('ROWEREK', { name: false, picture: DRAWING });
  const mimi = own('MIMI');
  const index = indexWith(zosia, kasia, tomek, azor, rowerek, mimi);
  const known = taughtUntil(ALL);
  const words = (...ids: WordId[]) => ids.map((id) => passingItem(id));
  const viewWith = (records: readonly ItemProgress[], overrides: Partial<PlanningView> = {}) =>
    viewOf(progressOf(...known, ...records), { index, ...overrides });

  const tiles = (task: Task): (string | null)[] =>
    task.exercise === 'E6_BUILD_WORD'
      ? task.solution.map((tile) => task.tiles[tile]?.text ?? null)
      : [];

  it('E6: a name keeps its capital among small letters, another word does not', () => {
    const view = viewWith([]);
    expect(tiles(build(zosia.id, 'E6_BUILD_WORD', view))).toEqual(['Zo', 'sia']);
    expect(tiles(build(rowerek.id, 'E6_BUILD_WORD', view))).toEqual(['ro', 'we', 'rek']);
    const capitals = viewWith([], { letterCase: 'upper' });
    expect(tiles(build(zosia.id, 'E6_BUILD_WORD', capitals))).toEqual(['ZO', 'SIA']);
  });

  it('E6: the wrong tile stays small next to a name', () => {
    const view = viewWith([passingItem(zosia.id, { box: 2 })]);
    for (let seed = 1; seed <= 20; seed++) {
      const task = build(zosia.id, 'E6_BUILD_WORD', view, seed);
      expect(task.display).toHaveLength(3);
      expect(task.display.filter((text) => text !== text.toLowerCase())).toEqual(['Zo']);
    }
  });

  it('E6: „Mi” and „mi” would be one tile, so MIMI is built in capitals', () => {
    expect(tiles(build(mimi.id, 'E6_BUILD_WORD', viewWith([])))).toEqual(['MI', 'MI']);
  });

  it('E6 waits for the recording of the word and of a syllable without a file', () => {
    for (const missing of [zosia.id, 'syl:sia'] as const) {
      const view = viewWith([], { audio: audioWithout(missing) });
      expect(buildTask(request(zosia.id, 'E6_BUILD_WORD'), view, createRng(1))).toBeNull();
    }
  });

  it('E3 asks for the first letter of a recorded name', () => {
    const letters = progressOf(...taughtUntil('step:z'));
    const cues = (audio: PlanningView['audio']) =>
      new Set(
        Array.from({ length: 60 }, (_, seed) => {
          const view = viewOf(letters, { index, audio });
          const task = build('letter:z', 'E3_FIRST_LETTER', view, seed);
          return task.exercise === 'E3_FIRST_LETTER' ? task.cueWord : null;
        }),
      );
    expect(cues(allAudio)).toContain(zosia.id);
    expect(cues(audioWithout(zosia.id))).not.toContain(zosia.id);
  });

  it('E7 needs three words with photos; a word with a drawing is only built', () => {
    const reviewed = words(zosia.id, kasia.id, tomek.id, azor.id);
    expect(exercisesFor(zosia.id, viewWith(reviewed), 'review')).toContain('E7_READ_MATCH');
    expect(exercisesFor(azor.id, viewWith(reviewed), 'review')).toEqual(['E6_BUILD_WORD']);
    const two = indexWith(zosia, kasia, azor);
    expect(exercisesFor(zosia.id, viewWith(reviewed, { index: two }), 'review')).toEqual([
      'E6_BUILD_WORD',
    ]);
  });

  it('E7 needs three different photos: two words can have the same one', () => {
    const twin = own('NOWAK', { picture: photoOf('ZOSIA') });
    const reviewed = words(zosia.id, twin.id, kasia.id, tomek.id);
    const withTwin = (...others: PersonalWord[]) =>
      viewWith(reviewed, { index: indexWith(zosia, twin, ...others) });
    expect(exercisesFor(zosia.id, withTwin(kasia), 'review')).toEqual(['E6_BUILD_WORD']);
    const view = withTwin(kasia, tomek);
    for (let seed = 1; seed <= 30; seed++) {
      const task = build(zosia.id, 'E7_READ_MATCH', view, seed);
      if (task.exercise !== 'E7_READ_MATCH') throw new Error('no E7');
      expect(task.options.map((option) => option.item)).not.toContain(twin.id);
    }
  });

  it('E7 does not wait for a photo that begins alike when its word cannot be read yet', () => {
    const [ala, ola, lila, adam] = [own('ALA'), own('OLA'), own('LILA'), own('ADAM')];
    const own4 = indexWith(ala, ola, lila, adam);
    const e7 = (last: StepId, seed: number) => {
      const reviewed = words(ala.id, ola.id, lila.id);
      const view = viewOf(progressOf(...taughtUntil(last), ...reviewed), { index: own4 });
      const task = build(ala.id, 'E7_READ_MATCH', view, seed);
      return task.exercise === 'E7_READ_MATCH' ? task.options.map((option) => option.item) : [];
    };
    for (let seed = 1; seed <= 20; seed++) {
      expect(e7('step:t', seed).toSorted()).toEqual([ala.id, lila.id, ola.id]);
      // then it is there every time: the child must read more than the first letter
      expect(e7('step:closed-1', seed)).toContain(adam.id);
    }
  });

  it('E7 shows photos next to photos and drawings next to drawings', () => {
    const view = viewWith(words(zosia.id, 'word:kot'));
    for (let seed = 1; seed <= 30; seed++) {
      const task = build(zosia.id, 'E7_READ_MATCH', view, seed);
      if (task.exercise !== 'E7_READ_MATCH') throw new Error('no E7');
      expect(task.text).toBe('Zosia');
      expect(task.options).toHaveLength(3);
      for (const { image } of task.options)
        expect([zosia, kasia, tomek, mimi].map((w) => w.id)).toContain(image);
    }
    for (let seed = 1; seed <= 30; seed++) {
      const task = build('word:kot', 'E7_READ_MATCH', view, seed);
      if (task.exercise !== 'E7_READ_MATCH') throw new Error('no E7');
      expect(task.options.filter((o) => o.item.startsWith('word:my-'))).toEqual([]);
    }
  });
});
