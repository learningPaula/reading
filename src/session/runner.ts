/**
 * Glue between the engine (pure) and the repository: which session today, start or resume it,
 * plan the next task, store every answer, close the session when the reward was shown (G25).
 * Time, day and seed are injected, so tests run it on the memory repository.
 */
import type { LetterDef } from '../content/types';
import { adventureMap, type AdventureMap } from '../engine/adventureMap';
import { letterStickers, sessionStickers, unannounced } from '../engine/album';
import { addDays } from '../engine/dates';
import {
  answerTask,
  canResume,
  hintGiven,
  nextTask,
  sessionForToday,
  sessionRecordOf,
  startSession,
  type TodaySession,
} from '../engine/session';
import { isLetterId } from '../engine/ids';
import { applyKnownLetters, progressRecords } from '../engine/leitner';
import { letterPrizePrompt } from '../engine/prompts';
import { waitsForRecordings } from '../engine/program';
import type {
  AttemptLog,
  AudioKey,
  EngineContext,
  EngineEvent,
  EngineSettings,
  ItemId,
  LocalDate,
  ProgressMap,
  SessionEndReason,
  SessionKind,
  SessionRecord,
  SessionState,
  Task,
  TaskResult,
} from '../engine/types';
import {
  progressMapOf,
  type Changeset,
  type Repository,
  type StoredSnapshot,
} from '../storage/types';

export interface RunnerDeps {
  repository: Repository;
  ctx: EngineContext;
  now: () => number;
  today: () => LocalDate;
  /** A fresh RNG seed for a new session. */
  seed: () => number;
}

export type NextStep =
  | {
      kind: 'task';
      task: Task;
      index: number;
      total: number;
      /** Errors already made in this task before the session was interrupted. */
      attempts: readonly AttemptLog[];
      /** A hint was already given in this task before the interruption. */
      hinted: boolean;
    }
  | { kind: 'end'; reason: SessionEndReason };

/** A letter the child has won, and what the voice says with its sticker. */
export interface LetterPrize {
  letter: LetterDef;
  prompt: readonly AudioKey[];
}

export interface SessionHandle {
  readonly id: string;
  readonly kind: SessionKind;
  readonly date: LocalDate;
  /** Active time stored with the session (the clock counts on from it, G25). */
  readonly activeMs: number;
  /** The map to show before the first task; null when resumed or switched off (SPEC §3.2). */
  readonly map: AdventureMap | null;
  /** Plans (or returns again) the next task; stores the session once it has a task. */
  next(activeMs: number): Promise<NextStep>;
  /** Stores an error at once, so that interrupting the task does not erase it. */
  logAttempt(attempt: AttemptLog): Promise<void>;
  /** Stores at once that the pending task got a hint (same reason). */
  logHint(): Promise<void>;
  /** Applies and stores the answer of the pending task; returns the engine's events. */
  answer(result: TaskResult): Promise<readonly EngineEvent[]>;
  /** Number of this session's sticker in the album, from 0 (the same when the reward repeats). */
  sticker(): number;
  /**
   * Letters mastered in this session, and in earlier ones left before their reward: the reward
   * screen names each once.
   */
  newLetters(): readonly LetterPrize[];
  /** Closes the session after the reward was shown: it counts for today from now on (G25). */
  finish(): Promise<void>;
}

async function snapshotFor(deps: RunnerDeps, today: LocalDate): Promise<StoredSnapshot> {
  return deps.repository.loadSnapshot(addDays(today, -deps.ctx.params.session.confusionWindowDays));
}

/** What Start offers today: a regular, extra or resumed session, or nothing more (doneForToday). */
export async function todaySession(deps: RunnerDeps): Promise<TodaySession> {
  const today = deps.today();
  const snapshot = await snapshotFor(deps, today);
  return sessionForToday(today, snapshot.sessions, snapshot.settings);
}

export interface StartInfo {
  /** What ▶ does today. */
  which: TodaySession;
  /** The next step of the program cannot start without new recordings (G9): the parent should know. */
  waitsForRecordings: boolean;
}

