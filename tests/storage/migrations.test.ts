// @vitest-environment node
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import {
  openDB,
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  type StoreNames,
} from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PersonalWord } from '../../src/content/personalWords';
import type { ItemId, LocalDate, SessionId, WordId } from '../../src/content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../../src/engine/types';
import { openAppDb, StorageIncompleteError } from '../../src/storage/db';
import {
  migrations,
  runMigrations,
  SCHEMA_VERSION,
  type Migration,
} from '../../src/storage/migrations';
import type { AppDbV1, AppDbV2, AttemptKey } from '../../src/storage/schema';
import type { MetaRecord, RecordingKey, RecordingRecord, Settings } from '../../src/storage/types';
import {
  attemptRecord,
  bytesOf,
  DAY_MS,
  NOW,
  progressRecord,
  recordingRecord,
  sessionRecord,
  sessionStateRecord,
  settingsRecord,
  wordRecord,
} from './fixtures';

const NAME = 'migrations-test';
/** The version of a future release. */
const NEXT = SCHEMA_VERSION + 1;
const OLD_NOW = NOW - 7 * DAY_MS;

beforeEach(() => {
  // A brand-new, empty IndexedDB for every test.
  globalThis.indexedDB = new IDBFactory();
});

/** Stores, key paths and indexes, sorted: must be equal for a fresh install and every upgrade. */
function describeSchema(db: IDBPDatabase<unknown>) {
  const names = Array.from(db.objectStoreNames).sort();
  const tx = db.transaction(names, 'readonly');
  return names.map((name) => {
    const store = tx.objectStore(name);
    return {
      name,
      keyPath: store.keyPath,
      autoIncrement: store.autoIncrement,
      indexes: Array.from(store.indexNames)
        .sort()
        .map((indexName) => {
          const index = store.index(indexName);
          return {
            indexName,
            keyPath: index.keyPath,
            unique: index.unique,
            multiEntry: index.multiEntry,
          };
        }),
    };
  });
}

/** Builds the database exactly as an older release left it. */
function createAtVersion(version: number, steps: readonly Migration[] = migrations) {
  return openDB(NAME, version, {
    upgrade(db, oldVersion, _newVersion, tx) {
      void runMigrations(db, tx, oldVersion, version, { now: OLD_NOW }, steps);
    },
  });
}

/** Data an older release wrote, per version, with that version's frozen schema type. */
const writeV1 = async (anyDb: IDBPDatabase<unknown>) => {
  const db = anyDb as unknown as IDBPDatabase<AppDbV1>;
  await db.put('progress', progressRecord('letter:m', 2));
  await db.put('attempts', attemptRecord('2026-12-09', '2026-12-09#1', 4));
  await db.put('sessions', sessionRecord('2026-12-09#1', '2026-12-09'));
  await db.put('settings', { ...settingsRecord, volume: 1.5 }, 'settings');
  await db.put('sessionState', sessionStateRecord('2026-12-09#1', '2026-12-09'), 'current');
  await db.put('recordings', recordingRecord([0, 1, 2, 253, 254, 255]));
};
const fixtures: Partial<Record<number, (db: IDBPDatabase<unknown>) => Promise<void>>> = {
  1: writeV1,
  2: async (anyDb) => {
    await writeV1(anyDb);
    const db = anyDb as unknown as IDBPDatabase<AppDbV2>;
    await db.put('personalWords', wordRecord('ZOSIA', [1, 2, 3]));
  },
};

async function freshSchema() {
  globalThis.indexedDB = new IDBFactory();
  const db = await openAppDb({ name: NAME, now: () => NOW });
  const schema = describeSchema(db as unknown as IDBPDatabase<unknown>);
  db.close();
  globalThis.indexedDB = new IDBFactory();
  return schema;
}

/** TEST ONLY: what a future version could look like. Written out in full, like a real one. */
interface AppDbNext extends DBSchema {
  progress: { key: ItemId; value: ItemProgress };
  attempts: {
    key: AttemptKey;
    value: AttemptLog;
    indexes: { byDate: LocalDate; bySession: SessionId; byTarget: ItemId };
  };
  sessions: { key: SessionId; value: SessionRecord; indexes: { byDate: LocalDate } };
  settings: { key: 'settings'; value: Settings };
  sessionState: { key: 'current'; value: SessionState };
  recordings: { key: RecordingKey; value: RecordingRecord };
  meta: { key: 'meta'; value: MetaRecord };
  personalWords: { key: WordId; value: PersonalWord };
}

