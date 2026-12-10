/**
 * Plays whole sessions for the session tests: start input defaults and a loop that answers every
 * task until the session ends.
 */
import { answerTask, nextTask } from '../../src/engine/session';
import type {
  AttemptLog,
  CheckpointResult,
  EngineContext,
  ItemId,
  SessionEndReason,
  SessionStartInput,
  SessionState,
  Task,
  TaskGrade,
} from '../../src/engine/types';
import { TODAY } from './fixtures';

export function startInput(overrides: Partial<SessionStartInput> = {}): SessionStartInput {
  return {
    id: 's1',
    kind: 'regular',
    today: TODAY,
    now: 0,
    seed: 7,
    length: 'normal',
    progress: {},
    attempts: [],
    sessions: [],
    ...overrides,
  };
}

export interface PlayedSession {
  state: SessionState;
  tasks: Task[];
  /** The stored checkpoint right after each task was planned (index = task index). */
  checkpoints: (CheckpointResult | null)[];
  end: SessionEndReason;
}

/** How the child answers a graded task: its grade and the attempts to log. */
export type Answerer = (
  task: Task,
  state: SessionState,
) => {
  grade: TaskGrade;
  attempts: readonly AttemptLog[];
};

/** The items the child chooses from: choice options, E4 question options, E6 tiles. */
function choicesOf(task: Task): ItemId[] {
  if ('options' in task) return task.options.map((o) => o.item);
  if (task.exercise === 'E4_BLEND') return task.question?.options.map((o) => o.item) ?? [];
  if (task.exercise === 'E6_BUILD_WORD') return task.tiles.map((t) => t.item);
  return [];
}

/**
 * The attempt log of a graded task that gives `grade` (gradeFromAttempts): a right attempt takes
 * the answer (E6: the first slot's part), a wrong one the first other choice.
 */
export function attemptsFor(task: Task, state: SessionState, grade: TaskGrade): AttemptLog[] {
  const expected =
    task.exercise === 'E6_BUILD_WORD' ? (task.tiles[task.solution[0] ?? 0]?.item ?? null) : null;
  const right = expected ?? task.target;
  const options = choicesOf(task);
  const wrong = options.find((id) => id !== right) ?? right;
  const attempt = (attemptNo: 1 | 2, correct: boolean, hintUsed = false): AttemptLog => ({
    at: 0,
    date: state.date,
    sessionId: state.id,
    taskIndex: task.index,
    exercise: task.exercise,
    target: task.target,
    expected,
    chosen: correct ? right : wrong,
    options,
    correct,
    attemptNo,
    hintUsed,
    responseMs: 1500,
    scheduled: task.scheduled,
  });
  switch (grade) {
    case 'correct':
      return [attempt(1, true)];
    case 'hinted':
      return [attempt(1, true, true)];
    case 'secondTry':
      return [attempt(1, false), attempt(2, true)];
    case 'wrong':
      return [attempt(1, false), attempt(2, false)];
  }
}

export const allCorrect: Answerer = (task, state) => ({
  grade: 'correct',
  attempts: attemptsFor(task, state, 'correct'),
});

/** Grades every graded task with `grade(task)` and logs the attempts that give it. */
export function grading(grade: (task: Task) => TaskGrade): Answerer {
  return (task, state) => {
    const g = grade(task);
    return { grade: g, attempts: attemptsFor(task, state, g) };
  };
}

/**
 * Plays `state` to its end: `msPerTask` of active time pass per planned task (25 s keeps the
 * time limit out of the way), ungraded tasks are answered "ungraded".
 */
export function playSession(
  ctx: EngineContext,
  state: SessionState,
  answer: Answerer = allCorrect,
  msPerTask = 25_000,
): PlayedSession {
  let current = state;
  const tasks: Task[] = [];
  const checkpoints: (CheckpointResult | null)[] = [];
  for (let n = 0; n < 200; n++) {
    const next = nextTask(ctx, current, { activeMs: current.tasks.length * msPerTask });
    current = next.state;
    if (next.kind === 'end') return { state: current, tasks, checkpoints, end: next.reason };
    tasks.push(next.task);
    checkpoints.push(current.checkpoint);
    const { grade, attempts } = next.task.graded
      ? answer(next.task, current)
      : { grade: 'ungraded' as const, attempts: [] };
    current = answerTask(ctx, current, {
      taskId: next.task.id,
      answer: grade,
      attempts,
      at: n,
    }).state;
  }
  throw new Error('the session did not end within 200 tasks');
}
