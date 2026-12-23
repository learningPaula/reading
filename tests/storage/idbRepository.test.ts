// @vitest-environment node
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIdbRepository } from '../../src/storage/idbRepository';
import { SCHEMA_VERSION } from '../../src/storage/migrations';
import { DEFAULT_SETTINGS, type DbStatus, type Repository } from '../../src/storage/types';
import {
  attemptRecord,
  bytesOf,
  NOW,
  progressRecord,
  recordingRecord,
  sessionRecord,
  sessionStateRecord,
  settingsRecord,
} from './fixtures';

const NAME = 'repository-test';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

function repository() {
  return createIdbRepository({ name: NAME, now: () => NOW });
}

describe('open and status', () => {
  it('starts as "opening" and becomes "open" with the version; subscribers hear it', async () => {
    const repo = repository();
    const seen: DbStatus[] = [];
    repo.subscribe(() => seen.push(repo.getStatus()));
    expect(repo.getStatus()).toEqual({ kind: 'opening' });
    await expect(repo.open()).resolves.toEqual({ kind: 'open', version: SCHEMA_VERSION });
    expect(seen).toEqual([{ kind: 'open', version: SCHEMA_VERSION }]);
    expect(await repo.getMeta()).toEqual({
      schemaVersion: SCHEMA_VERSION,
      createdAt: NOW,
      migratedAt: NOW,
    });
    repo.close();
  });

  it('getStatus returns the same object until the status changes (useSyncExternalStore)', async () => {
    const repo = repository();
    await repo.open();
    expect(repo.getStatus()).toBe(repo.getStatus());
    repo.close();
  });
});

