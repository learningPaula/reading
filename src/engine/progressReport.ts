import { isFinished } from './album';
import { addDays, mondayOf } from './dates';
import { itemText } from './ids';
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
  SmallId,
  SyllableId,
} from './types';

/** SPEC §3.5: "% right of the last 10 tries". */
const LAST_TRIES = 10;
/** Confusions named in one row, the most frequent first. */
const CONFUSIONS_SHOWN = 2;

export interface ItemReport {
  id: LetterId | SmallId | SyllableId;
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
  /** Every small letter, in program order; none when the parent wants capitals only (Z5). */
  small: readonly ItemReport[];
  /** Every syllable, in program order. */
  syllables: readonly ItemReport[];
  /** M6: no new steps are left, only reviews. */
  complete: boolean;
}

/** The parent's table (SPEC §3.5). */
export function progressReport(
  index: ContentIndex,
  progress: ProgressMap,
  attempts: readonly AttemptLog[],
  today: LocalDate,
  params: EngineParams,
): ProgressReport {
  const first = new Map<ItemId, AttemptLog[]>();
  // read by session id, and after ten sessions in one day „#10” comes before „#2”
  const byTime = [...attempts].sort((a, b) => a.at - b.at);
  for (const a of byTime) {
    if (a.attemptNo !== 1) continue;
    const list = first.get(a.target);
    if (list === undefined) first.set(a.target, [a]);
    else list.push(a);
  }
  const pairs = confusions(attempts, today, params);

  const report = (id: ItemReport['id']): ItemReport => {
    const tries = (first.get(id) ?? []).slice(-LAST_TRIES);
    return {
      id,
      text: itemText(index, id) ?? '',
      state: itemState(progress[id], params),
      byParent: progress[id]?.introducedBy === 'parent',
      tries: { count: tries.length, correct: tries.filter((a) => a.correct && !a.hintUsed).length },
      confused: [...(pairs.get(id) ?? [])]
        .flatMap(([other, count]) => {
          const label = itemText(index, other);
          return label === null ? [] : [{ text: label, count }];
        })
        .sort((a, b) => b.count - a.count || (a.text < b.text ? -1 : 1))
        .slice(0, CONFUSIONS_SHOWN),
    };
  };

  const { steps } = index.content;
  return {
    letters: steps.flatMap((s) => (s.letter === null ? [] : [report(s.letter)])),
    small: steps.flatMap((s) => s.small.map(report)),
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
  const minutes = sessions
    .filter((s) => s.kind === 'regular' && isFinished(s))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt)
    .slice(-TIMED_SESSIONS)
    .map((s) => ((s.endedAt ?? s.startedAt) - s.startedAt) / 60_000)
    .sort((a, b) => a - b);
  const middle = minutes[Math.floor((minutes.length - 1) / 2)];
  return middle === undefined ? null : Math.max(1, Math.round(middle));
}

export interface CalendarDay {
  date: LocalDate;
  /** Finished sessions that day. */
  sessions: number;
  /** A session was begun and left. */
  left: boolean;
  future: boolean;
}

/** The last `weeks` weeks with today's one at the end, each from Monday to Sunday (SPEC §3.5). */
export function sessionCalendar(
  sessions: readonly SessionRecord[],
  today: LocalDate,
  weeks: number,
): CalendarDay[][] {
  const dates = new Map<LocalDate, { sessions: number; left: boolean }>();
  for (const s of sessions) {
    const day = dates.get(s.date) ?? { sessions: 0, left: false };
    if (isFinished(s)) day.sessions += 1;
    else if (s.endReason !== 'replaced') day.left = true;
    dates.set(s.date, day);
  }
  const start = addDays(mondayOf(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d): CalendarDay => {
      const date = addDays(start, w * 7 + d);
      const day = dates.get(date) ?? { sessions: 0, left: false };
      return { date, ...day, future: date > today };
    }),
  );
}
