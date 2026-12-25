/**
 * Glue between the engine (pure) and the repository: which session today, start or resume it,
 * plan the next task, store every answer, close the session when the reward was shown (G25).
 * Time, day and seed are injected, so tests run it on the memory repository.
 */
import { capitalsOnly } from '../content/index';
import type { ContentIndex, LetterDef } from '../content/types';
import { adventureMap, type AdventureMap } from '../engine/adventureMap';
import { letterStickers, sessionStickers, smallOnSticker, unannounced } from '../engine/album';
import { addDays } from '../engine/dates';
import {
  answerTask,
  canResume,
  hintGiven,
  nextTask,
  sessionForToday,
  sessionDots,
  sessionRecordOf,
  startSession,
  type TodaySession,
} from '../engine/session';
import { isSmallId, itemExists, smallOf } from '../engine/ids';
import { applyKnownLetters, progressRecords } from '../engine/leitner';
import { capitalOf, letterPrizePrompt, smallPrizePrompt } from '../engine/prompts';
import { waitsForRecordings } from '../engine/program';
import type {
  AttemptLog,
  AudioKey,
  EngineContext,
  EngineEvent,
  EngineSettings,
  ItemId,
  ItemProgress,
  LetterId,
  LocalDate,
  ProgressMap,
  SessionEndReason,
  SessionKind,
  SessionRecord,
  SessionStartInput,
  SessionState,
  SmallId,
  Task,
  TaskResult,
} from '../engine/types';
import {
  progressMapOf,
  type Changeset,
  type Repository,
  type StoredSnapshot,
} from '../storage/types';

/** What the app gives the engine; the rest of its context is the parent's choice (contextFor). */
export type AppContext = Omit<EngineContext, 'letterCase' | 'tracing'>;

type CaseSetting = Pick<EngineSettings, 'letterCase'>;

/** The program for these settings: with capitals only it has no steps with small letters (Z5). */
export function programFor(index: ContentIndex, { letterCase }: CaseSetting): ContentIndex {
  return letterCase === 'upper' ? capitalsOnly(index) : index;
}

/** The engine's context for these settings. */
export function contextFor(
  ctx: AppContext,
  settings: Pick<EngineSettings, 'letterCase' | 'tracing'>,
): EngineContext {
  const { letterCase, tracing } = settings;
  return { ...ctx, index: programFor(ctx.index, settings), letterCase, tracing };
}

