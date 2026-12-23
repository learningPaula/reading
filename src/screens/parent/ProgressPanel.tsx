import { useContext, useEffect, useState } from 'react';
import { strings } from '../../content/strings.pl';
import {
  progressReport,
  sessionCalendar,
  typicalSessionMinutes,
  type CalendarDay,
  type ItemReport,
  type ProgressReport,
} from '../../engine/progressReport';
import { waitsForRecordings } from '../../engine/program';
import { contextFor, withKnownLetters } from '../../session/runner';
import { RunnerDepsContext } from '../../session/runnerDeps';
import { withLimit } from '../../storage/withLimit';
import { progressMapOf } from '../../storage/types';
import styles from './ProgressPanel.module.css';
import { WeekPanel, type WeekPanelProps } from './WeekPanel';

const s = strings.progress;

/** Before every stored date: the table needs all tries, however long ago they were. */
const ALL_ATTEMPTS = '0000-01-01';
const WEEKS = 6;

interface Data {
  report: ProgressReport;
  /** The next step of the program waits for recordings (G9). */
  waiting: boolean;
  calendar: CalendarDay[][];
  sessions: number;
  minutes: number | null;
  childName: string;
  week: WeekPanelProps;
}

const VIEWS = ['week', 'letters', 'small', 'syllables'] as const;
type View = (typeof VIEWS)[number];

/** What the child knows, mixes up and when it practised (SPEC §3.5), and the weekly report. */
export function ProgressPanel() {
  const deps = useContext(RunnerDepsContext);
  const [data, setData] = useState<Data | 'error' | null>(null);
  /** null: the parent has not chosen yet. */
  const [chosen, setChosen] = useState<View | null>(null);

  useEffect(() => {
    if (deps === null) return;
    let alive = true;
    const today = deps.today();
    withLimit(deps.repository.loadSnapshot(ALL_ATTEMPTS))
      .then(({ progress, attempts, sessions, settings }) => {
        if (!alive) return;
        const ctx = contextFor(deps.ctx, settings);
        const known = withKnownLetters(ctx, progressMapOf(progress), settings, today);
        const calendar = sessionCalendar(sessions, today, WEEKS);
        const { index, params, audio } = ctx;
        setData({
          report: progressReport(index, known, attempts, today, params),
          waiting: waitsForRecordings(index, known, audio, params),
          calendar,
          sessions: calendar.flat().reduce((n, day) => n + day.sessions, 0),
          minutes: typicalSessionMinutes(sessions),
          childName: settings.childName,
          week: { ctx, index: deps.ctx.index, today, progress: known, attempts, sessions },
        });
      })
      // also when the report cannot be computed from a damaged record
      .catch(() => {
        if (alive) setData('error');
      });
    return () => {
      alive = false;
    };
  }, [deps]);

  if (deps === null || data === 'error') return <p role="alert">{s.unavailable}</p>;
  if (data === null) return null;
  const { report } = data;
  const count = (state: ItemReport['state']) =>
    report.letters.filter((l) => l.state === state).length;
  const metOf = (items: readonly ItemReport[]) => items.filter((i) => i.state !== 'new');
  const met = metOf(report.syllables);
  // before the first session a report has nothing to say
  const shown = chosen ?? (data.week.sessions.length > 0 ? 'week' : 'letters');
  const labels: Record<View, string> = {
    week: s.week.tab,
    letters: s.letters,
    small: s.small(metOf(report.small).length, report.small.length),
    syllables: s.syllables(met.length, report.syllables.length),
  };
  const items = { letters: report.letters, small: report.small, syllables: met };

  return (
    <section className={styles.panel} aria-labelledby="progress-title" data-testid="progress-panel">
      <div className={styles.table}>
        <h2 id="progress-title">{s.title(data.childName)}</h2>
        <p data-testid="progress-summary">
          {s.summary(count('mastered'), count('learning'), report.letters.length)}
        </p>
        {report.complete && (
          <p className={styles.note} role="note" data-testid="adventure-complete">
            {s.complete}
          </p>
        )}
        {data.waiting && (
          <p className={styles.note} role="note" data-testid="progress-waiting">
            {s.waiting}
          </p>
        )}
        <div className={styles.switch}>
          {VIEWS.filter((id) => id !== 'small' || report.small.length > 0).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={shown === id}
              onClick={() => setChosen(id)}
            >
              {labels[id]}
            </button>
          ))}
        </div>
        {shown === 'week' ? (
          <WeekPanel {...data.week} />
        ) : (
          <ItemTable
            items={items[shown]}
            legend={s.legend(deps.ctx.params.session.confusionWindowDays)}
          />
        )}
      </div>
      <Calendar weeks={data.calendar} sessions={data.sessions} minutes={data.minutes} />
    </section>
  );
}

function ItemTable({ items, legend }: { items: readonly ItemReport[]; legend: string }) {
  if (items.length === 0) return <p>{s.noSyllables}</p>;
  return (
    <>
      <table>
        <thead>
          <tr>
            {s.columns.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <Row key={item.id} item={item} />
          ))}
        </tbody>
      </table>
      <p className={styles.small}>{legend}</p>
    </>
  );
}

function Row({ item }: { item: ItemReport }) {
  const { count, correct } = item.tries;
  return (
    <tr data-testid={`progress-${item.id}`} data-state={item.state}>
      <th scope="row">{item.text}</th>
      <td>
        <span className={styles.state}>{s.states[item.state]}</span>
        {item.byParent && <span className={styles.small}> {s.byParent}</span>}
      </td>
      <td>{count === 0 ? '–' : s.tries(Math.round((100 * correct) / count), correct, count)}</td>
      <td>
        {item.confused.length === 0
          ? '–'
          : item.confused.map((c) => s.confused(c.text, c.count)).join(', ')}
      </td>
    </tr>
  );
}

interface CalendarProps {
  weeks: CalendarDay[][];
  sessions: number;
  minutes: number | null;
}

function Calendar({ weeks, sessions, minutes }: CalendarProps) {
  return (
    <div className={styles.calendar}>
      <h2>{s.calendarTitle}</h2>
      <p>
        {s.calendarSummary(sessions, weeks.length)}
        {minutes !== null && ` ${s.typicalTime(minutes)}`}
      </p>
      <table data-testid="session-calendar">
        <thead>
          <tr>
            {s.weekdays.map((day) => (
              <th key={day} scope="col">
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]?.date}>
              {week.map((day) => (
                <td
                  key={day.date}
                  data-date={day.date}
                  data-day={
                    day.future ? 'future' : day.sessions > 0 ? 'done' : day.left ? 'left' : 'none'
                  }
                  title={s.day(day.sessions, day.left)}
                >
                  {Number(day.date.slice(8))}
                  {/^\d{4}-\d{2}-01$/.test(day.date) && <small>.{day.date.slice(5, 7)}</small>}
                  {day.sessions > 1 && <small> ×{day.sessions}</small>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.small}>{s.calendarLegend}</p>
    </div>
  );
}
