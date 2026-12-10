/**
 * Plays whole sessions for the session tests: start input defaults and a loop that answers every
 * task until the session ends.
 */
import { answerTask, nextTask } from '../../src/engine/session';
import type {
  AttemptLog,
  CheckpointResult,
  EngineContext,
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

/** How the child answers a graded task: its grade and the attempts to log (may be empty). */
export type Answerer = (
  task: Task,
  state: SessionState,
) => {
  grade: TaskGrade;
  attempts: readonly AttemptLog[];
};

export const allCorrect: Answerer = () => ({ grade: 'correct', attempts: [] });

/** Grades every graded task with `grade(task)`, logging no attempts. */
export function grading(grade: (task: Task) => TaskGrade): Answerer {
  return (task) => ({ grade: grade(task), attempts: [] });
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
