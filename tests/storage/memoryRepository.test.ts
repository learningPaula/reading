// @vitest-environment node
import 'fake-indexeddb/auto';
import fc from 'fast-check';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { Box, ItemId, LocalDate } from '../../src/content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../../src/engine/types';
import { createIdbRepository } from '../../src/storage/idbRepository';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import type { Changeset, RecordingKey, Repository } from '../../src/storage/types';
import {
  attemptRecord,
  bytesOf,
  progressRecord,
  recordingRecord,
  sessionRecord,
  sessionStateRecord,
  settingsRecord,
} from './fixtures';

const day: fc.Arbitrary<LocalDate> = fc
  .integer({ min: 0, max: 30 })
  .map((n) => new Date(Date.UTC(2026, 11, 1) + n * 86_400_000).toISOString().slice(0, 10));
const itemId = fc.constantFrom<ItemId>('letter:m', 'letter:a', 'syl:ma', 'word:mama', 'phon:k');

const progress: fc.Arbitrary<ItemProgress> = fc
  .record({ id: itemId, box: fc.constantFrom<Box>(0, 1, 2, 3, 4, 5), dueDate: day })
  .map(({ id, box, dueDate }) => ({ ...progressRecord(id, box), dueDate }));

const attempt: fc.Arbitrary<AttemptLog> = fc
  .record({
    date: day,
    session: fc.integer({ min: 1, max: 2 }),
    taskIndex: fc.integer({ min: 0, max: 19 }),
    attemptNo: fc.constantFrom<1 | 2>(1, 2),
  })
  .map(({ date, session, taskIndex, attemptNo }) =>
    attemptRecord(date, `${date}#${String(session)}`, taskIndex, attemptNo),
  );

const session: fc.Arbitrary<SessionRecord> = fc
  .record({ date: day, n: fc.integer({ min: 1, max: 2 }), tasks: fc.integer({ min: 0, max: 20 }) })
  .map(({ date, n, tasks }) => ({ ...sessionRecord(`${date}#${String(n)}`, date), tasks }));

const sessionState: fc.Arbitrary<SessionState | null> = fc.option(
  fc
    .record({ date: day, warmupTarget: fc.integer({ min: 0, max: 3 }) })
    .map(({ date, warmupTarget }) => ({ ...sessionStateRecord(`${date}#1`, date), warmupTarget })),
  { nil: null },
);

const changeset: fc.Arbitrary<Changeset> = fc.record(
  {
    progress: fc.array(progress, { maxLength: 3 }),
    attempts: fc.array(attempt, { maxLength: 4 }),
    session,
    closedSessions: fc.array(session, { maxLength: 2 }),
    settings: fc.constant(settingsRecord),
    sessionState,
  },
  { requiredKeys: [] },
);

