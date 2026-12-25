// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  compareAttempts,
  DEFAULT_SETTINGS,
  errorName,
  isArrayBuffer,
  normalizeSettings,
  progressMapOf,
  type Settings,
} from '../../src/storage/types';
import { attemptRecord, progressRecord } from './fixtures';

describe('storage types', () => {
  it("fills settings fields missing from an older record with today's defaults", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ sessionLength: 'short', volume: 0.5 })).toEqual({
      ...DEFAULT_SETTINGS,
      sessionLength: 'short',
      volume: 0.5,
    });
  });

  it('sets no limit of sessions a day, also on a tablet that had one before the setting came', () => {
    const before: Partial<Settings> = { ...DEFAULT_SETTINGS };
    delete before.oneSessionADay;
    expect(normalizeSettings(before).oneSessionADay).toBe(false);
    expect(normalizeSettings({ oneSessionADay: true }).oneSessionADay).toBe(true);
  });

  it('recognises an ArrayBuffer without instanceof; a Blob or a view is not one', () => {
    expect(isArrayBuffer(new ArrayBuffer(2))).toBe(true);
    expect(isArrayBuffer(new Uint8Array(2))).toBe(false);
    expect(isArrayBuffer(new Blob(['ab']))).toBe(false);
    expect(isArrayBuffer({ byteLength: 2 })).toBe(false);
  });

  it('names errors by their name property', () => {
    expect(errorName(new DOMException('full', 'QuotaExceededError'))).toBe('QuotaExceededError');
    expect(errorName(new TypeError('x'))).toBe('TypeError');
    expect(errorName('a string')).toBe('Error');
  });

  it('orders attempts like the byDate index: date, session, task, attempt', () => {
    const attempts = [
      attemptRecord('2026-12-10', '2026-12-10#1', 2, 2),
      attemptRecord('2026-12-09', '2026-12-09#2', 0),
      attemptRecord('2026-12-10', '2026-12-10#1', 2, 1),
      attemptRecord('2026-12-09', '2026-12-09#1', 5),
    ];
    expect(
      [...attempts].sort(compareAttempts).map((a) => [a.sessionId, a.taskIndex, a.attemptNo]),
    ).toEqual([
      ['2026-12-09#1', 5, 1],
      ['2026-12-09#2', 0, 1],
      ['2026-12-10#1', 2, 1],
      ['2026-12-10#1', 2, 2],
    ]);
  });

  it('turns the stored progress list into the engine progress map', () => {
    const m = progressRecord('letter:m');
    const ma = progressRecord('syl:ma', 0);
    expect(progressMapOf([m, ma])).toEqual({ 'letter:m': m, 'syl:ma': ma });
  });
});
