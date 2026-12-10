import type { ItemId, LocalDate, SessionId } from '../content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../engine/types';
import { SCHEMA_VERSION } from './migrations';
import {
  compareAttempts,
  compareStrings,
  isArrayBuffer,
  normalizeSettings,
  type Changeset,
  type DbStatus,
  type MetaRecord,
  type RecordingKey,
  type RecordingRecord,
  type Repository,
  type Settings,
  type StoredSnapshot,
} from './types';

/** What the database holds, as plain data. */
interface StoredState {
  readonly progress: Map<ItemId, ItemProgress>;
  /** Keyed like the attempts store: `${sessionId}|${taskIndex}|${attemptNo}`. */
  readonly attempts: Map<string, AttemptLog>;
  readonly sessions: Map<SessionId, SessionRecord>;
  settings: Settings | undefined;
  sessionState: SessionState | null;
}

function emptyStoredState(): StoredState {
  return {
    progress: new Map(),
    attempts: new Map(),
    sessions: new Map(),
    settings: undefined,
    sessionState: null,
  };
}

function attemptKey(attempt: AttemptLog): string {
  return `${attempt.sessionId}|${String(attempt.taskIndex)}|${String(attempt.attemptNo)}`;
}

/**
 * Writes the changeset into `state` with the semantics of Repository.commit: put per key (the
 * last write wins), `sessionState: null` deletes, a missing field changes nothing. In place, so a
 * commit costs O(changes) however long the attempt log is.
 */
function writeChangeset(state: StoredState, changes: Changeset): void {
  for (const item of changes.progress ?? []) state.progress.set(item.id, item);
  for (const attempt of changes.attempts ?? []) state.attempts.set(attemptKey(attempt), attempt);
  if (changes.session) state.sessions.set(changes.session.id, changes.session);
  if (changes.settings) state.settings = changes.settings;
  if (changes.sessionState !== undefined) state.sessionState = changes.sessionState;
}

/** What loadSnapshot(from) returns for this state, in IndexedDB read order (not copied). */
function snapshotOf(state: StoredState, from: LocalDate): StoredSnapshot {
  return {
    progress: [...state.progress.values()].sort((a, b) => compareStrings(a.id, b.id)),
    attempts: [...state.attempts.values()].filter((a) => a.date >= from).sort(compareAttempts),
    sessions: [...state.sessions.values()].sort((a, b) => compareStrings(a.id, b.id)),
    settings: normalizeSettings(state.settings),
    sessionState: state.sessionState,
  };
}

const OPEN: DbStatus = { kind: 'open', version: SCHEMA_VERSION };

/**
 * In-memory Repository with the IndexedDB repository's behaviour: copies in and out, the same
 * read order, Blob refused. For React tests and the 30-day simulation.
 */
export function createMemoryRepository(): Repository {
  const state = emptyStoredState();
  const recordings = new Map<RecordingKey, RecordingRecord>();
  const meta: MetaRecord = { schemaVersion: SCHEMA_VERSION, createdAt: 0, migratedAt: 0 };
  return {
    getStatus: () => OPEN,
    subscribe: () => () => undefined,
    open: () => Promise.resolve(OPEN),
    loadSnapshot: (from) => Promise.resolve(structuredClone(snapshotOf(state, from))),
    commit(changes) {
      writeChangeset(state, structuredClone(changes));
      return Promise.resolve();
    },
    getRecording: (key) => Promise.resolve(structuredClone(recordings.get(key))),
    putRecording(record) {
      if (!isArrayBuffer(record.bytes)) {
        return Promise.reject(new TypeError('Recording bytes must be an ArrayBuffer'));
      }
      recordings.set(record.key, structuredClone(record));
      return Promise.resolve();
    },
    deleteRecording(key) {
      recordings.delete(key);
      return Promise.resolve();
    },
    listRecordingKeys: () => Promise.resolve([...recordings.keys()].sort(compareStrings)),
    getMeta: () => Promise.resolve({ ...meta }),
    resetProgress() {
      state.progress.clear();
      state.attempts.clear();
      state.sessions.clear();
      state.sessionState = null;
      return Promise.resolve();
    },
    close: () => undefined,
  };
}
