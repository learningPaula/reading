import { finishedSlots, slotOf } from './album';
import { addDays, daysBetween } from './dates';
import { itemState } from './leitner';
import { programStatus } from './program';
import { confusions } from './stats';
import type {
  AttemptLog,
  ContentIndex,
  EngineParams,
  ItemId,
  ItemState,
  LetterId,
  LocalDate,
  ProgressMap,
  SessionRecord,
  SyllableId,
} from './types';

/** SPEC §3.5: "% right of the last 10 tries". */
const LAST_TRIES = 10;
/** Confusions named in one row, the most frequent first. */
const CONFUSIONS_SHOWN = 2;

export interface ItemReport {
  id: LetterId | SyllableId;
  text: string;
  state: ItemState;
  /** Marked as known by the parent (Z4), not taught by the app. */
  byParent: boolean;
  /** The last first tries (at most LAST_TRIES); right = without a hint, like the Leitner grade. */
  tries: { count: number; correct: number };
  /** Taken for, or chosen instead of, these items (engine window: params.confusionWindowDays). */
  confused: readonly { text: string; count: number }[];
}

export interface ProgressReport {
  /** Every letter, in program order; not met yet = state "new". */
  letters: readonly ItemReport[];
  /** Every syllable, in program order. */
  syllables: readonly ItemReport[];
  /** M6: no new steps are left, only reviews. */
  complete: boolean;
}

/** The parent's table (SPEC §3.5). `attempts` in read order: oldest first. */
export function progressReport(
  index: ContentIndex,
  progress: ProgressMap,
  attempts: readonly AttemptLog[],
  today: LocalDate,
  params: EngineParams,
): ProgressReport {
  const first = new Map<ItemId, AttemptLog[]>();
  for (const a of attempts) {
    if (a.attemptNo !== 1) continue;
    const list = first.get(a.target);
    if (list === undefined) first.set(a.target, [a]);
    else list.push(a);
  }
  const pairs = confusions(attempts, today, params);
  const text = (id: ItemId): string | undefined =>
    index.letters.get(id as LetterId)?.glyph ?? index.syllables.get(id as SyllableId)?.text;

  const report = (id: LetterId | SyllableId): ItemReport => {
    const tries = (first.get(id) ?? []).slice(-LAST_TRIES);
    return {
      id,
      text: text(id) ?? '',
      state: itemState(progress[id], params),
      byParent: progress[id]?.introducedBy === 'parent',
      tries: { count: tries.length, correct: tries.filter((a) => a.correct && !a.hintUsed).length },
      confused: [...(pairs.get(id) ?? [])]
        .flatMap(([other, count]) => {
          const label = text(other);
          return label === undefined ? [] : [{ text: label, count }];
        })
        .sort((a, b) => b.count - a.count || (a.text < b.text ? -1 : 1))
        .slice(0, CONFUSIONS_SHOWN),
    };
  };

  const { steps } = index.content;
  return {
    letters: steps.flatMap((s) => (s.letter === null ? [] : [report(s.letter)])),
    syllables: steps.flatMap((s) => s.syllables.map(report)),
    complete: programStatus(index, progress).adventureComplete,
  };
}

/** Sessions behind the typical time (criterion 13.3: at least 5 real sessions). */
const TIMED_SESSIONS = 5;

/**
 * Median minutes of the last finished regular sessions, null when there are none. From start to
 * reward, breaks included: the median hides a single session left for an hour.
 */
export function typicalSessionMinutes(sessions: readonly SessionRecord[]): number | null {
  const finished = finishedSlots(sessions);
  const byDay = new Map<string, SessionRecord>();
  for (const s of sessions) {
    if (s.kind !== 'regular' || !finished.has(slotOf(s))) continue;
    const other = byDay.get(s.date);
    // of a session that was replaced and the one that replaced it, the later one was played to the end
    if (other === undefined || s.startedAt > other.startedAt) byDay.set(s.date, s);
  }
  const minutes = [...byDay.values()]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(-TIMED_SESSIONS)
    .map((s) => ((s.endedAt ?? s.startedAt) - s.startedAt) / 60_000)
    .sort((a, b) => a - b);
  const middle = minutes[Math.floor((minutes.length - 1) / 2)];
  return middle === undefined ? null : Math.max(1, Math.round(middle));
}

export interface CalendarDay {
  date: LocalDate;
  /** Finished sessions that day (2 = with the extra one). */
  sessions: number;
  /** A session was begun and left. */
  left: boolean;
  future: boolean;
}

/** A Monday: weeks start on Mondays in Poland. */
const SOME_MONDAY: LocalDate = '1970-01-05';

/** The last `weeks` weeks with today's one at the end, each from Monday to Sunday (SPEC §3.5). */
export function sessionCalendar(
  sessions: readonly SessionRecord[],
  today: LocalDate,
  weeks: number,
): CalendarDay[][] {
  const finished = finishedSlots(sessions);
  const dates = new Map<LocalDate, { sessions: number; left: boolean }>();
  for (const slot of new Set(sessions.map(slotOf))) {
    const date = slot.slice(0, 10);
    const day = dates.get(date) ?? { sessions: 0, left: false };
    if (finished.has(slot)) day.sessions += 1;
    else day.left = true;
    dates.set(date, day);
  }
  const weekday = ((daysBetween(SOME_MONDAY, today) % 7) + 7) % 7;
  const start = addDays(today, -weekday - 7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d): CalendarDay => {
      const date = addDays(start, w * 7 + d);
      const day = dates.get(date) ?? { sessions: 0, left: false };
      return { date, ...day, future: date > today };
    }),
  );
}
