// @vitest-environment node
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64 } from '../../src/storage/base64';
import {
  backupFileName,
  backupSummary,
  createBackupJson,
  parseBackupJson,
} from '../../src/storage/backup';
import { DEFAULT_SETTINGS, type StoredDump } from '../../src/storage/types';
import {
  attemptRecord,
  bytesOf,
  progressRecord,
  recordingRecord,
  sessionRecord,
  sessionStateRecord,
  settingsRecord,
} from './fixtures';

const META = { appVersion: '0.1.0', exportedAt: '2026-12-18T10:00:00.000Z', schemaVersion: 1 };

function dump(): StoredDump {
  return {
    progress: [progressRecord('letter:a')],
    attempts: [attemptRecord('2026-12-01', 's1', 0)],
    sessions: [sessionRecord('s1', '2026-12-01'), sessionRecord('s2', '2026-12-03')],
    settings: settingsRecord,
    sessionState: sessionStateRecord('s2', '2026-12-03'),
    recordings: [recordingRecord([0, 1, 254, 255])],
  };
}

describe('base64', () => {
  it('round-trips any bytes, also above one chunk', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 70_000 }), (bytes) => {
        const back = new Uint8Array(base64ToBytes(bytesToBase64(bytes.slice().buffer)));
        expect([...back]).toEqual([...bytes]);
      }),
      { numRuns: 20 },
    );
  });
});

describe('backup file', () => {
  it('round-trips everything, recordings included', () => {
    const parsed = parseBackupJson(createBackupJson(dump(), META), 1);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.meta).toEqual(META);
    expect(parsed.dump.progress).toEqual(dump().progress);
    expect(parsed.dump.attempts).toEqual(dump().attempts);
    expect(parsed.dump.sessions).toEqual(dump().sessions);
    expect(parsed.dump.settings).toEqual(settingsRecord);
    expect(parsed.dump.sessionState).toEqual(dump().sessionState);
    expect(bytesOf(parsed.dump.recordings[0]?.bytes)).toEqual([0, 1, 254, 255]);
    expect(parsed.dump.recordings[0]?.mimeType).toBe('audio/mp4');
  });

  it('is refused by the versions that do not know its items, and reads the files they made', () => {
    // small letters came with 2, sentences with 3, writing with 4; an older version reads up to its own
    // number and would stop at every ▶ with „Unknown item id: sent:kot_spi”, or show an empty screen
    // for a waiting E9
    const json = JSON.parse(createBackupJson(dump(), META)) as { formatVersion: number };
    expect(json.formatVersion).toBe(4);
    for (const older of [1, 2, 3]) {
      json.formatVersion = older;
      expect(parseBackupJson(JSON.stringify(json), 1)).toMatchObject({ ok: true });
    }
  });

  it('fills settings added after the export with defaults', () => {
    const json = JSON.parse(createBackupJson(dump(), META)) as { data: { settings: object } };
    json.data.settings = { sessionLength: 'short' };
    const parsed = parseBackupJson(JSON.stringify(json), 1);
    expect(parsed.ok && parsed.dump.settings).toEqual({
      ...DEFAULT_SETTINGS,
      sessionLength: 'short',
    });
  });

  it('rejects what it cannot restore safely', () => {
    const good = JSON.parse(createBackupJson(dump(), META)) as Record<string, unknown> & {
      data: Record<string, unknown>;
    };
    const variant = (change: (copy: typeof good) => void) => {
      const copy = structuredClone(good);
      change(copy);
      return parseBackupJson(JSON.stringify(copy), 1);
    };
    expect(parseBackupJson('not json', 1)).toEqual({ ok: false, error: 'notJson' });
    expect(parseBackupJson('{"format":"other"}', 1)).toEqual({ ok: false, error: 'notBackup' });
    expect(variant((c) => (c.formatVersion = 5))).toEqual({ ok: false, error: 'newerFormat' });
    expect(variant((c) => (c.schemaVersion = 2))).toEqual({ ok: false, error: 'newerSchema' });
    expect(variant((c) => (c.data.progress = [{ box: 1 }]))).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(
      variant(
        (c) => (c.data.attempts = [{ sessionId: 's', date: 'd', taskIndex: 0, attemptNo: 3 }]),
      ),
    ).toEqual({
      ok: false,
      error: 'invalid',
    });
    // the planner and the progress table compute with these
    for (const damage of [{ date: '2026-13-45' }, { chosen: undefined }, { target: 7 }]) {
      const copy = variant((c) => {
        Object.assign((c.data.attempts as object[])[0]!, damage);
      });
      expect(copy, JSON.stringify(damage)).toEqual({ ok: false, error: 'invalid' });
    }
    expect(
      variant((c) => {
        (c.data.recordings as { base64: string }[])[0]!.base64 = '!!!';
      }),
    ).toEqual({ ok: false, error: 'invalid' });
    expect(variant((c) => (c.data.sessionState = 'x'))).toEqual({ ok: false, error: 'invalid' });
  });

  it('summarises a dump and names the file by date', () => {
    expect(backupSummary(dump())).toEqual({
      sessions: 2,
      firstDate: '2026-12-01',
      lastDate: '2026-12-03',
      items: 1,
      recordings: 1,
    });
    expect(backupFileName('2026-12-18')).toBe('czytam-z-kotkiem-kopia-2026-12-18.json');
  });
});
