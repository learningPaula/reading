import { openDB, type IDBPDatabase } from 'idb';
import type { EpochMs } from '../content/types';
import {
  migrations as defaultMigrations,
  runMigrations,
  type AnyDb,
  type AnyUpgradeTx,
  type Migration,
} from './migrations';
import { DB_NAME, type AppDb } from './schema';
import { errorName, type MetaRecord } from './types';

export interface OpenAppDbOptions {
  name?: string;
  /** Defaults to the newest version; tests open older versions to build fixtures. */
  version?: number;
  migrations?: readonly Migration[];
  now?: () => EpochMs;
  /** An older connection (another window of the app) keeps this upgrade waiting. */
  onBlocked?: () => void;
  /**
   * A newer version elsewhere asks this connection to close (`versionchange`, fired once). Like
   * onClose, attached as soon as the connection opens, so an event during the checks below counts.
   */
  onVersionChange?: (db: IDBPDatabase<AppDb>) => void;
  /** The browser closed the connection (storage cleared, WebKit "server lost"). */
  onClose?: (db: IDBPDatabase<AppDb>) => void;
}

/** The database is at a version whose migration did not finish. Never retried. */
export class StorageIncompleteError extends Error {
  override readonly name = 'StorageIncompleteError';
  constructor(version: number, schemaVersion: number | null) {
    super(`Database version ${version}, migrations finished only up to ${String(schemaVersion)}`);
  }
}

/** A newer version of the app upgraded the database: this page must reload. */
export class StorageOutdatedError extends Error {
  override readonly name = 'StorageOutdatedError';
  constructor() {
    super('A newer version of the app upgraded the database; reload this page.');
  }
}

/**
 * The database was deleted while the app ran (site data cleared) and created again, empty. Never
 * retried: progress written into it now would be partial, so the app must restart.
 */
export class StorageLostError extends Error {
  override readonly name = 'StorageLostError';
  constructor() {
    super('The database was deleted while the app was running; restart the app.');
  }
}

/** InvalidStateError: connection closed or closing. UnknownError: WebKit "server lost". */
export function isConnectionError(error: unknown): boolean {
  const name = errorName(error);
  return name === 'InvalidStateError' || name === 'UnknownError';
}

/**
 * Opens the database and runs the pending migrations in the upgrade transaction. A failing step
 * aborts that transaction, so the database keeps its old version and data, and the step's own
 * error is thrown. An upgrade transaction that aborts with its own error (for example
 * QuotaExceededError from a full disk) throws that error: the open request reports every aborted
 * upgrade as AbortError, which hides the cause.
 */
export async function openAppDb(options: OpenAppDbOptions = {}): Promise<IDBPDatabase<AppDb>> {
  return (await openAppDbWithMeta(options)).db;
}

/**
 * openAppDb, with what tells the database from one deleted and created again: the meta record it
 * checked (meta.createdAt) and whether this call created the database (`created`).
 */
export async function openAppDbWithMeta(
  options: OpenAppDbOptions = {},
): Promise<{ db: IDBPDatabase<AppDb>; meta: MetaRecord; created: boolean }> {
  const steps = options.migrations ?? defaultMigrations;
  const version = options.version ?? steps.length;
  const now = options.now ?? Date.now;
  const upgrade: {
    done: Promise<void>;
    created: boolean;
    failed: boolean;
    error: unknown;
    aborted: unknown;
  } = { done: Promise.resolve(), created: false, failed: false, error: undefined, aborted: null };
  let db: IDBPDatabase<AppDb>;
  try {
    db = await openDB<AppDb>(options.name ?? DB_NAME, version, {
      // Synchronous on purpose: an async callback here fails no-misused-promises, and the
      // steps' promise is kept in `upgrade` instead.
      upgrade(database, oldVersion, newVersion, transaction) {
        upgrade.created = oldVersion === 0;
        // idb creates a `done` promise for every transaction; after an abort nobody awaits it.
        transaction.done.catch(() => undefined);
        transaction.addEventListener('abort', () => {
          upgrade.aborted = transaction.error;
        });
        upgrade.done = runMigrations(
          database as unknown as AnyDb,
          transaction as unknown as AnyUpgradeTx,
          oldVersion,
          newVersion ?? version,
          { now: now() },
          steps,
        ).catch((error: unknown) => {
          upgrade.failed = true;
          upgrade.error = error;
          try {
            transaction.abort();
          } catch {
            // The transaction has already finished: handled after openDB below.
          }
        });
      },
      blocked() {
        options.onBlocked?.();
      },
    });
  } catch (error) {
    // The first cause that is not an AbortError: the step's error, then the transaction's.
    const causes = [upgrade.failed ? upgrade.error : null, upgrade.aborted];
    throw causes.find((cause) => cause !== null && errorName(cause) !== 'AbortError') ?? error;
  }
  // Attached before the first await below, so an event while the checks run is not missed.
  const { onVersionChange, onClose } = options;
  if (onVersionChange) {
    db.addEventListener('versionchange', () => {
      onVersionChange(db);
    });
  }
  if (onClose) {
    db.addEventListener('close', () => {
      onClose(db);
    });
  }
  try {
    // A step that awaited non-IndexedDB work let the transaction commit before it failed: the
    // database is at the new version, but the step did not finish. Never hand out that connection.
    await upgrade.done;
    if (upgrade.failed) throw upgrade.error;
    // runMigrations writes meta last, in the same transaction as the steps: a mismatch means an
    // earlier upgrade committed without finishing.
    const meta = await db.get('meta', 'meta');
    if (meta?.schemaVersion !== db.version) {
      throw new StorageIncompleteError(db.version, meta?.schemaVersion ?? null);
    }
    return { db, meta, created: upgrade.created };
  } catch (error) {
    // A connection that is not handed out is closed: open, it would keep a newer version waiting.
    db.close();
    throw error;
  }
}