export interface RunnerDeps {
  repository: Repository;
  ctx: AppContext;
  /** What the content waits for: the words of the parent. Before that a session with one is unknown. */
  ready?: () => Promise<void>;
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

/** A letter as its sticker shows it: „A”, or „A a” once the child has mastered the small one too. */
export interface StickerLetter {
  letter: LetterDef;
  small: string | null;
}

/** A letter the child has won, and what the voice says with its sticker. */
export interface LetterPrize extends StickerLetter {
  prompt: readonly AudioKey[];
}

export interface SessionHandle {
  readonly id: string;
  readonly kind: SessionKind;
  readonly date: LocalDate;
  /** ▶ brings nothing more today once this one is finished (one session a day): „Do jutra!”. */
  readonly lastToday: boolean;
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
  await deps.ready?.();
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
  /** Stickers for sessions in the album (0: nothing to look at yet). */
  stickers: number;
  /** The next step of the program cannot start without new recordings (G9): the parent should know. */
  waitsForRecordings: boolean;
}

/** What the Start screen shows today. The recorded keys must be loaded (RecordingStore.refresh). */
export async function startInfo(deps: RunnerDeps): Promise<StartInfo> {
  const today = deps.today();
  const { sessions, settings, progress } = await snapshotFor(deps, today);
  const ctx = contextFor(deps.ctx, settings);
  const { index, params, audio } = ctx;
  const known = withKnownLetters(ctx, progressMapOf(progress), settings, today);
  return {
    which: sessionForToday(today, sessions, settings),
    stickers: sessionStickers(sessions),
    waitsForRecordings: waitsForRecordings(index, known, audio, params),
  };
}

/**
 * The stored running session, when it can go on: ended but not closed yet, or not ended (canResume) and
 * with the same small letters as the program has now. The parent may have switched them on or off
 * since: a session that does not know them would introduce again what the child has learned.
 */
function resumable(
  ctx: EngineContext,
  { sessionState: state, progress }: StoredSnapshot,
  today: LocalDate,
): SessionState | null {
  if (state?.version !== 1 || state.date !== today) return null;
  if (state.end !== null) return state;
  const inProgram = ({ id }: ItemProgress) => itemExists(ctx.index, id);
  const same =
    progressRecords(state.progress).every(inProgram) &&
    progress.filter(inProgram).every(({ id }) => state.progress[id] !== undefined);
  return same && canResume(ctx, state, today) ? state : null;
}

/**
 * The stored record of an abandoned session, closed now so that it no longer blocks a resume. It had
 * no reward: what it mastered is left for the next one to name.
 */
function replaced(record: SessionRecord, at: number): SessionRecord {
  return { ...record, endedAt: at, endReason: 'replaced', mastered: [] };
}

/**
 * What a new session carries of the past (SessionStartInput). Its state is written with every answer,
 * so it must not grow with the months: of the tries the wrong ones, and no sessions that nothing reads
 * any more, nor what the others decided. All of it stays in the store.
 */
export function remembered(
  { attempts, sessions }: Pick<SessionStartInput, 'attempts' | 'sessions'>,
  today: LocalDate,
): Pick<SessionStartInput, 'attempts' | 'sessions'> {
  return {
    attempts: attempts.filter((a) => !a.correct),
    sessions: sessions
      .filter(
        ({ date, e0, heard = [], mastered }) =>
          date === today || e0.total > 0 || heard.length > 0 || mastered.length > 0,
      )
      .map((s) => ({ ...s, checkpoint: null })),
  };
}

/**
 * Opens today's session: resumes the stored one, or starts a new one. Returns null when today is
 * done. An unfinished session that cannot be resumed (another day's state, changed content) is
 * replaced by a new one of the same kind; it is closed in the transaction that first stores the new
 * one, so an app closed in between does not lose the day. Letters the parent marked as known (Z4)
 * enter the progress here, with the new session: until then the parent can take a mark back.
 */
export async function openSession(deps: RunnerDeps): Promise<SessionHandle | null> {
  const today = deps.today();
  const snapshot = await snapshotFor(deps, today);
  const ctx = contextFor(deps.ctx, snapshot.settings);
  const which = sessionForToday(today, snapshot.sessions, snapshot.settings);
  if (which === 'doneForToday') return null;

  const running = which === 'resume' ? resumable(ctx, snapshot, today) : null;
  let state: SessionState;
  let first: Changeset = {};
  let { sessions } = snapshot;
  if (running !== null) {
    state = running;
  } else {
    let kind: SessionKind = which === 'extra' ? 'extra' : 'regular';
    if (which === 'resume') {
      const isOpen = (s: SessionRecord) => s.date === today && s.endedAt === null;
      const at = deps.now();
      kind = sessions.find(isOpen)?.kind ?? 'regular';
      first = { closedSessions: sessions.filter(isOpen).map((s) => replaced(s, at)) };
      sessions = sessions.map((s) => (isOpen(s) ? replaced(s, at) : s));
    }
    // the small letters of a parent who went back to capitals wait in the store, untouched
    const before = progressMapOf(snapshot.progress.filter((p) => itemExists(ctx.index, p.id)));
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
      ...remembered({ attempts: snapshot.attempts, sessions }, today),
    });
  }
  const stored = running !== null;
  const others = sessions.filter(({ id }) => id !== state.id);
  const finished = [...others, sessionRecordOf(state, deps.now())];
  // another window can reset the progress or load a backup meanwhile: then nothing more is stored
  const commit = (changes: Changeset) =>
    deps.repository.commit({ ...changes, basedOn: snapshot.generation });
  return createHandle(ctx, deps, commit, state, stored, first, {
    prior: snapshot.attempts.filter((a) => a.sessionId === state.id),
    map: stored || !snapshot.settings.showMap ? null : adventureMap(ctx.index, state.progress),
    sticker: sessionStickers(others),
    lastToday: sessionForToday(today, finished, snapshot.settings) === 'doneForToday',
  });
}

