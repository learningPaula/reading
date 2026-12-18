import { describe, expect, it } from 'vitest';
import { localToday } from '../../src/platform/clock';

describe('localToday', () => {
  it('formats the local calendar day', () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localToday(new Date(2026, 11, 18, 0, 0))).toBe('2026-12-18');
  });
});
