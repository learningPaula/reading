import { itemKindOf } from '../content/index';
import { addDays, daysBetween } from './dates';
import type {
  Box,
  DayLedger,
  EngineParams,
  ItemId,
  ItemKind,
  ItemProgress,
  ItemState,
  LetterId,
  LocalDate,
  ProgressMap,
  SmallId,
  TaskGrade,
} from './types';

const BOXES: readonly Box[] = [0, 1, 2, 3, 4, 5];

function toBox(n: number): Box {
  return BOXES[Math.max(0, Math.min(5, Math.trunc(n)))] ?? 0;
}

export function intervalDays(box: Box, params: EngineParams): number {
  return params.leitner.intervalDays[box];
}

/**
 * Days until the next review of an item that has just risen to `box`. In the last box the breaks
 * grow with every further correct answer (14, 28, 56, 60 days): a child who still knows M after a
 * month need not be asked about it every two weeks, and new letters and words get the time. A miss
 * since the last correct day starts them again from 14 days.
 */
function nextInterval(
  progress: ItemProgress,
  startBox: Box,
  box: Box,
  today: LocalDate,
  params: EngineParams,
): number {
  const interval = intervalDays(box, params);
  const last = progress.correctDays.findLast((day) => day < today);
  if (startBox !== 5 || last === undefined) return interval;
  if (progress.recent.some(({ date, correct }) => !correct && date > last)) return interval;
  const { factor, maxDays } = params.leitner.settled;
  return Math.max(interval, Math.min(maxDays, factor * daysBetween(last, today)));
}

/** A new record: box 0 due today, or box known.initialBox for a parent-known letter (Z4). */
export function newProgress(
  id: ItemId,
  kind: ItemKind,
  today: LocalDate,
  by: 'engine' | 'parent',
  params: EngineParams,
): ItemProgress {
  return {
    id,
    kind,
    box: by === 'parent' ? params.known.initialBox : 0,
    dueDate: today,
    introducedAt: today,
    introducedBy: by,
    correctDays: [],
    recent: [],
    gradedCount: 0,
    day: null,
    masteredAt: null,
  };
}

/** Derived, never stored (G5): new / learning / mastered. */
export function itemState(progress: ItemProgress | undefined, params: EngineParams): ItemState {
  if (progress === undefined) return 'new';
  const mastered =
    progress.box >= params.mastery.minBox &&
    progress.correctDays.length >= params.mastery.minCorrectDays;
  return mastered ? 'mastered' : 'learning';
}

export function isDue(progress: ItemProgress, today: LocalDate): boolean {
  return progress.dueDate <= today;
}

/**
 * G5 day ledger. The first graded answer of the day decides: "correct" on a scheduled item
 * raises the box by `up` (at most once a day); "wrong" sets it to max(0, start-of-day box -
 * down) at any time of the session and cancels that day's rise; "hinted" and "secondTry" leave
 * the box alone. Later answers and answers to unscheduled items can therefore only lower the box.
 *
 * `decided`: an earlier session of the day has graded the item. Now it is only practised and the box
 * stays. It could only fall, so the more sessions a child played in a day, the less it would master.
 * The due date stays too, but a miss starts the long breaks of the last box again (`nextInterval`).
 */
export function applyAnswer(
  progress: ItemProgress,
  grade: TaskGrade,
  ctx: { today: LocalDate; scheduled: boolean; decided?: boolean },
  params: EngineParams,
): ItemProgress {
  const { today, scheduled, decided = false } = ctx;
  const ledger: DayLedger =
    progress.day !== null && progress.day.date === today
      ? progress.day
      : { date: today, startBox: progress.box, graded: 0, rose: false, dropped: false };
  const first = ledger.graded === 0;
  let box = progress.box;
  let dueDate = progress.dueDate;
  let rose = ledger.rose;
  let dropped = ledger.dropped;
  if (grade === 'wrong' && !decided) {
    box = toBox(ledger.startBox - params.leitner.down);
    dueDate = addDays(today, params.leitner.afterWrongDueDays);
    rose = false;
    dropped = true;
  } else if (grade === 'correct' && first && scheduled) {
    box = toBox(ledger.startBox + params.leitner.up);
    dueDate = addDays(today, nextInterval(progress, ledger.startBox, box, today, params));
    rose = true;
  } else if (dueDate <= today) {
    dueDate = addDays(today, params.leitner.retryDueDays);
  } else if (grade !== 'correct' && decided) {
    const again = addDays(today, intervalDays(box, params));
    if (again < dueDate) dueDate = again;
  }
  const correct = grade === 'correct';
  const correctDays = correct
    ? [...new Set([...progress.correctDays, today])].sort()
    : progress.correctDays;
  const next: ItemProgress = {
    ...progress,
    box,
    dueDate,
    correctDays,
    recent: [...progress.recent, { date: today, correct }].slice(-params.unlock.window),
    gradedCount: progress.gradedCount + 1,
    day: { date: today, startBox: ledger.startBox, graded: ledger.graded + 1, rose, dropped },
  };
  if (next.masteredAt === null && itemState(next, params) === 'mastered') {
    return { ...next, masteredAt: today };
  }
  return next;
}

/** The records of a progress map (every introduced item), in insertion order. */
export function progressRecords(progress: ProgressMap): ItemProgress[] {
  return Object.values(progress).filter((p): p is ItemProgress => p !== undefined);
}

/** Z4: records for parent-known letters, created once; existing records are never touched. */
export function applyKnownLetters(
  progress: ProgressMap,
  known: readonly (LetterId | SmallId)[],
  today: LocalDate,
  params: EngineParams,
): ProgressMap {
  const out: Partial<Record<ItemId, ItemProgress>> = { ...progress };
  for (const id of known) {
    if (out[id] === undefined) out[id] = newProgress(id, itemKindOf(id), today, 'parent', params);
  }
  return out;
}