/**
 * The progress with the letters the parent marked as known. What is no letter of the program is left
 * out: an old or a damaged backup must not stop every session.
 */
export function withKnownLetters(
  ctx: Pick<EngineContext, 'index' | 'params'>,
  progress: ProgressMap,
  settings: EngineSettings,
  today: LocalDate,
): ProgressMap {
  const { letters, smallLetters } = ctx.index;
  const known = settings.knownLetters.filter(
    (id) => letters.has(id as LetterId) || smallLetters.has(id as SmallId),
  );
  return applyKnownLetters(progress, known, today, ctx.params);
}

export interface Album {
  /** Stickers for sessions: the first n of the list (src/content/stickers.ts). */
  stickers: number;
  /** Letters with a sticker, in the order they were earned. */
  letters: readonly StickerLetter[];
  /** Letters of the whole program: the free places in the album. */
  totalLetters: number;
}

/** The sticker album, derived from the stored sessions and progress. */
export async function loadAlbum(deps: RunnerDeps): Promise<Album> {
  const snapshot = await snapshotFor(deps, deps.today());
  const { index } = deps.ctx;
  const progress = progressMapOf(snapshot.progress);
  return {
    stickers: sessionStickers(snapshot.sessions),
    letters: letterStickers(index, progress).flatMap((id): StickerLetter[] => {
      const letter = index.letters.get(id);
      return letter === undefined ? [] : [{ letter, small: smallOnSticker(index, progress, id) }];
    }),
    totalLetters: index.content.letters.length,
  };
}

/**
 * The prize for a mastered letter or small letter: the sticker, and what the voice says. A capital that
 * comes in the same reward as its small letter is shown alone first: „M”, then „M m”.
 */
function prizeOf(
  { index }: EngineContext,
  progress: ProgressMap,
  id: LetterId | SmallId,
  reward: readonly ItemId[],
): LetterPrize[] {
  if (isSmallId(id)) {
    const small = index.smallLetters.get(id);
    if (small === undefined) return [];
    const letter = capitalOf(small, index);
    return [{ letter, small: small.glyph, prompt: smallPrizePrompt(small, index) }];
  }
  const letter = index.letters.get(id);
  if (letter === undefined) return [];
  const next = smallOf(index, id);
  const both = next === undefined || !reward.includes(next.id);
  const small = both ? smallOnSticker(index, progress, id) : null;
  return [{ letter, small, prompt: letterPrizePrompt(letter, index) }];
}

/** What the opening of a session finds out about it once. */
interface Opened extends Pick<SessionHandle, 'map' | 'lastToday'> {
  /** Errors already made in the pending task before the session was interrupted. */
  prior: readonly AttemptLog[];
  sticker: number;
}

function createHandle(
  ctx: EngineContext,
  deps: RunnerDeps,
  commit: Repository['commit'],
  initial: SessionState,
  initiallyStored: boolean,
  first: Changeset,
  { prior, map, sticker, lastToday }: Opened,
) {
  let state = initial;
  let stored = initiallyStored;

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
    lastToday,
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
      const total = sessionDots(ctx, state);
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
    sticker: () => sticker,
    newLetters: () => {
      const ids = newLetterIds();
      return ids.flatMap((id) => prizeOf(ctx, state.progress, id, ids));
    },
    async finish() {
      if (!stored) return;
      const record = sessionRecordOf(state, deps.now());
      // a small letter that waits for its capital (unannounced) is not named yet
      const others = record.mastered.filter((id) => !isSmallId(id));
      const mastered = [...new Set([...others, ...newLetterIds()])];
      await commit({ session: { ...record, mastered }, sessionState: null });
    },
  };
  return handle;
}
