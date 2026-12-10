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
import { errorName } from './types';

export interface OpenAppDbOptions {
  name?: string;
  /** Defaults to the newest version; tests open older versions to build fixtures. */
  version?: number;
  migrations?: readonly Migration[];
  now?: () => EpochMs;
  /** An older connection (another window of the app) keeps this upgrade waiting. */
  onBlocked?: () => void;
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

/** InvalidStateError: connection closed or closing. UnknownError: WebKit "server lost". */
export function isConnectionError(error: unknown): boolean {
  const name = errorName(error);
  return name === 'InvalidStateError' || name === 'UnknownError';
}

/**
 * Opens the database and runs the pending migrations in the upgrade transaction. A failing step
 * aborts that transaction, so the database keeps its old version and data, and the step's own
 * error is thrown.
 */
export async function openAppDb(options: OpenAppDbOptions = {}): Promise<IDBPDatabase<AppDb>> {
  const steps = options.migrations ?? defaultMigrations;
  const version = options.version ?? steps.length;
  const now = options.now ?? Date.now;
  const upgrade: { done: Promise<void>; failed: boolean; error: unknown } = {
    done: Promise.resolve(),
    failed: false,
    error: undefined,
  };
  let db: IDBPDatabase<AppDb>;
  try {
    db = await openDB<AppDb>(options.name ?? DB_NAME, version, {
      // Synchronous on purpose: an async callback here fails no-misused-promises, and the
      // steps' promise is kept in `upgrade` instead.
      upgrade(database, oldVersion, newVersion, transaction) {
        // idb creates a `done` promise for every transaction; after an abort nobody awaits it.
        transaction.done.catch(() => undefined);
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
    throw upgrade.failed ? upgrade.error : error;
  }
  // A step that awaited non-IndexedDB work let the transaction commit before it failed: the
  // database is at the new version, but the step did not finish. Never hand out that connection.
  await upgrade.done;
  if (upgrade.failed) {
    db.close();
    throw upgrade.error;
  }
  // runMigrations writes meta last, in the same transaction as the steps: a mismatch means an
  // earlier upgrade committed without finishing.
  const meta = await db.get('meta', 'meta');
  if (meta?.schemaVersion !== db.version) {
    db.close();
    throw new StorageIncompleteError(db.version, meta?.schemaVersion ?? null);
  }
  return db;
}
