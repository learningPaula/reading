// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { indexContent } from '../../src/content/index';
import { createRng } from '../../src/engine/rng';
import { canResume, sessionForToday, startSession, taskItems } from '../../src/engine/sessionStart';
import { buildTask } from '../../src/engine/taskBuilder';
import type {
  EngineSettings,
  ExerciseId,
  ItemId,
  LocalDate,
  SessionRecord,
  SessionStartInput,
  SessionState,
  Task,
} from '../../src/engine/types';
import {
  CONTENT,
  EARLIER,
  LATER_CONTENT,
  LATER_INDEX,
  L_FAMILY,
  M_FAMILY,
  PARAMS,
  TODAY,
  TOMORROW,
  VOWEL_IDS,
  YESTERDAY,
  ctxOf,
  deepFreeze,
  e2Task,
  entry,
  item,
  progressOf,
  sessionRecord,
  sessionState,
  viewOf,
} from './fixtures';

const settings = (extraSessionDate: LocalDate | null, oneSessionADay: boolean): EngineSettings => ({
  sessionLength: 'normal',
  knownLetters: [],
  letterCase: 'lower',
  tracing: true,
  oneSessionADay,
  extraSessionDate,
});

const rec = (
  kind: 'regular' | 'extra',
  endedAt: number | null,
  date: LocalDate = TODAY,
): SessionRecord =>
  sessionRecord({ kind, date, endedAt, endReason: endedAt === null ? null : 'complete' });

const many = (n: number): SessionRecord[] =>
  Array.from({ length: n }, (_, i) => rec('regular', i + 1));

describe('sessionForToday (G16, G25)', () => {
  it.each([
    ['nothing yet', 'regular', [], null],
    ['an unfinished session today', 'resume', [rec('regular', null)], null],
    ['an unfinished session yesterday', 'regular', [rec('regular', null, YESTERDAY)], null],
    ['the regular session done', 'doneForToday', [rec('regular', 5)], null],
    ['several done before the parent chose this', 'doneForToday', many(3), null],
    ['regular done, extra allowed today', 'extra', [rec('regular', 5)], TODAY],
    ['regular done, extra allowed yesterday', 'doneForToday', [rec('regular', 5)], YESTERDAY],
    ['the extra session done', 'doneForToday', [rec('regular', 5), rec('extra', 9)], TODAY],
  ] as const)('one session a day: %s -> %s', (_, expected, sessions, extra) => {
    expect(sessionForToday(TODAY, sessions, settings(extra, true))).toBe(expected);
  });

  it.each([
    ['nothing yet', 'regular', [], null],
    ['one done', 'regular', [rec('regular', 5)], null],
    ['twelve done', 'regular', many(12), null],
    ['one done, the next one left unfinished', 'resume', [...many(1), rec('regular', null)], null],
    ['an extra one allowed before the limit was lifted', 'regular', [rec('regular', 5)], TODAY],
    ['that one left unfinished', 'resume', [rec('regular', 5), rec('extra', null)], TODAY],
  ] as const)('no limit: %s -> %s', (_, expected, sessions, extra) => {
    expect(sessionForToday(TODAY, sessions, settings(extra, false))).toBe(expected);
  });
});

function input(overrides: Partial<SessionStartInput> = {}): SessionStartInput {
  return {
    id: 's1',
    kind: 'regular',
    today: TODAY,
    now: 1000,
    seed: 7,
    length: 'normal',
    progress: {},
    attempts: [],
    sessions: [],
    ...overrides,
  };
}

