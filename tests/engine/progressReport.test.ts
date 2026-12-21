import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import {
  progressReport,
  sessionCalendar,
  typicalSessionMinutes,
} from '../../src/engine/progressReport';
import type { AttemptLog, SessionRecord } from '../../src/engine/types';
import { INDEX, item, masteredItem, progressOf } from './fixtures';

const TODAY = '2027-01-13'; // a Wednesday
const attempt = (over: Partial<AttemptLog>): AttemptLog => ({
  at: 1,
  date: TODAY,
  sessionId: `${TODAY}#1`,
  taskIndex: 0,
  exercise: 'E2_FIND_LETTER',
  target: 'letter:a',
  expected: null,
  chosen: 'letter:a',
  options: [],
  correct: true,
  attemptNo: 1,
  hintUsed: false,
  responseMs: 1000,
  scheduled: true,
  ...over,
});
const report = (progress = progressOf(), attempts: AttemptLog[] = []) =>
  progressReport(INDEX, progress, attempts, TODAY, DEFAULT_ENGINE_PARAMS);
const row = (r: ReturnType<typeof report>, id: string) =>
  [...r.letters, ...r.syllables].find((i) => i.id === id);

describe('progressReport', () => {
  it('lists every letter in program order with its state', () => {
    const r = report(progressOf(masteredItem('letter:a'), item('letter:u')));
    expect(r.letters[0]).toMatchObject({ id: 'letter:a', text: 'A', state: 'mastered' });
    expect(row(r, 'letter:u')?.state).toBe('learning');
    expect(row(r, 'letter:i')?.state).toBe('new');
    expect(r.complete).toBe(false);
  });

  it('counts the last 10 first tries; a hint is not a right answer', () => {
    const old = Array.from({ length: 5 }, () => attempt({ correct: false, chosen: 'letter:u' }));
    const last = [
      ...Array.from({ length: 8 }, () => attempt({})),
      attempt({ hintUsed: true }),
      attempt({ correct: false, chosen: 'letter:u' }),
      attempt({ attemptNo: 2 }), // the second try of the same task
    ];
    const r = report(progressOf(item('letter:a')), [...old, ...last]);
    expect(row(r, 'letter:a')?.tries).toEqual({ count: 10, correct: 8 });
    expect(row(r, 'letter:u')?.tries).toEqual({ count: 0, correct: 0 });
  });

  it('names the two most frequent confusions, in both rows of a pair', () => {
    const wrong = (chosen: 'letter:u' | 'letter:i' | 'letter:o', n: number) =>
      Array.from({ length: n }, () => attempt({ correct: false, chosen }));
    const r = report(progressOf(item('letter:a')), [
      ...wrong('letter:i', 1),
      ...wrong('letter:u', 4),
      ...wrong('letter:o', 2),
      attempt({ date: '2026-12-01', correct: false, chosen: 'letter:i' }),
    ]);
    expect(row(r, 'letter:a')?.confused).toEqual([
      { text: 'U', count: 4 },
      { text: 'O', count: 2 },
    ]);
    expect(row(r, 'letter:u')?.confused).toEqual([{ text: 'A', count: 4 }]);
  });
});

describe('sessionCalendar', () => {
  const session = (id: string, over: Partial<SessionRecord> = {}): SessionRecord => ({
    id,
    date: id.slice(0, 10),
    kind: 'regular',
    length: 'normal',
    startedAt: 1,
    endedAt: 2,
    endReason: 'complete',
    tasks: 20,
    graded: 20,
    correct: 18,
    newStep: null,
    continuedStep: null,
    introduced: [],
    e0: { total: 0, correct: 0 },
    checkpoint: null,
    mastered: [],
    ...over,
  });

  it('shows whole weeks from Monday, today in the last one', () => {
    const weeks = sessionCalendar([], TODAY, 2);
    expect(weeks.map((w) => [w[0]?.date, w[6]?.date])).toEqual([
      ['2027-01-04', '2027-01-10'],
      ['2027-01-11', '2027-01-17'],
    ]);
    expect(weeks[1]?.map((d) => d.future)).toEqual([false, false, false, true, true, true, true]);
    // Sunday belongs to the week before, a Monday starts a new one
    expect(sessionCalendar([], '2027-01-10', 1)[0]?.[6]?.date).toBe('2027-01-10');
    expect(sessionCalendar([], '2027-01-11', 1)[0]?.[0]?.date).toBe('2027-01-11');
  });

  it('counts finished sessions; a replaced one is not a second session', () => {
    const [week] = sessionCalendar(
      [
        session('2027-01-11#1'),
        session('2027-01-11#2', { kind: 'extra' }),
        session('2027-01-12#1', { endReason: 'noMaterial' }),
        session('2027-01-12#2'),
        session('2027-01-13#1', { endedAt: null }),
      ],
      TODAY,
      1,
    );
    expect(week?.slice(0, 4).map((d) => [d.sessions, d.left])).toEqual([
      [2, false],
      [1, false],
      [0, true],
      [0, false],
    ]);
  });

  it('typical time: the median of the last five finished regular sessions', () => {
    const lasting = (id: string, minutes: number, over: Partial<SessionRecord> = {}) =>
      session(id, { startedAt: 0, endedAt: minutes * 60_000, ...over });
    expect(typicalSessionMinutes([])).toBeNull();
    expect(typicalSessionMinutes([lasting('2027-01-01#1', 9, { endedAt: null })])).toBeNull();
    expect(
      typicalSessionMinutes([
        lasting('2027-01-01#1', 60), // older than the last five
        lasting('2027-01-02#1', 7),
        lasting('2027-01-03#1', 90), // left open on the table
        lasting('2027-01-04#1', 6),
        lasting('2027-01-04#2', 2, { kind: 'extra' }),
        lasting('2027-01-05#1', 8),
        lasting('2027-01-06#1', 5),
      ]),
    ).toBe(7);
  });
});