describe('memory repository', () => {
  it('reads back exactly what the IndexedDB repository does (fast-check)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(changeset, { maxLength: 6 }), day, async (changes, from) => {
        globalThis.indexedDB = new IDBFactory();
        const idb = createIdbRepository({ name: 'equivalence' });
        const memory = createMemoryRepository();
        for (const c of changes) {
          await idb.commit(c);
          await memory.commit(c);
        }
        expect(await memory.loadSnapshot(from)).toEqual(await idb.loadSnapshot(from));
        idb.close();
      }),
      { seed: 42, numRuns: 60 },
    );
  });

  it('copies on the way in and out, like IndexedDB', async () => {
    const memory = createMemoryRepository();
    const record = progressRecord('letter:m', 1);
    await memory.commit({ progress: [record] });
    record.box = 5;
    const [stored] = (await memory.loadSnapshot('2026-01-01')).progress;
    expect(stored?.box).toBe(1);
    if (stored) stored.box = 4;
    expect((await memory.loadSnapshot('2026-01-01')).progress[0]?.box).toBe(1);
  });

  it('resetProgress keeps settings and recordings, like the IndexedDB repository', async () => {
    const memory = createMemoryRepository();
    await memory.commit({
      progress: [progressRecord('letter:m')],
      settings: settingsRecord,
      sessionState: sessionStateRecord('2026-12-10#1', '2026-12-10'),
    });
    await memory.putRecording(recordingRecord([1]));
    await memory.resetProgress();
    expect(await memory.loadSnapshot('2026-01-01')).toEqual({
      progress: [],
      attempts: [],
      sessions: [],
      settings: settingsRecord,
      sessionState: null,
      generation: 1,
    });
    expect(await memory.listRecordingKeys()).toEqual(['ph:m']);
  });

  /** The IndexedDB repository and the memory repository, on an empty database. */
  function both(name: string): Repository[] {
    globalThis.indexedDB = new IDBFactory();
    return [createIdbRepository({ name }), createMemoryRepository()];
  }

  /** Calls `write` and expects a rejected promise with `name`, never a synchronous throw. */
  async function expectRejected(write: () => Promise<void>, name: string): Promise<void> {
    let pending: Promise<void> | undefined;
    expect(() => {
      pending = write();
    }).not.toThrow();
    await expect(pending).rejects.toMatchObject({ name });
  }

  const refused: [string, () => Changeset, string][] = [
    [
      'a progress record without id',
      () => ({
        progress: [{ ...progressRecord('letter:m'), id: undefined } as unknown as ItemProgress],
      }),
      'DataError',
    ],
    [
      'an attempt with taskIndex NaN',
      () => ({ attempts: [{ ...attemptRecord('2026-12-10', '2026-12-10#1', 0), taskIndex: NaN }] }),
      'DataError',
    ],
    [
      'an attempt without sessionId',
      () => ({
        attempts: [
          {
            ...attemptRecord('2026-12-10', '2026-12-10#1', 0),
            sessionId: undefined,
          } as unknown as AttemptLog,
        ],
      }),
      'DataError',
    ],
    [
      'a record that cannot be cloned',
      () => ({
        progress: [{ ...progressRecord('letter:m'), extra: () => 1 } as unknown as ItemProgress],
      }),
      'DataCloneError',
    ],
  ];

  it.each(refused)(
    'refuses %s like IndexedDB: a rejected promise, nothing stored',
    async (_, changes, name) => {
      for (const repo of both('refused')) {
        // the session record of the same changeset is not stored either (all or nothing)
        const session = sessionRecord('2026-12-10#1', '2026-12-10');
        await expectRejected(() => repo.commit({ ...changes(), session }), name);
        const snapshot = await repo.loadSnapshot('2026-01-01');
        expect([snapshot.progress, snapshot.attempts, snapshot.sessions]).toEqual([[], [], []]);
        repo.close();
      }
    },
  );

  it('refuses a recording without a key like IndexedDB: a rejected promise', async () => {
    for (const repo of both('refused-recording')) {
      const noKey = { ...recordingRecord([1]), key: undefined as unknown as RecordingKey };
      await expectRejected(() => repo.putRecording(noKey), 'DataError');
      expect(await repo.listRecordingKeys()).toEqual([]);
      repo.close();
    }
  });

  it('copies what a write gets when it is called, like the IndexedDB repository', async () => {
    for (const repo of both('copied-on-call')) {
      // the caller changes its objects before the queued write runs
      const record = progressRecord('letter:m', 1);
      const committed = repo.commit({ progress: [record] });
      record.box = 5;
      const recording = recordingRecord([1, 2]);
      const put = repo.putRecording(recording);
      new Uint8Array(recording.bytes).fill(9);
      await Promise.all([committed, put]);
      expect((await repo.loadSnapshot('2026-01-01')).progress[0]?.box).toBe(1);
      expect(bytesOf((await repo.getRecording('ph:m'))?.bytes)).toEqual([1, 2]);
      repo.close();
    }
  });

  it('refuses a Blob recording, like the IndexedDB repository', async () => {
    const memory = createMemoryRepository();
    const blob = new Blob([new Uint8Array([1])]);
    await expect(
      memory.putRecording({ ...recordingRecord([]), bytes: blob as unknown as ArrayBuffer }),
    ).rejects.toThrow(TypeError);
  });
});
