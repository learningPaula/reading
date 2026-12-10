// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { indexContent } from '../../src/content/index';
import { createRng } from '../../src/engine/rng';
import { canResume, sessionForToday, startSession, taskItems } from '../../src/engine/sessionStart';
import type {
  EngineSettings,
  LocalDate,
  SessionRecord,
  SessionStartInput,
  SessionState,
} from '../../src/engine/types';
import {
  CONTENT,
  EARLIER,
  PARAMS,
  TODAY,
  TOMORROW,
  YESTERDAY,
  ctxOf,
  deepFreeze,
  e2Task,
  entry,
  item,
  progressOf,
  sessionRecord,
  sessionState,
} from './fixtures';

const settings = (extraSessionDate: LocalDate | null): EngineSettings => ({
  sessionLength: 'normal',
  knownLetters: [],
  extraSessionDate,
});

const rec = (
  kind: 'regular' | 'extra',
  endedAt: number | null,
  date: LocalDate = TODAY,
): SessionRecord =>
  sessionRecord({ kind, date, endedAt, endReason: endedAt === null ? null : 'complete' });

describe('sessionForToday (G16, G25)', () => {
  it.each([
    ['nothing yet', 'regular', [], null],
    ['an unfinished session today', 'resume', [rec('regular', null)], null],
    ['an unfinished session yesterday', 'regular', [rec('regular', null, YESTERDAY)], null],
    ['the regular session done', 'doneForToday', [rec('regular', 5)], null],
    ['regular done, extra allowed today', 'extra', [rec('regular', 5)], TODAY],
    ['regular done, extra allowed yesterday', 'doneForToday', [rec('regular', 5)], YESTERDAY],
    ['the extra session done', 'doneForToday', [rec('regular', 5), rec('extra', 9)], TODAY],
  ] as const)('%s -> %s', (_, expected, sessions, extra) => {
    expect(sessionForToday(TODAY, sessions, settings(extra))).toBe(expected);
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
