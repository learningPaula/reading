import type { IDBPDatabase } from 'idb';
import type { LocalDate } from '../content/types';
import { isConnectionError, openAppDb, StorageOutdatedError, type OpenAppDbOptions } from './db';
import type { AppDb } from './schema';
import {
  errorName,
  isArrayBuffer,
  normalizeSettings,
  type Changeset,
  type DbStatus,
  type RecordingKey,
  type RecordingRecord,
  type Repository,
  type StoredSnapshot,
} from './types';

type Db = IDBPDatabase<AppDb>;

export type IdbRepositoryOptions = Omit<OpenAppDbOptions, 'onBlocked'>;

/** Stores that loadSnapshot reads and commit writes. */
const SNAPSHOT_STORES = ['progress', 'attempts', 'sessions', 'settings', 'sessionState'] as const;

/**
 * The IndexedDB repository. Reliability rules (CLAUDE.md):
 * - every call goes through one queue, so writes land in call order;
 * - a lost connection (InvalidStateError, UnknownError) is closed, reopened once and the call is
 *   retried once; anything else, or a second failure, is reported;
 * - `versionchange` (a newer app version elsewhere) closes the connection: status "outdated".
 */
export function createIdbRepository(options: IdbRepositoryOptions = {}): Repository {
  let status: DbStatus = { kind: 'opening' };
  const listeners = new Set<() => void>();
  let current: Db | null = null;
  let opening: Promise<Db> | null = null;
  let outdated = false;
  let queue: Promise<unknown> = Promise.resolve();

  function setStatus(next: DbStatus): void {
    status = next;
    for (const listener of listeners) listener();
  }

  function forget(db: Db): void {
    if (current === db) current = null;
    db.close();
  }

  function connect(): Promise<Db> {
    if (outdated) return Promise.reject(new StorageOutdatedError());
    if (current) return Promise.resolve(current);
    opening ??= openAppDb({
      ...options,
      onBlocked: () => {
        setStatus({ kind: 'blocked' });
      },
    })
      .then((db) => {
        // The browser closed the connection (storage cleared, WebKit "server lost"): reopen
        // on the next call.
        db.addEventListener('close', () => {
          if (current === db) current = null;
        });
        db.addEventListener('versionchange', () => {
          outdated = true;
          forget(db);
          setStatus({ kind: 'outdated' });
        });
        current = db;
        setStatus({ kind: 'open', version: db.version });
        return db;
      })
      .catch((error: unknown) => {
        if (errorName(error) === 'VersionError') {
          // This build is older than the database: a newer version of the app is installed.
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

  async function run<T>(op: (db: Db) => Promise<T>): Promise<T> {
    const db = await connect();
    try {
      return await op(db);
    } catch (error) {
      if (outdated || !isConnectionError(error)) throw error;
      forget(db);
      return op(await connect());
    }
  }

  function enqueue<T>(op: (db: Db) => Promise<T>): Promise<T> {
    const result = queue.then(
      () => run(op),
      () => run(op),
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
        const [progress, attempts, sessions, settings, sessionState] = await Promise.all([
          tx.objectStore('progress').getAll(),
          tx.objectStore('attempts').index('byDate').getAll(IDBKeyRange.lowerBound(from)),
          tx.objectStore('sessions').getAll(),
          tx.objectStore('settings').get('settings'),
          tx.objectStore('sessionState').get('current'),
          tx.done,
        ]);
        return {
          progress,
          attempts,
          sessions,
          settings: normalizeSettings(settings),
          sessionState: sessionState ?? null,
        };
      });
    },

    commit(changes: Changeset) {
      return enqueue(async (db) => {
        const tx = db.transaction(SNAPSHOT_STORES, 'readwrite');
        const writes: Promise<unknown>[] = [];
        try {
          for (const item of changes.progress ?? []) {
            writes.push(tx.objectStore('progress').put(item));
          }
          for (const attempt of changes.attempts ?? []) {
            writes.push(tx.objectStore('attempts').put(attempt));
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
      });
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
      return enqueue(async (db) => {
        await db.put('recordings', record);
      });
    },

    deleteRecording(key: RecordingKey) {
      return enqueue((db) => db.delete('recordings', key));
    },

    listRecordingKeys() {
      return enqueue((db) => db.getAllKeys('recordings'));
    },

    getMeta() {
      return enqueue((db) => db.get('meta', 'meta'));
    },

    resetProgress() {
      return enqueue(async (db) => {
        const tx = db.transaction(
          ['progress', 'attempts', 'sessions', 'sessionState'],
          'readwrite',
        );
        await Promise.all([
          tx.objectStore('progress').clear(),
          tx.objectStore('attempts').clear(),
          tx.objectStore('sessions').clear(),
          tx.objectStore('sessionState').clear(),
          tx.done,
        ]);
      });
    },

    close() {
      if (current) forget(current);
    },
  };
}
