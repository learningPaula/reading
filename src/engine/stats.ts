import { itemKindOf } from '../content/index';
import { daysBetween } from './dates';
import type {
  AttemptLog,
  EngineParams,
  ItemId,
  ItemProgress,
  LocalDate,
  SessionRecord,
  SessionState,
  TaskGrade,
} from './types';

/**
 * Task grade from its attempts: attempt 1 right without a hint -> correct; right after a hint
 * (E7 hint button, idle highlight) -> hinted; attempt 1 wrong and attempt 2 right -> secondTry;
 * otherwise wrong. Throws when there is no first attempt.
 */
export function gradeFromAttempts(attempts: readonly AttemptLog[]): TaskGrade {
  const first = attempts.find((a) => a.attemptNo === 1);
  if (first === undefined) throw new Error('gradeFromAttempts: no first attempt');
  if (first.correct) return first.hintUsed ? 'hinted' : 'correct';
  const second = attempts.find((a) => a.attemptNo === 2);
  return second?.correct === true ? 'secondTry' : 'wrong';
}

/** D5 gate numbers of one item: its last unlock.window first attempts. */
export function firstAttemptStats(
  progress: ItemProgress,
  params: EngineParams,
): { count: number; correct: number; accuracy: number } {
  const window = progress.recent.slice(-params.unlock.window);
  const correct = window.filter((a) => a.correct).length;
  return {
    count: window.length,
    correct,
    accuracy: window.length === 0 ? 0 : correct / window.length,
  };
}

/**
 * Confusion pairs (G15): wrong attempts of the last confusionWindowDays days, counted in both
 * directions, same item kind only. E6 attempts pair the expected slot part with the chosen tile.
 */
export function confusions(
  attempts: readonly AttemptLog[],
  today: LocalDate,
  params: EngineParams,
): ReadonlyMap<ItemId, ReadonlyMap<ItemId, number>> {
  const out = new Map<ItemId, Map<ItemId, number>>();
  const add = (from: ItemId, to: ItemId): void => {
    const row = out.get(from) ?? new Map<ItemId, number>();
    row.set(to, (row.get(to) ?? 0) + 1);
    out.set(from, row);
  };
  for (const a of attempts) {
    if (a.correct) continue;
    const age = daysBetween(a.date, today);
    if (age < 0 || age >= params.session.confusionWindowDays) continue;
    const target = a.expected ?? a.target;
    if (target === a.chosen || itemKindOf(target) !== itemKindOf(a.chosen)) continue;
    add(target, a.chosen);
    add(a.chosen, target);
  }
  return out;
}

/** Graded, answered, non-E0 tasks of the session and how many were "correct" (weak day, G6). */
export function sessionAccuracy(state: SessionState): { answers: number; correct: number } {
  let answers = 0;
  let correct = 0;
  for (const { task, result } of state.tasks) {
    if (result === null || !task.graded || result.answer === 'ungraded') continue;
    if (task.exercise === 'E0_FIRST_SOUND_PIC') continue;
    answers += 1;
    if (result.answer === 'correct') correct += 1;
  }
  return { answers, correct };
}

/**
 * E0 side path (G8): done when the last e0.doneSessions sessions that had E0 tasks reach
 * e0.doneAccuracy together over at least e0.doneMinAnswers answers.
 */
export function e0Status(
  sessions: readonly SessionRecord[],
  params: EngineParams,
): { done: boolean; sessionsWithE0: number; accuracy: number | null } {
  const withE0 = sessions
    .filter((s) => s.e0.total > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
  const last = withE0.slice(-params.e0.doneSessions);
  const total = last.reduce((n, s) => n + s.e0.total, 0);
  const correct = last.reduce((n, s) => n + s.e0.correct, 0);
  const accuracy = total === 0 ? null : correct / total;
  const done =
    last.length >= params.e0.doneSessions &&
    total >= params.e0.doneMinAnswers &&
    accuracy !== null &&
    accuracy >= params.e0.doneAccuracy;
  return { done, sessionsWithE0: withE0.length, accuracy };
}
