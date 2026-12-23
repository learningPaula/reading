import type { IDBPDatabase, IDBPObjectStore, StoreNames } from 'idb';
import type { PersonalWord } from '../content/personalWords';
import type { EpochMs, LocalDate, WordId } from '../content/types';
import {
  isConnectionError,
  openAppDbWithMeta,
  StorageLostError,
  StorageOutdatedError,
  type OpenAppDbOptions,
} from './db';
import type { AppDb } from './schema';
import {
  compareWords,
  errorName,
  hasBytes,
  holdsBytes,
  isArrayBuffer,
  normalizeSettings,
  StorageReplacedError,
  type Changeset,
  type DbStatus,
  type RecordingKey,
  type RecordingRecord,
  type Repository,
  type StoredDump,
  type StoredSnapshot,
} from './types';

type Db = IDBPDatabase<AppDb>;

export type IdbRepositoryOptions = Omit<
  OpenAppDbOptions,
  'onBlocked' | 'onVersionChange' | 'onClose'
>;

/** Stores that loadSnapshot reads and commit writes (meta: only reset and import write it). */
const SNAPSHOT_STORES = [
  'progress',
  'attempts',
  'sessions',
  'settings',
  'sessionState',
  'meta',
] as const;

/** What the parent made: a reset leaves it, an import adds to it. */
const KEPT_STORES = ['recordings', 'personalWords'] as const;

/** Refused changes (a record that cannot be stored, an old progress): the database is fine. */
const REFUSALS: ReadonlySet<string> = new Set([
  'DataError',
  'DataCloneError',
  'StorageReplacedError',
]);

/**
 * Marks the progress in this readwrite transaction as another one: a session that runs on the old
 * one in another window can store nothing more (Changeset.basedOn).
 */
async function nextGeneration(
  meta: Pick<IDBPObjectStore<AppDb, StoreNames<AppDb>[], 'meta', 'readwrite'>, 'get' | 'put'>,
): Promise<void> {
  const record = await meta.get('meta');
  if (record) await meta.put({ ...record, generation: (record.generation ?? 0) + 1 }, 'meta');
}

/**
 * A copy made now, for a write that runs later in the queue: it stores what the caller passed,
 * even if the caller changes its objects meanwhile. A value that cannot be cloned
 * (DataCloneError) fails the write when it runs.
 */
function copyNow<T>(value: T): () => T {
  try {
    const copy = structuredClone(value);
    return () => copy;
  } catch (error) {
    return () => {
      throw error;
    };
  }
}

/**
 * The IndexedDB repository. Reliability rules (CLAUDE.md):
 * - every call goes through one queue, so writes land in call order;
 * - a lost connection (InvalidStateError, UnknownError) is closed, reopened once and the call is
 *   retried once; anything else, or a second failure, is reported;
 * - `versionchange` (a newer app version elsewhere) closes the connection: status "outdated";
 * - a database deleted while the page is open (site data cleared) is not used again when it comes
 *   back empty: every call fails with StorageLostError until the app restarts;
 * - a call that fails because of the database (QuotaExceededError, a lost connection after the
 *   retry; not a change it refuses) sets the status "unavailable" with the error's name, and
 *   a call that works sets "open" again, except a read while the last write failed (progress is
 *   still not saved).
 */
