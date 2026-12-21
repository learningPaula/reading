/**
 * Glue between the engine (pure) and the repository: which session today, start or resume it,
 * plan the next task, store every answer, close the session when the reward was shown (G25).
 * Time, day and seed are injected, so tests run it on the memory repository.
 */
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
import type {
  AttemptLog,
  EngineContext,
  EngineEvent,
  ItemId,
  LocalDate,
  SessionEndReason,
  SessionKind,
  SessionRecord,
  SessionState,
  Task,
  TaskResult,
} from '../engine/types';
import { progressMapOf, type Repository, type StoredSnapshot } from '../storage/types';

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

export interface SessionHandle {
  readonly id: string;
  readonly kind: SessionKind;
  readonly date: LocalDate;
  /** Active time stored with the session (the clock counts on from it, G25). */
  readonly activeMs: number;
  /** Plans (or returns again) the next task; stores the session once it has a task. */
  next(activeMs: number): Promise<NextStep>;
  /** Stores an error at once, so that interrupting the task does not erase it. */
  logAttempt(attempt: AttemptLog): Promise<void>;
  /** Stores at once that the pending task got a hint (same reason). */
  logHint(): Promise<void>;
  /** Applies and stores the answer of the pending task; returns the engine's events. */
  answer(result: TaskResult): Promise<readonly EngineEvent[]>;
  /** Items mastered in this session (letter stickers on the reward screen). */
  mastered(): readonly ItemId[];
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

/** A stored running session that can go on: not ended (canResume) or ended but not closed yet. */
function resumable(ctx: EngineContext, state: SessionState | null, today: LocalDate) {
  if (state === null) return false;
  if (state.version === 1 && state.date === today && state.end !== null) return true;
  return canResume(ctx, state, today);
}

/** The stored record of an abandoned session, closed now so that it no longer blocks a resume. */
function closed(record: SessionRecord, at: number): SessionRecord {
  return { ...record, endedAt: at, endReason: record.endReason ?? 'noMaterial' };
}

/**
 * Opens today's session: resumes the stored one, or starts a new one. Returns null when today is
 * done. An unfinished session that cannot be resumed (another day's state, changed content) is
 * replaced by a new one of the same kind; it is closed in the transaction that first stores the new
 * one, so an app closed in between does not lose the day.
 */
export async function openSession(deps: RunnerDeps): Promise<SessionHandle | null> {
  const { ctx } = deps;
  const today = deps.today();
  const snapshot = await snapshotFor(deps, today);
  const which = sessionForToday(today, snapshot.sessions, snapshot.settings);
  if (which === 'doneForToday') return null;

  let state: SessionState;
  let stored: boolean;
  let closing: SessionRecord[] = [];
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
      closing = open.map((r) => closed(r, at));
      for (const r of closing) sessions[sessions.findIndex((s) => s.id === r.id)] = r;
    }
    const n = sessions.filter((s) => s.date === today).length + 1;
    state = startSession(ctx, {
      id: `${today}#${String(n)}`,
      kind,
      today,
      now: deps.now(),
      seed: deps.seed(),
      length: snapshot.settings.sessionLength,
      progress: progressMapOf(snapshot.progress),
      attempts: snapshot.attempts,
      sessions,
    });
    stored = false;
  }
  const prior = snapshot.attempts.filter((a) => a.sessionId === state.id);
  return createHandle(deps, state, stored, closing, prior);
}

function createHandle(
  deps: RunnerDeps,
  initial: SessionState,
  initiallyStored: boolean,
  closing: readonly SessionRecord[],
  prior: readonly AttemptLog[],
) {
  const { ctx, repository } = deps;
  let state = initial;
  let stored = initiallyStored;
  const total = ctx.params.session.length[state.length];

  /** Stores the session as it is now; the first time together with the sessions it replaces. */
  const store = async () => {
    await repository.commit({
      ...(stored ? {} : { closedSessions: closing }),
      session: sessionRecordOf(state, null),
      sessionState: state,
    });
    stored = true;
  };

  const handle: SessionHandle = {
    id: state.id,
    kind: state.kind,
    date: state.date,
    activeMs: state.activeMs,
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
    logAttempt: (attempt) => repository.commit({ attempts: [attempt] }),
    async logHint() {
      const changed = hintGiven(state);
      if (changed === state) return;
      state = changed;
      await repository.commit({ sessionState: state });
    },
    async answer(result) {
      const answered = answerTask(ctx, state, result);
      state = answered.state;
      await repository.commit({
        progress: answered.changed,
        attempts: answered.logged,
        session: sessionRecordOf(state, null),
        sessionState: state,
      });
      return answered.events;
    },
    mastered: () => state.masteredInSession,
    async finish() {
      if (!stored) return;
      await repository.commit({ session: sessionRecordOf(state, deps.now()), sessionState: null });
    },
  };
  return handle;
}
