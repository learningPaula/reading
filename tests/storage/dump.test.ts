// @vitest-environment node
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIdbRepository } from '../../src/storage/idbRepository';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { DEFAULT_SETTINGS, type Repository, type StoredDump } from '../../src/storage/types';
import {
  attemptRecord,
  bytesOf,
  NOW,
  progressRecord,
  recordingRecord,
  sessionRecord,
  sessionStateRecord,
  settingsRecord,
  wordRecord,
} from './fixtures';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

const factories: [string, () => Repository][] = [
  ['IndexedDB', () => createIdbRepository({ name: 'dump-test', now: () => NOW })],
  ['memory', () => createMemoryRepository()],
];

function backupDump(): StoredDump {
  return {
    progress: [progressRecord('letter:a'), progressRecord('syl:ma', 2)],
    attempts: [attemptRecord('2026-12-02', 's2', 0), attemptRecord('2026-12-01', 's1', 1, 2)],
    sessions: [sessionRecord('s1', '2026-12-01'), sessionRecord('s2', '2026-12-02')],
    settings: settingsRecord,
    sessionState: sessionStateRecord('s2', '2026-12-02'),
    recordings: [{ ...recordingRecord([1, 2, 3]), key: 'ph:a' }],
    personalWords: [wordRecord('ZOSIA', [4, 5]), wordRecord('AZOR')],
  };
}

describe.each(factories)('%s repository: exportAll and importAll', (_name, create) => {
  it('exports an empty database with default settings', async () => {
    const repo = create();
    await repo.open();
    expect(await repo.exportAll()).toEqual({
      progress: [],
      attempts: [],
      sessions: [],
      settings: DEFAULT_SETTINGS,
      sessionState: null,
      recordings: [],
      personalWords: [],
    });
    repo.close();
  });

  it('round-trips a dump, attempts in date order', async () => {
    const repo = create();
    await repo.open();
    await repo.importAll(backupDump());
    const dump = await repo.exportAll();
    expect(dump.progress.map((p) => p.id)).toEqual(['letter:a', 'syl:ma']);
    expect(dump.attempts.map((a) => a.sessionId)).toEqual(['s1', 's2']);
    expect(dump.sessions.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(dump.settings).toEqual(settingsRecord);
    expect(dump.sessionState?.id).toBe('s2');
    expect(bytesOf(dump.recordings[0]?.bytes)).toEqual([1, 2, 3]);
    expect(dump.personalWords.map((w) => w.text).sort()).toEqual(['AZOR', 'ZOSIA']);
    const photo = dump.personalWords.find((w) => w.text === 'ZOSIA')?.picture;
    expect(photo?.kind === 'photo' ? bytesOf(photo.bytes) : null).toEqual([4, 5]);
    repo.close();
  });

  it('replaces progress but merges recordings', async () => {
    const repo = create();
    await repo.open();
    await repo.commit({
      progress: [progressRecord('letter:m')],
      attempts: [attemptRecord('2026-11-30', 's0', 0)],
      session: sessionRecord('s0', '2026-11-30'),
    });
    await repo.putRecording({ ...recordingRecord([9]), key: 'ph:m' });
    await repo.putRecording({ ...recordingRecord([8]), key: 'ph:a' });
    await repo.importAll({ ...backupDump(), sessionState: null });
    const dump = await repo.exportAll();
    expect(dump.progress.map((p) => p.id)).toEqual(['letter:a', 'syl:ma']);
    expect(dump.sessions.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(dump.attempts.map((a) => a.sessionId)).toEqual(['s1', 's2']);
    expect(dump.sessionState).toBeNull();
    expect(dump.recordings.map((r) => [r.key, bytesOf(r.bytes)])).toEqual([
      ['ph:a', [1, 2, 3]],
      ['ph:m', [9]],
    ]);
    repo.close();
  });

  it('adds the words of the backup to those on the tablet, replacing the same word', async () => {
    const repo = create();
    await repo.putWord({ ...wordRecord('BABUNIA'), createdAt: 1 });
    await repo.putWord({ ...wordRecord('AZOR'), number: 'pl' });
    await repo.importAll(backupDump());
    const words = await repo.listWords();
    expect(words.map((w) => w.text).sort()).toEqual(['AZOR', 'BABUNIA', 'ZOSIA']);
    expect(words.find((w) => w.text === 'AZOR')?.number).toBe('sg');
    repo.close();
  });

  it('refuses recording bytes that are not an ArrayBuffer, changing nothing', async () => {
    const repo = create();
    await repo.open();
    await repo.commit({ progress: [progressRecord('letter:m')] });
    const bad = {
      ...backupDump(),
      recordings: [
        { ...recordingRecord([1]), bytes: new Uint8Array([1]) as unknown as ArrayBuffer },
      ],
    };
    await expect(repo.importAll(bad)).rejects.toThrow(TypeError);
    const photo = { kind: 'photo' as const, bytes: 'x' as unknown as ArrayBuffer, mimeType: '' };
    const badPhoto = {
      ...backupDump(),
      personalWords: [{ ...wordRecord('ZOSIA'), picture: photo }],
    };
    await expect(repo.importAll(badPhoto)).rejects.toThrow(TypeError);
    expect((await repo.exportAll()).progress.map((p) => p.id)).toEqual(['letter:m']);
    repo.close();
  });
});
