import type { PersonalWord } from '../content/personalWords';
import type { ItemId, LocalDate, SessionId, WordId } from '../content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../engine/types';
import { SCHEMA_VERSION } from './migrations';
import {
  compareAttempts,
  compareStrings,
  compareWords,
  hasBytes,
  holdsBytes,
  isArrayBuffer,
  normalizeSettings,
  StorageReplacedError,
  type Changeset,
  type DbStatus,
  type MetaRecord,
  type RecordingKey,
  type RecordingRecord,
  type Repository,
  type Settings,
  type StoredDump,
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
  generation: number;
}

function emptyStoredState(): StoredState {
  return {
    progress: new Map(),
    attempts: new Map(),
    sessions: new Map(),
    settings: undefined,
    sessionState: null,
    generation: 0,
  };
}

function attemptKey(attempt: AttemptLog): string {
  return `${attempt.sessionId}|${String(attempt.taskIndex)}|${String(attempt.attemptNo)}`;
}

/**
 * IndexedDB refuses a record whose key is not valid (DataError): the keys of these stores are
 * strings and numbers, and NaN is no key.
 */
function refuseInvalidKeys(keys: readonly unknown[]): void {
  const valid = (key: unknown) =>
    typeof key === 'string' || (typeof key === 'number' && !Number.isNaN(key));
  if (!keys.every(valid)) throw new DOMException('A record has no valid key', 'DataError');
}

/** The keys of the records a changeset writes (the key paths of their stores). */
function keysOf(changes: Changeset): unknown[] {
  return [
    ...(changes.progress ?? []).map((item) => item.id),
    ...(changes.attempts ?? []).flatMap((a) => [a.sessionId, a.taskIndex, a.attemptNo]),
    ...(changes.closedSessions ?? []).map((session) => session.id),
    ...(changes.session ? [changes.session.id] : []),
  ];
}

/**
 * Writes the changeset into `state` with the semantics of Repository.commit: put per key (the
 * last write wins), `sessionState: null` deletes, a missing field changes nothing. In place, so a
 * commit costs O(changes) however long the attempt log is.
 */
function writeChangeset(state: StoredState, changes: Changeset): void {
  for (const item of changes.progress ?? []) state.progress.set(item.id, item);
  for (const attempt of changes.attempts ?? []) state.attempts.set(attemptKey(attempt), attempt);
  for (const closed of changes.closedSessions ?? []) state.sessions.set(closed.id, closed);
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
    generation: state.generation,
  };
}

const OPEN: DbStatus = { kind: 'open', version: SCHEMA_VERSION };

/**
 * In-memory Repository with the IndexedDB repository's behaviour: copies in (when called) and
 * out, the same read order, Blob refused, and what IndexedDB refuses (a record without a valid
 * key, DataError; one it cannot clone, DataCloneError) refused as a rejected promise, with nothing
 * stored. For React tests and the 30-day simulation.
 */
export function createMemoryRepository(): Repository {
  const state = emptyStoredState();
  const recordings = new Map<RecordingKey, RecordingRecord>();
  const words = new Map<WordId, PersonalWord>();
  const meta: MetaRecord = { schemaVersion: SCHEMA_VERSION, createdAt: 0, migratedAt: 0 };
  return {
    getStatus: () => OPEN,
    subscribe: () => () => undefined,
    open: () => Promise.resolve(OPEN),
    loadSnapshot: (from) => Promise.resolve(structuredClone(snapshotOf(state, from))),
    commit(changes) {
      // an error in the executor rejects the promise, as in IndexedDB, instead of throwing
      return new Promise<void>((resolve) => {
        const copy = structuredClone(changes);
        refuseInvalidKeys(keysOf(copy));
        if (copy.basedOn !== undefined && copy.basedOn !== state.generation) {
          throw new StorageReplacedError();
        }
        writeChangeset(state, copy);
        resolve();
      });
    },
    getRecording: (key) => Promise.resolve(structuredClone(recordings.get(key))),
    putRecording(record) {
      if (!isArrayBuffer(record.bytes)) {
        return Promise.reject(new TypeError('Recording bytes must be an ArrayBuffer'));
      }
      return new Promise<void>((resolve) => {
        const copy = structuredClone(record);
        refuseInvalidKeys([copy.key]);
        recordings.set(copy.key, copy);
        resolve();
      });
    },
    deleteRecording(key) {
      recordings.delete(key);
      return Promise.resolve();
    },
    listRecordingKeys: () => Promise.resolve([...recordings.keys()].sort(compareStrings)),
    listWords: () => Promise.resolve(structuredClone([...words.values()].sort(compareWords))),
    putWord(word) {
      if (!hasBytes(word)) {
        return Promise.reject(new TypeError('Photo bytes must be an ArrayBuffer'));
      }
      return new Promise<void>((resolve) => {
        const copy = structuredClone(word);
        refuseInvalidKeys([copy.id]);
        words.set(copy.id, copy);
        resolve();
      });
    },
    deleteWord(id, keys) {
      words.delete(id);
      for (const key of keys) recordings.delete(key);
      return Promise.resolve();
    },
    getMeta: () => Promise.resolve({ ...meta }),
    resetProgress() {
      state.progress.clear();
      state.attempts.clear();
      state.sessions.clear();
      state.sessionState = null;
      state.generation += 1;
      return Promise.resolve();
    },
    exportAll() {
      const { progress, attempts, sessions, settings, sessionState } = snapshotOf(state, '');
      return Promise.resolve(
        structuredClone({
          progress,
          attempts,
          sessions,
          settings,
          sessionState,
          recordings: [...recordings.values()].sort((a, b) => compareStrings(a.key, b.key)),
          personalWords: [...words.values()].sort(compareWords),
        }),
      );
    },
    importAll(dump: StoredDump) {
      if (!holdsBytes(dump)) {
        return Promise.reject(new TypeError('Recording bytes must be an ArrayBuffer'));
      }
      return new Promise<void>((resolve) => {
        const copy = structuredClone(dump);
        refuseInvalidKeys([
          ...keysOf({ progress: copy.progress, attempts: copy.attempts }),
          ...copy.sessions.map((s) => s.id),
          ...copy.recordings.map((r) => r.key),
          ...copy.personalWords.map((w) => w.id),
        ]);
        state.progress.clear();
        state.attempts.clear();
        state.sessions.clear();
        writeChangeset(state, {
          progress: copy.progress,
          attempts: copy.attempts,
          settings: copy.settings,
          sessionState: copy.sessionState,
        });
        for (const session of copy.sessions) state.sessions.set(session.id, session);
        for (const r of copy.recordings) recordings.set(r.key, r);
        for (const w of copy.personalWords) words.set(w.id, w);
        state.generation += 1;
        resolve();
      });
    },
    close: () => undefined,
  };
}
