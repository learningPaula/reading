// @vitest-environment node
import 'fake-indexeddb/auto';
import { forceCloseDatabase, IDBFactory } from 'fake-indexeddb';
import { deleteDB, openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openAppDb } from '../../src/storage/db';
import { createIdbRepository } from '../../src/storage/idbRepository';
import { migrations, SCHEMA_VERSION, type Migration } from '../../src/storage/migrations';
import { NOW, progressRecord } from './fixtures';

const NAME = 'reconnect-test';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

function repository(extra: { migrations?: readonly Migration[] } = {}) {
  return createIdbRepository({ name: NAME, now: () => NOW, ...extra });
}

/** The version of a future release. */
const NEXT = SCHEMA_VERSION + 1;
/** TEST ONLY: a version without changes, to have a newer schema around. */
const emptyStep: Migration = {
  version: NEXT,
  description: 'TEST ONLY: no changes',
  run: () => undefined,
};
const OPEN = { kind: 'open', version: SCHEMA_VERSION };

function domException(name: string): DOMException {
  return new DOMException(`simulated ${name}`, name);
}

/** Another window opens a newer version: "blocked" while a connection of this window stays open. */
function openNewerWindow(): Promise<'opened' | 'blocked'> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, NEXT);
    request.onblocked = () => {
      resolve('blocked');
    };
    request.onsuccess = () => {
      request.result.close();
      resolve('opened');
    };
    request.onerror = () => {
      reject(request.error ?? new Error('open failed'));
    };
  });
}

/** Calls `around(db)` with the first transaction that reads `meta` (openAppDb's check). */
function onMetaCheck(around: (db: IDBDatabase, create: () => IDBTransaction) => IDBTransaction) {
  const original = IDBDatabase.prototype.transaction;
  let seen = false;
  vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (
    this: IDBDatabase,
    ...args: Parameters<IDBDatabase['transaction']>
  ) {
    if (seen || args[0] !== 'meta') return original.apply(this, args);
    seen = true;
    return around(this, () => original.apply(this, args));
  });
}

