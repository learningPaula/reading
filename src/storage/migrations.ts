import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { EpochMs } from '../content/types';
import type { AppDb, AppDbV1, AppDbV2 } from './schema';
import type { MetaRecord } from './types';

/** Untyped handles: each step casts them to the frozen schema of the version it produces. */
export type AnyDb = IDBPDatabase<unknown>;
export type AnyUpgradeTx = IDBPTransaction<unknown, string[], 'versionchange'>;

export interface MigrationContext {
  now: EpochMs;
}

export interface Migration {
  /** The version this step produces. Steps are 1, 2, 3… in order, without gaps. */
  readonly version: number;
  readonly description: string;
  /**
   * Runs inside the upgrade (versionchange) transaction. Schema changes are synchronous. Data
   * changes may await ONLY requests made on `tx`: awaiting anything else (a timer, fetch,
   * blob.arrayBuffer()) lets the transaction commit, and the next request fails.
   */
  run(db: AnyDb, tx: AnyUpgradeTx, ctx: MigrationContext): void | Promise<void>;
}

const v1: Migration = {
  version: 1,
  description:
    'progress, attempts (byDate, bySession), sessions (byDate), settings, sessionState, recordings, meta',
  run(anyDb) {
    const db = anyDb as unknown as IDBPDatabase<AppDbV1>;
    db.createObjectStore('progress', { keyPath: 'id' });
    const attempts = db.createObjectStore('attempts', {
      keyPath: ['sessionId', 'taskIndex', 'attemptNo'],
    });
    attempts.createIndex('byDate', 'date');
    attempts.createIndex('bySession', 'sessionId');
    db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('byDate', 'date');
    db.createObjectStore('settings'); // one record, key 'settings'
    db.createObjectStore('sessionState'); // one record, key 'current'
    db.createObjectStore('recordings', { keyPath: 'key' });
    db.createObjectStore('meta'); // one record, key 'meta'
  },
};

const v2: Migration = {
  version: 2,
  description: 'personalWords: words the parent adds, with their photos (G30)',
  run(anyDb) {
    const db = anyDb as unknown as IDBPDatabase<AppDbV2>;
    db.createObjectStore('personalWords', { keyPath: 'id' });
  },
};

/** Append only. A released step is never edited: a fix is a new step. */
export const migrations: readonly Migration[] = [v1, v2];
export const SCHEMA_VERSION = migrations.length;

/** Runs the steps in (oldVersion, newVersion], then records the version in `meta` (last). */
export async function runMigrations(
  db: AnyDb,
  tx: AnyUpgradeTx,
  oldVersion: number,
  newVersion: number,
  ctx: MigrationContext,
  steps: readonly Migration[] = migrations,
): Promise<void> {
  for (const step of steps) {
    if (step.version > oldVersion && step.version <= newVersion) await step.run(db, tx, ctx);
  }
  const meta = (
    tx as unknown as IDBPTransaction<AppDb, StoreNames<AppDb>[], 'versionchange'>
  ).objectStore('meta');
  const previous = await meta.get('meta');
  const record: MetaRecord = {
    schemaVersion: newVersion,
    createdAt: previous?.createdAt ?? ctx.now,
    migratedAt: ctx.now,
  };
  await meta.put(record, 'meta');
}