/** What the Start screen shows today. The recorded keys must be loaded (RecordingStore.refresh). */
export async function startInfo(deps: RunnerDeps): Promise<StartInfo> {
  const { index, params, audio } = deps.ctx;
  const today = deps.today();
  const { sessions, settings, progress } = await snapshotFor(deps, today);
  const known = withKnownLetters(deps.ctx, progressMapOf(progress), settings, today);
  return {
    which: sessionForToday(today, sessions, settings),
    waitsForRecordings: waitsForRecordings(index, known, audio, params),
  };
}

/** A stored running session that can go on: not ended (canResume) or ended but not closed yet. */
function resumable(ctx: EngineContext, state: SessionState | null, today: LocalDate) {
  if (state === null) return false;
  if (state.version === 1 && state.date === today && state.end !== null) return true;
  return canResume(ctx, state, today);
}

/**
 * The stored record of an abandoned session, closed now so that it no longer blocks a resume. It had
 * no reward: what it mastered is left for the next one to name.
 */
function closed(record: SessionRecord, at: number): SessionRecord {
  return { ...record, endedAt: at, endReason: record.endReason ?? 'noMaterial', mastered: [] };
}

/**
 * Opens today's session: resumes the stored one, or starts a new one. Returns null when today is
 * done. An unfinished session that cannot be resumed (another day's state, changed content) is
 * replaced by a new one of the same kind; it is closed in the transaction that first stores the new
 * one, so an app closed in between does not lose the day. Letters the parent marked as known (Z4)
 * enter the progress here, with the new session: until then the parent can take a mark back.
 */
export async function openSession(deps: RunnerDeps): Promise<SessionHandle | null> {
  const { ctx } = deps;
  const today = deps.today();
  const snapshot = await snapshotFor(deps, today);
  const which = sessionForToday(today, snapshot.sessions, snapshot.settings);
  if (which === 'doneForToday') return null;

  let state: SessionState;
  let stored: boolean;
  let first: Changeset = {};
  if (which === 'resume' && resumable(ctx, snapshot.sessionState, today)) {
    state = snapshot.sessionState as SessionState;
    stored = true;
  } else {
    let kind: SessionKind = which === 'extra' ? 'extra' : 'regular';
    const sessions = [...snapshot.sessions];
    if (which === 'resume') {
      const open = sessions.filter((s) => s.date === today && s.endedAt === null);
      kind = open[0]?.kind ?? 'regular';
      const at = deps.now();
      const closing = open.map((r) => closed(r, at));
      first = { closedSessions: closing };
      for (const r of closing) sessions[sessions.findIndex((s) => s.id === r.id)] = r;
    }
    const before = progressMapOf(snapshot.progress);
    const progress = withKnownLetters(ctx, before, snapshot.settings, today);
    first = {
      ...first,
      progress: progressRecords(progress).filter((p) => before[p.id] === undefined),
    };
    const n = sessions.filter((s) => s.date === today).length + 1;
    state = startSession(ctx, {
      id: `${today}#${String(n)}`,
      kind,
      today,
      now: deps.now(),
      seed: deps.seed(),
      length: snapshot.settings.sessionLength,
      progress,
      attempts: snapshot.attempts,
      // what earlier checkpoints decided stays in their records: this state is written with every
      // answer and must not grow with the months
      sessions: sessions.map((s) => ({ ...s, checkpoint: null })),
    });
    stored = false;
  }
  const prior = snapshot.attempts.filter((a) => a.sessionId === state.id);
  const map = stored || !snapshot.settings.showMap ? null : adventureMap(ctx.index, state.progress);
  // another window can reset the progress or load a backup meanwhile: then nothing more is stored
  const commit = (changes: Changeset) =>
    deps.repository.commit({ ...changes, basedOn: snapshot.generation });
  return createHandle(deps, commit, state, stored, first, prior, map);
}