describe('lost connections', () => {
  /** Makes the next `times` transactions of `mode` throw a DOMException `name`; others still work. */
  function failTransactions(
    mode: IDBTransactionMode,
    name: string,
    times = Number.POSITIVE_INFINITY,
  ) {
    const original = IDBDatabase.prototype.transaction;
    let left = times;
    return vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (
      this: IDBDatabase,
      ...args: Parameters<IDBDatabase['transaction']>
    ) {
      if ((args[1] ?? 'readonly') === mode && left > 0) {
        left--;
        throw domException(name);
      }
      return original.apply(this, args);
    });
  }

  /** Makes the next `times` readwrite transactions throw a DOMException `name`; reads still work. */
  function failWrites(name: string, times = Number.POSITIVE_INFINITY) {
    return failTransactions('readwrite', name, times);
  }

  function writeAttempts(spy: ReturnType<typeof failWrites>): number {
    return spy.mock.calls.filter(([, mode]) => mode === 'readwrite').length;
  }

  it('reopens after the browser closed the connection ("close" event)', async () => {
    const open = vi.spyOn(indexedDB, 'open');
    const repo = repository();
    await repo.commit({ progress: [progressRecord('letter:m', 1)] });
    const first = open.mock.results[0];
    if (first?.type !== 'return') throw new Error('indexedDB.open was not called');
    forceCloseDatabase(first.value.result as unknown as typeof IDBDatabase);

    expect((await repo.loadSnapshot('2026-01-01')).progress.map((p) => p.box)).toEqual([1]);
    expect(open).toHaveBeenCalledTimes(2);
    repo.close();
  });

  it('a database deleted under the page (site data cleared): refuses every call, "unavailable"', async () => {
    const open = vi.spyOn(indexedDB, 'open');
    const repo = repository();
    await repo.commit({ progress: [progressRecord('letter:a', 3), progressRecord('letter:m', 2)] });
    const first = open.mock.results[0];
    if (first?.type !== 'return') throw new Error('indexedDB.open was not called');
    forceCloseDatabase(first.value.result as unknown as typeof IDBDatabase);
    await deleteDB(NAME);

    // the next answer's changes alone would be a partial progress: syl:ma without its letters
    await expect(repo.commit({ progress: [progressRecord('syl:ma', 1)] })).rejects.toMatchObject({
      name: 'StorageLostError',
    });
    expect(repo.getStatus()).toEqual({ kind: 'unavailable', error: 'StorageLostError' });
    await expect(repo.loadSnapshot('2026-01-01')).rejects.toMatchObject({
      name: 'StorageLostError',
    });
    // after a restart the app begins from the empty database
    const restarted = repository();
    expect((await restarted.loadSnapshot('2026-01-01')).progress).toEqual([]);
    restarted.close();
  });

  it('a database deleted under the page and created again by another window: refused too', async () => {
    const open = vi.spyOn(indexedDB, 'open');
    const repo = repository();
    await repo.commit({ progress: [progressRecord('letter:m', 2)] });
    const first = open.mock.results[0];
    if (first?.type !== 'return') throw new Error('indexedDB.open was not called');
    forceCloseDatabase(first.value.result as unknown as typeof IDBDatabase);
    await deleteDB(NAME);
    (await openAppDb({ name: NAME, now: () => NOW + 1 })).close();

    await expect(repo.commit({ progress: [progressRecord('syl:ma', 1)] })).rejects.toMatchObject({
      name: 'StorageLostError',
    });
  });

  it('InvalidStateError (connection closing): reopens once and retries once', async () => {
    const repo = repository();
    await repo.open();
    const open = vi.spyOn(indexedDB, 'open');
    const transaction = failWrites('InvalidStateError', 1);
    await repo.commit({ progress: [progressRecord('letter:m', 3)] });
    expect(writeAttempts(transaction)).toBe(2);
    expect(open).toHaveBeenCalledTimes(1);
    expect((await repo.loadSnapshot('2026-01-01')).progress.map((p) => p.box)).toEqual([3]);
    repo.close();
  });

  it('UnknownError ("server lost") twice: retried once, then reported', async () => {
    const repo = repository();
    await repo.open();
    const transaction = failWrites('UnknownError');
    await expect(repo.commit({ progress: [progressRecord('letter:m')] })).rejects.toMatchObject({
      name: 'UnknownError',
    });
    expect(writeAttempts(transaction)).toBe(2);
    repo.close();
  });

  it('QuotaExceededError is never retried', async () => {
    const repo = repository();
    await repo.open();
    const transaction = failWrites('QuotaExceededError');
    await expect(repo.commit({ progress: [progressRecord('letter:m')] })).rejects.toMatchObject({
      name: 'QuotaExceededError',
    });
    expect(writeAttempts(transaction)).toBe(1);
    repo.close();
  });

  it('a write that fails for the storage: "unavailable" with its error until a write works', async () => {
    const repo = repository();
    await repo.open();
    failWrites('QuotaExceededError', 1);
    await expect(repo.commit({ progress: [progressRecord('letter:m')] })).rejects.toMatchObject({
      name: 'QuotaExceededError',
    });
    expect(repo.getStatus()).toEqual({ kind: 'unavailable', error: 'QuotaExceededError' });
    // reading works, but progress is still not saved
    await repo.loadSnapshot('2026-01-01');
    expect(repo.getStatus()).toEqual({ kind: 'unavailable', error: 'QuotaExceededError' });
    await repo.commit({ progress: [progressRecord('letter:m', 2)] });
    expect(repo.getStatus()).toEqual(OPEN);
    repo.close();
  });

  it('a read that fails for the storage: "unavailable" with its error until a call works', async () => {
    const repo = repository();
    await repo.open();
    failTransactions('readonly', 'TimeoutError', 1);
    await expect(repo.loadSnapshot('2026-01-01')).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(repo.getStatus()).toEqual({ kind: 'unavailable', error: 'TimeoutError' });
    await repo.loadSnapshot('2026-01-01');
    expect(repo.getStatus()).toEqual(OPEN);
    repo.close();
  });

  it('a retried write never lands after a newer one (one queue)', async () => {
    const repo = repository();
    await repo.open();
    failWrites('InvalidStateError', 1);
    const older = repo.commit({ progress: [progressRecord('letter:m', 1)] });
    const newer = repo.commit({ progress: [progressRecord('letter:m', 2)] });
    await Promise.all([older, newer]);
    expect((await repo.loadSnapshot('2026-01-01')).progress.map((p) => p.box)).toEqual([2]);
    repo.close();
  });
});