/** TEST ONLY: a schema change and a data change in one step, awaiting only requests on `tx`. */
const synthetic: Migration = {
  version: NEXT,
  description: 'TEST ONLY: attempts.byTarget index; settings.volume clamped to 0..1',
  async run(_db, anyTx) {
    const tx = anyTx as unknown as IDBPTransaction<
      AppDbNext,
      StoreNames<AppDbNext>[],
      'versionchange'
    >;
    tx.objectStore('attempts').createIndex('byTarget', 'target');
    const old = await tx.objectStore('settings').get('settings');
    if (old) {
      // Every field listed: TypeScript checks the record against the new type exactly.
      const next: Settings = {
        sessionLength: old.sessionLength,
        knownLetters: old.knownLetters,
        letterCase: old.letterCase,
        tracing: old.tracing,
        oneSessionADay: old.oneSessionADay,
        extraSessionDate: old.extraSessionDate,
        childName: old.childName,
        showMap: old.showMap,
        volume: Math.min(1, Math.max(0, old.volume)),
      };
      await tx.objectStore('settings').put(next, 'settings');
    }
  },
};

describe('migrations', () => {
  it('lists the steps as 1..N without gaps, and the schema version is N', () => {
    expect(migrations.map((m) => m.version)).toEqual(
      Array.from({ length: SCHEMA_VERSION }, (_, i) => i + 1),
    );
    expect(SCHEMA_VERSION).toBe(2);
  });

  it('opens an empty database at the newest version with the committed schema and meta', async () => {
    const db = await openAppDb({ name: NAME, now: () => NOW });
    expect(db.version).toBe(SCHEMA_VERSION);
    expect(await db.get('meta', 'meta')).toEqual({
      schemaVersion: SCHEMA_VERSION,
      createdAt: NOW,
      migratedAt: NOW,
    });
    // Changing this expectation means a new migration step, never an edit of a released one.
    expect(describeSchema(db as unknown as IDBPDatabase<unknown>)).toEqual([
      {
        name: 'attempts',
        keyPath: ['sessionId', 'taskIndex', 'attemptNo'],
        autoIncrement: false,
        indexes: [
          { indexName: 'byDate', keyPath: 'date', unique: false, multiEntry: false },
          { indexName: 'bySession', keyPath: 'sessionId', unique: false, multiEntry: false },
        ],
      },
      { name: 'meta', keyPath: null, autoIncrement: false, indexes: [] },
      { name: 'personalWords', keyPath: 'id', autoIncrement: false, indexes: [] },
      { name: 'progress', keyPath: 'id', autoIncrement: false, indexes: [] },
      { name: 'recordings', keyPath: 'key', autoIncrement: false, indexes: [] },
      { name: 'sessionState', keyPath: null, autoIncrement: false, indexes: [] },
      {
        name: 'sessions',
        keyPath: 'id',
        autoIncrement: false,
        indexes: [{ indexName: 'byDate', keyPath: 'date', unique: false, multiEntry: false }],
      },
      { name: 'settings', keyPath: null, autoIncrement: false, indexes: [] },
    ]);
    db.close();
  });

  for (let from = 0; from < SCHEMA_VERSION; from++) {
    it(`upgrades v${String(from)} -> v${String(SCHEMA_VERSION)} to the schema of a fresh install`, async () => {
      const expected = await freshSchema();
      if (from > 0) {
        const old = await createAtVersion(from);
        await fixtures[from]?.(old);
        old.close();
      }
      const db = await openAppDb({ name: NAME, now: () => NOW });
      expect(describeSchema(db as unknown as IDBPDatabase<unknown>)).toEqual(expected);
      expect((await db.get('meta', 'meta'))?.schemaVersion).toBe(SCHEMA_VERSION);
      db.close();
    });
  }

  it('v1 -> v2 (words of the parent): every record stays, the new store is empty', async () => {
    const old = await createAtVersion(1);
    await writeV1(old);
    old.close();

    const db = await openAppDb({ name: NAME, now: () => NOW });

    expect(await db.get('meta', 'meta')).toMatchObject({ createdAt: OLD_NOW, migratedAt: NOW });
    expect(await db.getAll('personalWords')).toEqual([]);
    expect(await db.getAll('progress')).toEqual([progressRecord('letter:m', 2)]);
    expect(await db.getAll('attempts')).toEqual([attemptRecord('2026-12-09', '2026-12-09#1', 4)]);
    expect(await db.getAll('sessions')).toEqual([sessionRecord('2026-12-09#1', '2026-12-09')]);
    expect(await db.get('settings', 'settings')).toEqual({ ...settingsRecord, volume: 1.5 });
    expect(await db.get('sessionState', 'current')).toEqual(
      sessionStateRecord('2026-12-09#1', '2026-12-09'),
    );
    expect(bytesOf((await db.get('recordings', 'ph:m'))?.bytes)).toEqual([0, 1, 2, 253, 254, 255]);
    db.close();
  });

  it('a future upgrade keeps every record and runs its data change', async () => {
    const old = await createAtVersion(SCHEMA_VERSION);
    await fixtures[SCHEMA_VERSION]?.(old);
    old.close();

    const db = (await openAppDb({
      name: NAME,
      migrations: [...migrations, synthetic],
      now: () => NOW,
    })) as unknown as IDBPDatabase<AppDbNext>;

    expect(db.version).toBe(NEXT);
    expect(await db.get('meta', 'meta')).toEqual({
      schemaVersion: NEXT,
      createdAt: OLD_NOW,
      migratedAt: NOW,
    });
    expect((await db.getAll('personalWords')).map(({ text }) => text)).toEqual(['ZOSIA']);
    expect(await db.getAll('progress')).toEqual([progressRecord('letter:m', 2)]);
    expect(await db.getAll('sessions')).toEqual([sessionRecord('2026-12-09#1', '2026-12-09')]);
    expect(await db.getAllFromIndex('attempts', 'byTarget', 'letter:m')).toEqual([
      attemptRecord('2026-12-09', '2026-12-09#1', 4),
    ]);
    expect(await db.get('settings', 'settings')).toEqual({ ...settingsRecord, volume: 1 });
    expect(await db.get('sessionState', 'current')).toEqual(
      sessionStateRecord('2026-12-09#1', '2026-12-09'),
    );
    const recording = await db.get('recordings', 'ph:m');
    expect(recording?.mimeType).toBe('audio/mp4');
    expect(bytesOf(recording?.bytes)).toEqual([0, 1, 2, 253, 254, 255]);
    db.close();
  });

  it('a failing step aborts the upgrade: the old version and the old data stay', async () => {
    const old = await createAtVersion(SCHEMA_VERSION);
    await writeV1(old);
    old.close();
    const failing: Migration = {
      version: NEXT,
      description: 'TEST ONLY: writes, then fails',
      async run(_db, anyTx) {
        const tx = anyTx as unknown as IDBPTransaction<
          AppDbV1,
          StoreNames<AppDbV1>[],
          'versionchange'
        >;
        await tx.objectStore('settings').put({ ...settingsRecord, volume: 0 }, 'settings');
        throw new Error('step failed');
      },
    };

    await expect(
      openAppDb({ name: NAME, migrations: [...migrations, failing], now: () => NOW }),
    ).rejects.toThrow('step failed');

    const after = await openDB<AppDbV1>(NAME);
    expect(after.version).toBe(SCHEMA_VERSION);
    expect(await after.get('settings', 'settings')).toEqual({ ...settingsRecord, volume: 1.5 });
    after.close();
  });

  it('an upgrade that aborts with its own error reports that error, not the AbortError of the open', async () => {
    // A request the step does not wait for fails, so the upgrade transaction aborts with its error,
    // as a full disk aborts it with QuotaExceededError when it commits. The open request then fails
    // with AbortError, which hides the cause.
    const old = await createAtVersion(SCHEMA_VERSION);
    old.close();
    const aborting: Migration = {
      version: NEXT,
      description: 'TEST ONLY: a request fails',
      run(_db, tx) {
        const meta = tx.objectStore('meta');
        void meta.add(1, 'twice').catch(() => undefined);
        void meta.add(2, 'twice').catch(() => undefined);
      },
    };

    await expect(
      openAppDb({ name: NAME, migrations: [...migrations, aborting], now: () => NOW }),
    ).rejects.toMatchObject({ name: 'ConstraintError' });
    const after = await openDB(NAME);
    expect(after.version).toBe(SCHEMA_VERSION);
    after.close();
  });

  it('a step that fails after the upgrade committed is reported now and on every later open', async () => {
    // Awaiting tx.done guarantees the commit happens before the step fails: no timers involved.
    const late: Migration = {
      version: NEXT,
      description: 'TEST ONLY: fails after the upgrade transaction committed',
      async run(_db, tx) {
        await tx.done;
        throw new Error('late failure');
      },
    };
    const steps = [...migrations, late];

    await expect(openAppDb({ name: NAME, migrations: steps })).rejects.toThrow('late failure');
    const after = await openDB(NAME);
    expect(after.version).toBe(NEXT);
    after.close();
    const again: unknown = await openAppDb({ name: NAME, migrations: steps }).catch(
      (error: unknown) => error,
    );
    expect(again).toMatchObject({ name: 'StorageIncompleteError' });
    expect(again).toBeInstanceOf(StorageIncompleteError);
  });

  it('an older build cannot open a newer database (VersionError)', async () => {
    const newer = await openAppDb({ name: NAME, migrations: [...migrations, synthetic] });
    newer.close();
    await expect(openAppDb({ name: NAME })).rejects.toMatchObject({ name: 'VersionError' });
  });
});
