import type { LocalDate } from './types';

const DAY_MS = 86_400_000;
const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Local calendar days are plain "YYYY-MM-DD" strings. Arithmetic runs on UTC midnights of the
 * string itself, so it never depends on the device time zone or on daylight-saving changes.
 */
function utcMidnight(date: string): number | null {
  const match = LOCAL_DATE.exec(date);
  if (!match) return null;
  const [, year, month, day] = match;
  return Date.UTC(Number(year), Number(month) - 1, Number(day));
}

function toIsoDay(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isValidLocalDate(value: string): boolean {
  const ms = utcMidnight(value);
  return ms !== null && toIsoDay(ms) === value;
}

function requireDate(date: LocalDate): number {
  const ms = utcMidnight(date);
  if (ms === null || toIsoDay(ms) !== date) throw new RangeError(`not a local date: ${date}`);
  return ms;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  if (!Number.isInteger(days)) throw new RangeError(`days must be an integer, got ${days}`);
  return toIsoDay(requireDate(date) + days * DAY_MS);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((requireDate(to) - requireDate(from)) / DAY_MS);
}

/** A Monday: weeks start on Mondays in Poland. */
const SOME_MONDAY: LocalDate = '1970-01-05';

/** The Monday of the week that the day belongs to. */
export function mondayOf(date: LocalDate): LocalDate {
  const weekday = ((daysBetween(SOME_MONDAY, date) % 7) + 7) % 7;
  return addDays(date, -weekday);
}
