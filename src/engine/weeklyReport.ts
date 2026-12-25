import { isFinished } from './album';
import { addDays, mondayOf } from './dates';
import { itemKindOf } from '../content/index';
import { itemText } from './ids';
import { evaluateGate, programStatus, wordsToMeet } from './program';
import type {
  AttemptLog,
  ContentIndex,
  EngineContext,
  ItemId,
  ItemKind,
  ItemProgress,
  LocalDate,
  ProgressMap,
  SessionRecord,
} from './types';

/**
 * The weekly report for the parent (SPEC §11, "Po MVP"). Like the calendar it is worked out from
 * what is stored and never stored itself, so it can be read for any week since the first session.
 */

/** One wrong choice is a slip; a pair mixed up twice in a week is worth telling. */
const CONFUSED_MIN = 2;
const CONFUSED_SHOWN = 3;
/** Fewer tries than this say nothing about an item. */
const HARD_MIN_TRIES = 3;
/** "Hard": fewer right answers than this (the weak-day limit of the engine, D5). */
const HARD_BELOW = 0.6;
const HARD_SHOWN = 3;

/** Texts in program order. */
export interface NamedItems {
  letters: readonly string[];
  small: readonly string[];
  syllables: readonly string[];
  words: readonly string[];
  /** Without the full stop: they stand in a list. */
  sentences: readonly string[];
}

export interface WeeklyReport {
  /** Monday and Sunday. */
  from: LocalDate;
  to: LocalDate;
  /** Days with a finished session. */
  days: number;
  /** Finished sessions, however many a day, the extra ones included. */
  sessions: number;
  /** First tries of everything but E0; right = without a hint, like everywhere else. */
  tries: { count: number; correct: number };
  /** Introduced by the program that week. */
  introduced: NamedItems;
  /** Got their sticker that week (`masteredAt` is never taken back). */
  mastered: NamedItems;
  /** Mixed up at least twice that week, in either direction. */
  confused: readonly { a: string; b: string; count: number }[];
  /** The items with the fewest right answers. */
  hard: readonly { text: string; kind: ItemKind; count: number; correct: number }[];
}

interface History {
  progress: ProgressMap;
  attempts: readonly AttemptLog[];
  sessions: readonly SessionRecord[];
}

/** Monday of the earliest week a report can be read for. */
export function firstWeek(sessions: readonly SessionRecord[], today: LocalDate): LocalDate {
  return sessions.reduce((first, { date }) => {
    const monday = mondayOf(date);
    return monday < first ? monday : first;
  }, mondayOf(today));
}

/** An item in a list. */
function nameOf(index: ContentIndex, id: ItemId): string | null {
  return itemText(index, id)?.replace(/\.$/, '') ?? null;
}

export function weeklyReport(
  index: ContentIndex,
  { progress, attempts, sessions }: History,
  monday: LocalDate,
): WeeklyReport {
  const to = addDays(monday, 6);
  const inWeek = (date: LocalDate | null): boolean => date !== null && date >= monday && date <= to;

  const finished = sessions.filter((s) => isFinished(s) && inWeek(s.date)).map((s) => s.date);
  const named = (when: (p: ItemProgress) => LocalDate | null): NamedItems => {
    const texts = (items: readonly { id: ItemId }[]): string[] =>
      items.flatMap(({ id }) => {
        const p = progress[id];
        const text = nameOf(index, id);
        return p !== undefined && text !== null && inWeek(when(p)) ? [text] : [];
      });
    return {
      letters: texts(index.content.letters),
      small: texts(index.content.smallLetters),
      syllables: texts(index.content.syllables),
      words: texts(index.content.words),
      sentences: texts(index.content.sentences),
    };
  };

  const tried = new Map<ItemId, { count: number; correct: number }>();
  const pairs = new Map<string, { a: string; b: string; count: number }>();
  for (const attempt of attempts) {
    if (!inWeek(attempt.date) || attempt.exercise === 'E0_FIRST_SOUND_PIC') continue;
    if (attempt.attemptNo === 1) {
      const tries = tried.get(attempt.target) ?? { count: 0, correct: 0 };
      tries.count += 1;
      if (attempt.correct && !attempt.hintUsed) tries.correct += 1;
      tried.set(attempt.target, tries);
    }
    const wanted = attempt.expected ?? attempt.target;
    if (attempt.correct || itemKindOf(wanted) !== itemKindOf(attempt.chosen)) continue;
    const [a, b] = [itemText(index, wanted), itemText(index, attempt.chosen)].sort();
    if (a == null || b == null || a === b) continue;
    const pair = pairs.get(`${a} ${b}`) ?? { a, b, count: 0 };
    pair.count += 1;
    pairs.set(`${a} ${b}`, pair);
  }

  const all = [...tried.values()];
  const share = (t: { count: number; correct: number }) => t.correct / t.count;
  return {
    from: monday,
    to,
    days: new Set(finished).size,
    sessions: finished.length,
    tries: {
      count: all.reduce((n, t) => n + t.count, 0),
      correct: all.reduce((n, t) => n + t.correct, 0),
    },
    introduced: named((p) => (p.introducedBy === 'engine' ? p.introducedAt : null)),
    mastered: named((p) => p.masteredAt),
    confused: [...pairs.values()]
      .filter((pair) => pair.count >= CONFUSED_MIN)
      .sort((x, y) => y.count - x.count || (x.a < y.a ? -1 : 1))
      .slice(0, CONFUSED_SHOWN),
    hard: [...tried]
      .flatMap(([id, t]) => {
        const text = nameOf(index, id);
        return text === null ? [] : [{ text, kind: itemKindOf(id), ...t }];
      })
      .filter((t) => t.count >= HARD_MIN_TRIES && share(t) < HARD_BELOW)
      .sort((x, y) => share(x) - share(y) || y.count - x.count)
      .slice(0, HARD_SHOWN),
  };
}

export interface NextMaterial {
  /** The next new letter; null when only small letters or syllables come. */
  letter: string | null;
  small: readonly string[];
  syllables: readonly string[];
  /** Has to settle first (the gate, D5). */
  waitsFor: readonly string[];
  /** Words with the last new letter still to be met first (unlock.wordsOfLastStep). */
  words: number;
}

/** What the program brings next, null at its end (M6). For the parent only. */
export function whatIsNext(
  { index, params, audio }: EngineContext,
  progress: ProgressMap,
  today: LocalDate,
): NextMaterial | null {
  const { nextStep, continuation, currentLevel } = programStatus(index, progress);
  if (nextStep === null) return null;
  const texts = (ids: readonly ItemId[]): string[] =>
    ids.flatMap((id) => {
      const text = itemText(index, id);
      return text === null ? [] : [text];
    });
  const { letter, small, syllables } = nextStep.step;
  const toMeet = (ids: readonly ItemId[]) => texts(ids.filter((id) => progress[id] === undefined));
  const gate = continuation ? [] : evaluateGate(index, progress, currentLevel, params).items;
  return {
    letter: letter === null || progress[letter] !== undefined ? null : itemText(index, letter),
    small: toMeet(small),
    syllables: toMeet(syllables),
    waitsFor: texts(gate.filter((item) => !item.pass).map((item) => item.id)),
    words: continuation ? 0 : wordsToMeet({ index, progress, audio, params }, today),
  };
}
