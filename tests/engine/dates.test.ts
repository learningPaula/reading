// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isValidLocalDate } from '../../src/engine/dates';

describe('local dates', () => {
  it('adds days across month, leap-day, DST and year boundaries', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
    expect(addDays('2027-10-31', 1)).toBe('2027-11-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('counts whole days in both directions', () => {
    expect(daysBetween('2027-01-04', '2027-01-18')).toBe(14);
    expect(daysBetween('2027-01-18', '2027-01-04')).toBe(-14);
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
  });

  it('accepts only real calendar days in YYYY-MM-DD form', () => {
    expect(isValidLocalDate('2028-02-29')).toBe(true);
    expect(isValidLocalDate('2027-02-29')).toBe(false);
    expect(isValidLocalDate('2027-1-5')).toBe(false);
    expect(isValidLocalDate('2027-01-05T00:00')).toBe(false);
  });

  it('rejects invalid input instead of guessing', () => {
    expect(() => addDays('2027-02-30', 1)).toThrow(RangeError);
    expect(() => addDays('2027-01-01', 0.5)).toThrow(RangeError);
    expect(() => daysBetween('yesterday', '2027-01-01')).toThrow(RangeError);
  });
});