/** The progress with the letters the parent marked as known; unknown ids (old backups) are left out. */
export function withKnownLetters(
  ctx: Pick<EngineContext, 'index' | 'params'>,
  progress: ProgressMap,
  settings: EngineSettings,
  today: LocalDate,
): ProgressMap {
  const known = settings.knownLetters.filter((id) => ctx.index.letters.has(id));
  return applyKnownLetters(progress, known, today, ctx.params);
}

export interface Album {
  /** Stickers for sessions: the first n of the list (src/content/stickers.ts). */
  stickers: number;
  /** Letters with a sticker, in the order they were earned. */
  letters: readonly LetterDef[];
  /** Letters of the whole program: the free places in the album. */
  totalLetters: number;
}

/** The sticker album, derived from the stored sessions and progress. */
export async function loadAlbum(deps: RunnerDeps): Promise<Album> {
  const { index } = deps.ctx;
  const snapshot = await snapshotFor(deps, deps.today());
  return {
    stickers: sessionStickers(snapshot.sessions),
    letters: lettersOf(deps, letterStickers(index, progressMapOf(snapshot.progress))),
    totalLetters: index.content.letters.length,
  };
}

function lettersOf(deps: RunnerDeps, ids: readonly ItemId[]): LetterDef[] {
  return [...new Set(ids)].filter(isLetterId).flatMap((id) => deps.ctx.index.letters.get(id) ?? []);
}

function createHandle(
  deps: RunnerDeps,
  commit: Repository['commit'],
  initial: SessionState,
  initiallyStored: boolean,
  first: Changeset,
  prior: readonly AttemptLog[],
  map: AdventureMap | null,
) {
  const { ctx } = deps;
  let state = initial;
  let stored = initiallyStored;
  const total = ctx.params.session.length[state.length];

  /** Stores the session as it is now; the first time with what its opening changed (`first`). */
  const store = async () => {
    await commit({
      ...(stored ? {} : first),
      session: sessionRecordOf(state, null),
      sessionState: state,
    });
    stored = true;
  };

  const newLetterIds = () => unannounced(ctx.index, state.progress, state.sessions);

  const handle: SessionHandle = {
    id: state.id,
    kind: state.kind,
    date: state.date,
    activeMs: state.activeMs,
    map,
    async next(activeMs) {
      const result = nextTask(ctx, state, { activeMs });
      const changed = result.state !== state;
      state = result.state;
      if (result.kind === 'end') {
        // nothing could be planned at all: no session is stored, the day stays open (G9)
        if (!stored && result.reason === 'needsParent')
          return { kind: 'end', reason: 'needsParent' };
        if (changed || !stored) await store();
        return { kind: 'end', reason: result.reason };
      }
      if (changed || !stored) await store();
      const { task } = result;
      const attempts = prior.filter((a) => a.taskIndex === task.index);
      const hinted = state.tasks.at(-1)?.hinted === true;
      return { kind: 'task', task, index: task.index, total, attempts, hinted };
    },
    logAttempt: (attempt) => commit({ attempts: [attempt] }),
    async logHint() {
      const changed = hintGiven(state);
      if (changed === state) return;
      state = changed;
      await commit({ sessionState: state });
    },
    async answer(result) {
      const answered = answerTask(ctx, state, result);
      state = answered.state;
      await commit({
        progress: answered.changed,
        attempts: answered.logged,
        session: sessionRecordOf(state, null),
        sessionState: state,
      });
      return answered.events;
    },
    sticker: () => sessionStickers([...state.sessions, sessionRecordOf(state, 0)]) - 1,
    newLetters: () =>
      lettersOf(deps, newLetterIds()).map((letter) => ({
        letter,
        prompt: letterPrizePrompt(letter, ctx.index),
      })),
    async finish() {
      if (!stored) return;
      const record = sessionRecordOf(state, deps.now());
      const mastered = [...new Set([...record.mastered, ...newLetterIds()])];
      await commit({ session: { ...record, mastered }, sessionState: null });
    },
  };
  return handle;
}