describe('startSession', () => {
  const progress = deepFreeze(
    progressOf(
      item('letter:a', { dueDate: TODAY }),
      item('letter:o', { dueDate: EARLIER }),
      item('letter:u', { dueDate: TOMORROW }),
    ),
  );

  it('schedules the items due today or overdue (G5) and plans nothing yet', () => {
    const state = startSession(ctxOf(), input({ progress }));
    expect(state.scheduledAtStart).toEqual(['letter:a', 'letter:o']);
    expect(state.tasks).toEqual([]);
    expect(state).toMatchObject({
      version: 1,
      id: 's1',
      kind: 'regular',
      date: TODAY,
      length: 'normal',
      startedAt: 1000,
      activeMs: 0,
      rngState: createRng(7).state(),
      warmupTarget: PARAMS.session.warmupTasks,
      checkpoint: null,
      block: null,
      end: null,
      forceEasy: false,
    });
  });

  it('survives a JSON round trip unchanged', () => {
    const state = startSession(ctxOf(), input({ progress }));
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('taskItems', () => {
  it('lists the target and every option', () => {
    expect(taskItems(e2Task())).toEqual(['letter:a', 'letter:a', 'letter:o']);
  });
});

describe('canResume', () => {
  const ctx = ctxOf();
  const state: SessionState = sessionState({ tasks: [entry(e2Task(), null)] });
  const json = (s: SessionState): SessionState => JSON.parse(JSON.stringify(s)) as SessionState;

  it('resumes the same day', () => {
    expect(canResume(ctx, json(state), TODAY)).toBe(true);
  });

  it('does not resume on another day, after the end, or for another state version', () => {
    expect(canResume(ctx, state, TOMORROW)).toBe(false);
    expect(canResume(ctx, { ...state, end: { reason: 'complete' } }, TODAY)).toBe(false);
    const v2 = JSON.parse(JSON.stringify({ ...state, version: 2 })) as SessionState;
    expect(canResume(ctx, v2, TODAY)).toBe(false);
  });

  it('does not resume when the content no longer has an item of a planned task', () => {
    const index = indexContent({
      ...CONTENT,
      letters: CONTENT.letters.filter((l) => l.id !== 'letter:o'),
    });
    expect(canResume({ ...ctx, index }, state, TODAY)).toBe(false);
  });

  it('does not resume a state with an item id the content cannot know', () => {
    const old = JSON.parse(
      JSON.stringify(state).replaceAll('"letter:o"', '"glyph:o"'),
    ) as SessionState;
    expect(canResume(ctx, old, TODAY)).toBe(false);
  });
});

describe('canResume: every item a pending task names or shows', () => {
  const ctx = ctxOf();
  const learned = [
    ...VOWEL_IDS,
    'letter:m' as const,
    ...M_FAMILY,
    'letter:l' as const,
    ...L_FAMILY,
  ];
  const view = viewOf(
    progressOf(...learned.map((id) => item(id, { box: 2 })), item('word:lama', { box: 2 })),
  );
  function built(target: ItemId, exercise: ExerciseId, from = view): Task {
    const task = buildTask(
      {
        item: target,
        exercise,
        source: 'review',
        index: 0,
        sessionId: 's1',
        scheduled: true,
        isNew: false,
        introduces: null,
        step: null,
        optionCount: null,
        blockedCorrectIndex: null,
        exclude: new Set(),
      },
      from,
      createRng(1),
    );
    if (task === null) throw new Error(`no ${exercise} for ${target}`);
    return task;
  }
  const pendingOne = (task: Task): SessionState =>
    sessionState({ tasks: [{ task, result: null }] });
  /** The engine context after an app update that dropped `id` from the content. */
  const without = (id: ItemId) => ({
    ...ctx,
    index: indexContent({
      ...CONTENT,
      words: CONTENT.words.filter((w) => w.id !== id),
      syllables: CONTENT.syllables.filter((s) => s.id !== id),
    }),
  });

  it.each([
    ['E0_FIRST_SOUND_PIC', 'phon:k'],
    ['E1_INTRO_LETTER', 'letter:a'],
    ['E3_FIRST_LETTER', 'letter:a'],
  ] as const)('does not resume %s when its cue word is gone', (exercise, target) => {
    const task = built(target, exercise);
    const cue = 'cueWord' in task ? task.cueWord : null;
    if (cue === null) throw new Error(`${exercise} without a cue word`);
    expect(canResume(ctx, pendingOne(task), TODAY)).toBe(true);
    expect(canResume(without(cue), pendingOne(task), TODAY)).toBe(false);
  });

  it('resumes a word built of loose syllables', () => {
    const later = { ...ctx, index: LATER_INDEX };
    const loose = new Set<ItemId>(LATER_CONTENT.looseSyllables.map(({ id }) => id));
    const word = LATER_CONTENT.words.find(
      ({ role, parts }) => role === 'reading' && parts.some((part) => loose.has(part)),
    );
    if (word === undefined) throw new Error('no word with a loose syllable');
    const ids = [...LATER_CONTENT.letters, ...LATER_CONTENT.syllables, word].map(({ id }) => id);
    const known = progressOf(...ids.map((id) => item(id, { box: 2 })));
    const task = built(word.id, 'E6_BUILD_WORD', viewOf(known, { index: LATER_INDEX }));
    expect(canResume(later, pendingOne(task), TODAY)).toBe(true);
    expect(canResume(ctx, pendingOne(task), TODAY)).toBe(false);
  });

  it('does not resume E6 when its extra tile is gone, or E4 when a question option is gone', () => {
    const e6 = built('word:lama', 'E6_BUILD_WORD');
    const tiles = e6.exercise === 'E6_BUILD_WORD' ? e6.tiles : [];
    const extra = tiles.find((t) => t.item !== 'syl:la' && t.item !== 'syl:ma');
    if (extra === undefined) throw new Error('E6 without an extra tile');
    expect(canResume(ctx, pendingOne(e6), TODAY)).toBe(true);
    expect(canResume(without(extra.item), pendingOne(e6), TODAY)).toBe(false);
    const e4 = built('syl:ma', 'E4_BLEND');
    const other =
      e4.exercise === 'E4_BLEND'
        ? e4.question?.options.find((o) => o.item !== 'syl:ma')
        : undefined;
    if (other === undefined) throw new Error('E4 without a question distractor');
    expect(canResume(ctx, pendingOne(e4), TODAY)).toBe(true);
    expect(canResume(without(other.item), pendingOne(e4), TODAY)).toBe(false);
  });
});