describe('other windows and versions', () => {
  it('a newer version elsewhere (versionchange): closes, reports "outdated", refuses calls', async () => {
    const repo = repository();
    await repo.open();
    const newer = await openDB(NAME, NEXT);
    expect(newer.version).toBe(NEXT);
    expect(repo.getStatus()).toEqual({ kind: 'outdated' });
    await expect(repo.loadSnapshot('2026-01-01')).rejects.toMatchObject({
      name: 'StorageOutdatedError',
    });
    newer.close();
  });

  it('a newer version that asks while the new connection is checked: closes it, "outdated"', async () => {
    (await openAppDb({ name: NAME })).close();
    // the browser fires versionchange once, here while openAppDb reads meta
    onMetaCheck((db, create) => {
      const tx = create();
      db.dispatchEvent(
        new IDBVersionChangeEvent('versionchange', {
          oldVersion: SCHEMA_VERSION,
          newVersion: NEXT,
        }),
      );
      return tx;
    });
    const repo = repository();
    await expect(repo.open()).resolves.toEqual({ kind: 'outdated' });
    await expect(openNewerWindow()).resolves.toBe('opened');
  });

  it('a check that fails after opening closes the connection: a newer version is not kept waiting', async () => {
    (await openAppDb({ name: NAME })).close();
    onMetaCheck(() => {
      throw domException('UnknownError');
    });
    const repo = repository();
    await expect(repo.open()).resolves.toEqual({ kind: 'unavailable', error: 'UnknownError' });
    await expect(repo.open()).resolves.toEqual(OPEN);
    await expect(openNewerWindow()).resolves.toBe('opened');
    expect(repo.getStatus()).toEqual({ kind: 'outdated' });
  });

  it('an older window that keeps its connection: "blocked" until it closes, then "open"', async () => {
    const old = await openAppDb({ name: NAME });
    old.addEventListener('versionchange', () => undefined); // ignores the request, stays open
    const repo = repository({ migrations: [...migrations, emptyStep] });
    const opened = repo.open();
    await vi.waitFor(() => {
      expect(repo.getStatus()).toEqual({ kind: 'blocked' });
    });
    old.close();
    await expect(opened).resolves.toEqual({ kind: 'open', version: NEXT });
    repo.close();
  });

  it('an older build than the database (VersionError): "outdated"', async () => {
    const newer = await openAppDb({ name: NAME, migrations: [...migrations, emptyStep] });
    newer.close();
    const repo = repository();
    await expect(repo.open()).resolves.toEqual({ kind: 'outdated' });
    await expect(repo.getMeta()).rejects.toMatchObject({ name: 'StorageOutdatedError' });
  });

  it('a failing migration: "unavailable" with the error name, data untouched', async () => {
    const old = await openAppDb({ name: NAME });
    old.close();
    const failing: Migration = {
      version: NEXT,
      description: 'TEST ONLY: fails',
      run: () => {
        throw new RangeError('broken step');
      },
    };
    const repo = repository({ migrations: [...migrations, failing] });
    await expect(repo.open()).resolves.toEqual({ kind: 'unavailable', error: 'RangeError' });
    const after = await openDB(NAME);
    expect(after.version).toBe(SCHEMA_VERSION);
    after.close();
  });
});
