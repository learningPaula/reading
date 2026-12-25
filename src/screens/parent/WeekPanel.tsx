import { useMemo, useState } from 'react';
import { strings } from '../../content/strings.pl';
import { addDays, mondayOf } from '../../engine/dates';
import type {
  AttemptLog,
  ContentIndex,
  EngineContext,
  LocalDate,
  ProgressMap,
  SessionRecord,
} from '../../engine/types';
import {
  firstWeek,
  weeklyReport,
  whatIsNext,
  type NamedItems,
  type NextMaterial,
  type WeeklyReport,
} from '../../engine/weeklyReport';
import styles from './ProgressPanel.module.css';

const s = strings.progress.week;

/** More names than this do not help: the rest is a number. */
const NAMES_SHOWN = 6;

/** "14–20 grudnia", "28 grudnia – 3 stycznia". The days are plain dates, so the zone is fixed. */
const RANGE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const rangeOf = (from: LocalDate, to: LocalDate) =>
  RANGE.formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`));

export interface WeekPanelProps {
  ctx: EngineContext;
  /** The whole content: a week keeps the small letters learned before the parent chose capitals only. */
  index: ContentIndex;
  today: LocalDate;
  progress: ProgressMap;
  attempts: readonly AttemptLog[];
  sessions: readonly SessionRecord[];
}

/** The weekly report: this week first, and every earlier one back to the first session. */
export function WeekPanel({ ctx, index, today, progress, attempts, sessions }: WeekPanelProps) {
  const last = mondayOf(today);
  const first = firstWeek(sessions, today);
  const [monday, setMonday] = useState(last);
  const [week, before] = useMemo(() => {
    const history = { progress, attempts, sessions };
    return [
      weeklyReport(index, history, monday),
      weeklyReport(index, history, addDays(monday, -7)),
    ];
  }, [index, progress, attempts, sessions, monday]);
  const next = monday === last ? whatIsNext(ctx, progress, today) : null;
  const tip = tipFor(week);

  return (
    <div data-testid="week-panel" data-week={monday}>
      <div className={styles.week}>
        <button
          type="button"
          aria-label={s.previous}
          disabled={monday <= first}
          onClick={() => setMonday(addDays(monday, -7))}
        >
          ‹
        </button>
        <h3>{s.title(rangeOf(week.from, week.to))}</h3>
        <button
          type="button"
          aria-label={s.next}
          disabled={monday >= last}
          onClick={() => setMonday(addDays(monday, 7))}
        >
          ›
        </button>
      </div>
      {week.sessions === 0 && <p>{s.none}</p>}
      <dl className={styles.facts}>
        {rowsOf(week, before, next).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {tip !== null && (
        <p className={styles.note} role="note">
          {tip}
        </p>
      )}
    </div>
  );
}

const percentOf = ({ count, correct }: WeeklyReport['tries']) =>
  Math.round((100 * correct) / count);

function some(names: readonly string[]): string {
  const more = names.length - NAMES_SHOWN;
  return names.slice(0, NAMES_SHOWN).join(', ') + (more > 0 ? s.andMore(more) : '');
}

function namesOf(items: NamedItems): string {
  return (['letters', 'small', 'syllables', 'words', 'sentences'] as const)
    .filter((kind) => items[kind].length > 0)
    .map((kind) => `${s.kinds[kind]}: ${some(items[kind])}`)
    .join('; ');
}

function nextOf({ letter, small, syllables, waitsFor, words }: NextMaterial): string {
  const what =
    letter !== null
      ? s.nextLetter(letter)
      : small.length > 0
        ? s.nextSmall(some(small))
        : s.nextSyllables(some(syllables));
  const first = [
    ...(waitsFor.length > 0 ? [s.toSettle(some(waitsFor))] : []),
    ...(words > 0 ? [s.toRead(words)] : []),
  ];
  return what + (first.length > 0 ? s.waitsFor(first) : '');
}

/** Only rows that have something to say. */
function rowsOf(
  week: WeeklyReport,
  before: WeeklyReport,
  next: NextMaterial | null,
): [label: string, value: string][] {
  const earlier = (value: string) => (before.sessions > 0 ? s.before(value) : '');
  const rows: [string, string][] = [];
  if (week.sessions > 0) {
    rows.push([s.rows.days, String(week.days) + earlier(String(before.days))]);
  }
  if (week.sessions > week.days) {
    rows.push([s.rows.sessions, String(week.sessions) + earlier(String(before.sessions))]);
  }
  if (week.tries.count > 0) {
    const percent = s.percent(percentOf(week.tries), week.tries.count);
    const was = before.tries.count > 0 ? earlier(s.shortPercent(percentOf(before.tries))) : '';
    rows.push([s.rows.right, percent + was]);
  }
  rows.push(
    [s.rows.introduced, namesOf(week.introduced)],
    [s.rows.mastered, namesOf(week.mastered)],
    [s.rows.confused, week.confused.map(({ a, b, count }) => s.pair(a, b, count)).join(', ')],
    [s.rows.hard, week.hard.map((h) => s.hard(h.text, h.correct, h.count)).join(', ')],
  );
  if (next !== null) rows.push([s.rows.next, nextOf(next)]);
  return rows.filter(([, value]) => value !== '');
}

/** One thing to play without the tablet, about what was the hardest (or else what is new). */
function tipFor(week: WeeklyReport): string | null {
  const [pair] = week.confused;
  if (pair !== undefined) return s.tips.confused(pair.a, pair.b);
  const [hardest] = week.hard;
  if (hardest?.kind === 'sentence') return s.tips.draw(hardest.text);
  const { letters, small } = week.introduced;
  const [text] = [...(hardest === undefined ? [] : [hardest.text]), ...letters, ...small];
  return text === undefined ? null : s.tips.look(text);
}