export function createIdbRepository(options: IdbRepositoryOptions = {}): Repository {
  let status: DbStatus = { kind: 'opening' };
  const listeners = new Set<() => void>();
  let current: Db | null = null;
  let opening: Promise<Db> | null = null;
  let outdated = false;
  /** meta.createdAt of the database this page opened first: one created after it is another. */
  let createdAt: EpochMs | null = null;
  let lost = false;
  let lastWriteFailed = false;
  let queue: Promise<unknown> = Promise.resolve();

  function setStatus(next: DbStatus): void {
    // the same object until the status changes (useSyncExternalStore)
    if (JSON.stringify(next) === JSON.stringify(status)) return;
    status = next;
    for (const listener of listeners) listener();
  }

  function forget(db: Db): void {
    if (current === db) current = null;
    db.close();
  }

  function connect(): Promise<Db> {
    if (outdated) return Promise.reject(new StorageOutdatedError());
    if (lost) return Promise.reject(new StorageLostError());
    if (current) return Promise.resolve(current);
    opening ??= openAppDbWithMeta({
      ...options,
      onBlocked: () => {
        setStatus({ kind: 'blocked' });
      },
      onVersionChange: (db) => {
        outdated = true;
        forget(db);
        setStatus({ kind: 'outdated' });
      },
      // The browser closed the connection (storage cleared, WebKit "server lost"): reopen on
      // the next call.
      onClose: (db) => {
        if (current === db) current = null;
      },
    })
      .then(({ db, meta, created }) => {
        // a newer version asked for the database while openAppDb checked it: already closed
        if (outdated) throw new StorageOutdatedError();
        if (createdAt !== null && (created || meta.createdAt !== createdAt)) {
          // Deleted under the page (site data cleared) and created again, empty: the next changes
          // alone would make a partial progress (a syllable without its letters).
          lost = true;
          db.close();
          throw new StorageLostError();
        }
        createdAt = meta.createdAt;
        current = db;
        if (!lastWriteFailed) setStatus({ kind: 'open', version: db.version });
        return db;
      })
      .catch((error: unknown) => {
        if (outdated || errorName(error) === 'VersionError') {
          // A newer version of the app took the database, or (VersionError) this build is older
          // than the database: a newer version is installed.
          outdated = true;
          setStatus({ kind: 'outdated' });
        } else {
          setStatus({ kind: 'unavailable', error: errorName(error) });
        }
        throw error;
      })
      .finally(() => {
        opening = null;
      });
    return opening;
  }

  async function attempt<T>(op: (db: Db) => Promise<T>): Promise<{ db: Db; result: T }> {
    const db = await connect();
    try {
      return { db, result: await op(db) };
    } catch (error) {
      if (outdated || !isConnectionError(error)) throw error;
      forget(db);
      const again = await connect();
      return { db: again, result: await op(again) };
    }
  }

  async function run<T>(op: (db: Db) => Promise<T>, write: boolean): Promise<T> {
    try {
      const { db, result } = await attempt(op);
      if (write) lastWriteFailed = false;
      if (!outdated && !lastWriteFailed) setStatus({ kind: 'open', version: db.version });
      return result;
    } catch (error) {
      const name = errorName(error);
      if (!outdated && !REFUSALS.has(name)) {
        if (write) lastWriteFailed = true;
        setStatus({ kind: 'unavailable', error: name });
      }
      throw error;
    }
  }

  /** Runs `op` after every earlier call; `write`: the call changes stored data. */
  function enqueue<T>(op: (db: Db) => Promise<T>, write = false): Promise<T> {
    const result = queue.then(
      () => run(op, write),
      () => run(op, write),
    );
    queue = result.catch(() => undefined);
    return result;
  }

  return {
    getStatus: () => status,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    open() {
      return enqueue(() => Promise.resolve()).then(
        () => status,
        () => status,
      );
    },

    loadSnapshot(from: LocalDate) {
      return enqueue(async (db): Promise<StoredSnapshot> => {
        const tx = db.transaction(SNAPSHOT_STORES, 'readonly');
        // Every request is issued before the first await (CLAUDE.md: transactions).
        const [progress, attempts, sessions, settings, sessionState, meta] = await Promise.all([
          tx.objectStore('progress').getAll(),
          tx.objectStore('attempts').index('byDate').getAll(IDBKeyRange.lowerBound(from)),
          tx.objectStore('sessions').getAll(),
          tx.objectStore('settings').get('settings'),
          tx.objectStore('sessionState').get('current'),
          tx.objectStore('meta').get('meta'),
          tx.done,
        ]);
        return {
          progress,
          attempts,
          sessions,
          settings: normalizeSettings(settings),
          sessionState: sessionState ?? null,
          generation: meta?.generation ?? 0,
        };
      });
    },

    commit(changesNow: Changeset) {
      const copy = copyNow(changesNow);
      return enqueue(async (db) => {
        const changes = copy();
        const { basedOn } = changes;
        const tx = db.transaction(SNAPSHOT_STORES, 'readwrite');
        const writes: Promise<unknown>[] = [];
        if (basedOn !== undefined) {
          // Read in this transaction, so no other window can replace the progress in between. The
          // answer comes before any of the writes issued below is done: abort() undoes them all.
          const check = async () => {
            const meta = await tx.objectStore('meta').get('meta');
            if ((meta?.generation ?? 0) === basedOn) return;
            tx.abort();
            throw new StorageReplacedError();
          };
          writes.push(check());
        }
        try {
          for (const item of changes.progress ?? []) {
            writes.push(tx.objectStore('progress').put(item));
          }
          for (const attempt of changes.attempts ?? []) {
            writes.push(tx.objectStore('attempts').put(attempt));
          }
          for (const closed of changes.closedSessions ?? []) {
            writes.push(tx.objectStore('sessions').put(closed));
          }
          if (changes.session) writes.push(tx.objectStore('sessions').put(changes.session));
          if (changes.settings) {
            writes.push(tx.objectStore('settings').put(changes.settings, 'settings'));
          }
          if (changes.sessionState === null) {
            writes.push(tx.objectStore('sessionState').delete('current'));
          } else if (changes.sessionState) {
            writes.push(tx.objectStore('sessionState').put(changes.sessionState, 'current'));
          }
        } catch (error) {
          // put() throws synchronously for a record it cannot store (DataError: no key,
          // DataCloneError). That does not abort the transaction: without abort() the records
          // issued before it would be committed.
          tx.abort();
          await Promise.allSettled([...writes, tx.done]);
          throw error;
        }
        await Promise.all([...writes, tx.done]);
      }, true);
    },

    getRecording(key: RecordingKey) {
      return enqueue((db) => db.get('recordings', key));
    },

    putRecording(record: RecordingRecord) {
      if (!isArrayBuffer(record.bytes)) {
        return Promise.reject(
          new TypeError('Recording bytes must be an ArrayBuffer (never a Blob: WebKit 235687)'),
        );
      }
      const copy = copyNow(record);
      return enqueue(async (db) => {
        await db.put('recordings', copy());
      }, true);
    },

    deleteRecording(key: RecordingKey) {
      return enqueue((db) => db.delete('recordings', key), true);
    },

    listRecordingKeys() {
      return enqueue((db) => db.getAllKeys('recordings'));
    },

    listWords() {
      return enqueue(async (db) => (await db.getAll('personalWords')).sort(compareWords));
    },

    putWord(word: PersonalWord) {
      if (!hasBytes(word)) {
        return Promise.reject(new TypeError('Photo bytes must be an ArrayBuffer (never a Blob)'));
      }
      const copy = copyNow(word);
      return enqueue(async (db) => {
        await db.put('personalWords', copy());
      }, true);
    },

    deleteWord(id: WordId, recordings: readonly RecordingKey[]) {
      const keys = [...recordings];
      return enqueue(async (db) => {
        const tx = db.transaction(['personalWords', 'recordings'], 'readwrite');
        await Promise.all([
          tx.objectStore('personalWords').delete(id),
          ...keys.map((key) => tx.objectStore('recordings').delete(key)),
          tx.done,
        ]);
      }, true);
    },

    getMeta() {
      return enqueue((db) => db.get('meta', 'meta'));
    },

    resetProgress() {
      return enqueue(async (db) => {
        const tx = db.transaction(
          ['progress', 'attempts', 'sessions', 'sessionState', 'meta'],
          'readwrite',
        );
        await Promise.all([
          nextGeneration(tx.objectStore('meta')),
          tx.objectStore('progress').clear(),
          tx.objectStore('attempts').clear(),
          tx.objectStore('sessions').clear(),
          tx.objectStore('sessionState').clear(),
          tx.done,
        ]);
      }, true);
    },

    exportAll() {
      return enqueue(async (db): Promise<StoredDump> => {
        const tx = db.transaction([...SNAPSHOT_STORES, ...KEPT_STORES], 'readonly');
        const [progress, attempts, sessions, settings, sessionState, recordings, words] =
          await Promise.all([
            tx.objectStore('progress').getAll(),
            tx.objectStore('attempts').index('byDate').getAll(),
            tx.objectStore('sessions').getAll(),
            tx.objectStore('settings').get('settings'),
            tx.objectStore('sessionState').get('current'),
            tx.objectStore('recordings').getAll(),
            tx.objectStore('personalWords').getAll(),
            tx.done,
          ]);
        return {
          progress,
          attempts,
          sessions,
          settings: normalizeSettings(settings),
          sessionState: sessionState ?? null,
          recordings,
          personalWords: words.sort(compareWords),
        };
      });
    },

    importAll(dumpNow: StoredDump) {
      if (!holdsBytes(dumpNow)) {
        return Promise.reject(new TypeError('Recording bytes must be an ArrayBuffer'));
      }
      const copy = copyNow(dumpNow);
      return enqueue(async (db) => {
        const dump = copy();
        const tx = db.transaction([...SNAPSHOT_STORES, ...KEPT_STORES], 'readwrite');
        const writes: Promise<unknown>[] = [];
        try {
          // Every request before the first await (CLAUDE.md: transactions); requests on one
          // store run in order, so each clear() lands before the puts that follow it.
          writes.push(nextGeneration(tx.objectStore('meta')));
          for (const store of ['progress', 'attempts', 'sessions', 'sessionState'] as const) {
            writes.push(tx.objectStore(store).clear());
          }
          for (const item of dump.progress) writes.push(tx.objectStore('progress').put(item));
          for (const a of dump.attempts) writes.push(tx.objectStore('attempts').put(a));
          for (const session of dump.sessions) writes.push(tx.objectStore('sessions').put(session));
          writes.push(tx.objectStore('settings').put(dump.settings, 'settings'));
          if (dump.sessionState !== null) {
            writes.push(tx.objectStore('sessionState').put(dump.sessionState, 'current'));
          }
          for (const r of dump.recordings) writes.push(tx.objectStore('recordings').put(r));
          for (const w of dump.personalWords) writes.push(tx.objectStore('personalWords').put(w));
        } catch (error) {
          tx.abort();
          await Promise.allSettled([...writes, tx.done]);
          throw error;
        }
        await Promise.all([...writes, tx.done]);
      }, true);
    },

    close() {
      if (current) forget(current);
    },
  };
}