describe('progress, attempts, sessions, settings', () => {
  it('reads back what commit wrote, in index order, from the given day on', async () => {
    const repo = repository();
    await repo.commit({
      progress: [progressRecord('syl:ma', 0), progressRecord('letter:m', 2)],
      attempts: [
        attemptRecord('2026-12-10', '2026-12-10#1', 2, 2),
        attemptRecord('2026-12-10', '2026-12-10#1', 2, 1),
        attemptRecord('2026-12-09', '2026-12-09#1', 7),
        attemptRecord('2026-12-08', '2026-12-08#1', 1),
      ],
      session: sessionRecord('2026-12-10#1', '2026-12-10'),
      settings: settingsRecord,
    });
    await repo.commit({ session: sessionRecord('2026-12-09#1', '2026-12-09') });

    const snapshot = await repo.loadSnapshot('2026-12-09');

    expect(snapshot.progress.map((p) => p.id)).toEqual(['letter:m', 'syl:ma']);
    expect(snapshot.progress[0]).toEqual(progressRecord('letter:m', 2));
    expect(snapshot.attempts.map((a) => [a.date, a.taskIndex, a.attemptNo])).toEqual([
      ['2026-12-09', 7, 1],
      ['2026-12-10', 2, 1],
      ['2026-12-10', 2, 2],
    ]);
    expect(snapshot.sessions.map((s) => s.id)).toEqual(['2026-12-09#1', '2026-12-10#1']);
    expect(snapshot.settings).toEqual(settingsRecord);
    expect(snapshot.sessionState).toBeNull();
    repo.close();
  });

  it('keeps every session (E0 status needs old ones), but attempts only from the given day', async () => {
    const repo = repository();
    await repo.commit({ session: sessionRecord('2026-11-01#1', '2026-11-01') });
    await repo.commit({ attempts: [attemptRecord('2026-11-01', '2026-11-01#1', 0)] });
    const snapshot = await repo.loadSnapshot('2026-12-01');
    expect(snapshot.sessions.map((s) => s.id)).toEqual(['2026-11-01#1']);
    expect(snapshot.attempts).toEqual([]);
    repo.close();
  });

  it('saves the running session, replaces it, and deletes it with null', async () => {
    const repo = repository();
    const first = sessionStateRecord('2026-12-10#1', '2026-12-10');
    await repo.commit({ sessionState: first });
    expect((await repo.loadSnapshot('2026-12-10')).sessionState).toEqual(first);
    const second = { ...first, warmupTarget: 2 };
    await repo.commit({ progress: [progressRecord('letter:m')], sessionState: second });
    expect((await repo.loadSnapshot('2026-12-10')).sessionState).toEqual(second);
    await repo.commit({ progress: [progressRecord('letter:m', 2)] });
    expect((await repo.loadSnapshot('2026-12-10')).sessionState).toEqual(second);
    await repo.commit({ sessionState: null });
    expect((await repo.loadSnapshot('2026-12-10')).sessionState).toBeNull();
    repo.close();
  });

  it('fills in default settings when none are stored', async () => {
    const repo = repository();
    expect((await repo.loadSnapshot('2026-12-01')).settings).toEqual(DEFAULT_SETTINGS);
    repo.close();
  });

  it('commit is all or nothing: a record it cannot store writes nothing', async () => {
    const repo = repository();
    const noId = { ...progressRecord('letter:a'), id: undefined };
    const error: unknown = await repo
      .commit({
        progress: [progressRecord('letter:m'), noId as unknown as typeof noId & { id: 'letter:a' }],
      })
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ name: 'DataError' });
    expect((await repo.loadSnapshot('2026-01-01')).progress).toEqual([]);
    // the record was wrong, not the database
    expect(repo.getStatus()).toEqual({ kind: 'open', version: SCHEMA_VERSION });
    repo.close();
  });

  it('closes other sessions in the same transaction as the session that replaces them', async () => {
    const repo = repository();
    const old = sessionRecord('2026-12-10#1', '2026-12-10');
    const next = sessionRecord('2026-12-10#2', '2026-12-10');
    await repo.commit({ closedSessions: [old], session: next });
    expect((await repo.loadSnapshot('2026-12-01')).sessions).toEqual([old, next]);
    const noId = { ...old, id: undefined as unknown as string };
    await expect(repo.commit({ closedSessions: [noId], session: next })).rejects.toMatchObject({
      name: 'DataError',
    });
    repo.close();
  });

  describe('another window resets the progress or loads a backup', () => {
    const DAY = '2026-12-10';
    const answer = (basedOn: number) => ({
      basedOn,
      progress: [progressRecord('letter:m', 2)],
      attempts: [attemptRecord(DAY, `${DAY}#1`, 4)],
      session: sessionRecord(`${DAY}#1`, DAY),
      sessionState: sessionStateRecord(`${DAY}#1`, DAY),
    });
    const backup = {
      progress: [progressRecord('letter:a', 4)],
      attempts: [],
      sessions: [sessionRecord('2026-12-01#1', '2026-12-01')],
      settings: settingsRecord,
      sessionState: null,
      recordings: [],
      personalWords: [],
    };

    for (const [what, change, left] of [
      ['reset', (repo: Repository) => repo.resetProgress(), { progress: [], sessions: [] }],
      [
        'import',
        (repo: Repository) => repo.importAll(backup),
        { progress: backup.progress, sessions: backup.sessions },
      ],
    ] as const) {
      it(`${what}: a session based on the old progress stores nothing more`, async () => {
        const [child, parent] = [repository(), repository()];
        const { generation } = await child.loadSnapshot(DAY);
        await child.commit(answer(generation));

        await change(parent);
        await expect(child.commit(answer(generation))).rejects.toMatchObject({
          name: 'StorageReplacedError',
        });

        const after = await parent.loadSnapshot('2026-01-01');
        expect(after).toMatchObject({ ...left, attempts: [], sessionState: null });
        // the database is fine; a session opened from the new progress goes on
        expect(child.getStatus()).toEqual({ kind: 'open', version: SCHEMA_VERSION });
        const next = await child.loadSnapshot(DAY);
        await child.commit(answer(next.generation));
        expect((await parent.loadSnapshot(DAY)).sessionState).not.toBeNull();
        // the database is still the one this page opened (StorageLostError)
        expect(await child.getMeta()).toMatchObject({
          schemaVersion: SCHEMA_VERSION,
          createdAt: NOW,
        });
        child.close();
        parent.close();
      });
    }

    it('settings are not based on progress: they can always be stored', async () => {
      const [child, parent] = [repository(), repository()];
      await child.loadSnapshot(DAY);
      await parent.resetProgress();
      await child.commit({ settings: settingsRecord });
      expect((await parent.loadSnapshot(DAY)).settings).toEqual(settingsRecord);
      child.close();
      parent.close();
    });
  });

  it('commit is idempotent: the same changeset twice gives the same records', async () => {
    const repo = repository();
    const changes = {
      progress: [progressRecord('letter:m')],
      attempts: [attemptRecord('2026-12-10', '2026-12-10#1', 0)],
      session: sessionRecord('2026-12-10#1', '2026-12-10'),
    };
    await repo.commit(changes);
    const once = await repo.loadSnapshot('2026-12-01');
    await repo.commit(changes);
    expect(await repo.loadSnapshot('2026-12-01')).toEqual(once);
    expect(once.attempts).toHaveLength(1);
    repo.close();
  });

  it('resetProgress clears progress, attempts, sessions and the running session; keeps settings and recordings', async () => {
    const repo = repository();
    await repo.commit({
      progress: [progressRecord('letter:m')],
      attempts: [attemptRecord('2026-12-10', '2026-12-10#1', 0)],
      session: sessionRecord('2026-12-10#1', '2026-12-10'),
      settings: settingsRecord,
      sessionState: sessionStateRecord('2026-12-10#1', '2026-12-10'),
    });
    await repo.putRecording(recordingRecord([1, 2, 3]));
    await repo.resetProgress();
    const snapshot = await repo.loadSnapshot('2026-01-01');
    expect(snapshot).toEqual({
      progress: [],
      attempts: [],
      sessions: [],
      settings: settingsRecord,
      sessionState: null,
      generation: 1,
    });
    expect(await repo.listRecordingKeys()).toEqual(['ph:m']);
    repo.close();
  });
});

describe('recordings', () => {
  it('stores ArrayBuffer + mimeType and reads the same bytes back', async () => {
    const repo = repository();
    const record = recordingRecord([0, 1, 2, 253, 254, 255]);
    await repo.putRecording(record);
    const back = await repo.getRecording('ph:m');
    expect(back?.mimeType).toBe('audio/mp4');
    expect(back?.durationMs).toBe(900);
    expect(Object.prototype.toString.call(back?.bytes)).toBe('[object ArrayBuffer]');
    expect(bytesOf(back?.bytes)).toEqual([0, 1, 2, 253, 254, 255]);
    expect(back?.bytes).not.toBe(record.bytes);
    expect(await repo.listRecordingKeys()).toEqual(['ph:m']);
    await repo.deleteRecording('ph:m');
    expect(await repo.getRecording('ph:m')).toBeUndefined();
    repo.close();
  });

  it('refuses a Blob before touching the database', async () => {
    const repo = repository();
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mp4' });
    await expect(
      repo.putRecording({ ...recordingRecord([]), bytes: blob as unknown as ArrayBuffer }),
    ).rejects.toThrow(TypeError);
    expect(await repo.listRecordingKeys()).toEqual([]);
    repo.close();
  });
});
