import type {
  AttemptLog,
  ContentIndex,
  EpochMs,
  ItemId,
  LocalDate,
  Rng,
  SessionId,
  Task,
  TaskAnswer,
  WordId,
} from '../../src/engine/types';

/** Milliseconds the simulated child needs per attempt. */
export const RESPONSE_MS = 3000;

export function isWordId(id: ItemId): id is WordId {
  return id.startsWith('word:');
}

/** Items of the task's single-choice question, in screen order ([] for E1, E6, E9, demo-only E4). */
export function choiceItems(task: Task): ItemId[] {
  switch (task.exercise) {
    case 'E1_INTRO_LETTER':
    case 'E9_TRACE_LETTER':
    case 'E6_BUILD_WORD':
      return [];
    case 'E4_BLEND':
      return task.question ? task.question.options.map((option) => option.item) : [];
    default:
      return task.options.map((option) => option.item);
  }
}

/** Position of the right answer among choiceItems(task); null when there is no question. */
export function correctChoiceIndex(task: Task): number | null {
  switch (task.exercise) {
    case 'E1_INTRO_LETTER':
    case 'E9_TRACE_LETTER':
    case 'E6_BUILD_WORD':
      return null;
    case 'E4_BLEND':
      return task.question ? task.question.correctIndex : null;
    default:
      return task.correctIndex;
  }
}

export interface ChildContext {
  index: ContentIndex;
  sessionId: SessionId;
  date: LocalDate;
  /** When the task appeared. */
  at: EpochMs;
  /** Probability that the child touches the light bulb where there is one (E7, E8); never by default. */
  bulb?: number;
}

export interface ChildAnswer {
  answer: TaskAnswer;
  attempts: AttemptLog[];
}

/**
 * The simulated child (R3 engine design §12): attempt 1 is right with probability p; after a wrong
 * attempt 1, attempt 2 is right with probability p. A wrong choice is uniform among the other choices;
 * in E6 the slot expects the word's first part and a wrong tap is another tile.
 */
export function answerAsChild(task: Task, p: number, rng: Rng, ctx: ChildContext): ChildAnswer {
  if (!task.graded) return { answer: 'ungraded', attempts: [] };
  const word = task.exercise === 'E6_BUILD_WORD' && isWordId(task.target) ? task.target : null;
  const expected = word === null ? null : (ctx.index.words.get(word)?.parts[0] ?? null);
  const shown =
    task.exercise === 'E6_BUILD_WORD' ? task.tiles.map((tile) => tile.item) : choiceItems(task);
  const right = expected ?? task.target;
  const wrong = shown.filter((item) => item !== right);
  const { bulb = 0 } = ctx;
  const hintUsed = 'hint' in task && bulb > 0 && rng.next() < bulb;

  const attempt = (attemptNo: 1 | 2, correct: boolean): AttemptLog => ({
    at: ctx.at + attemptNo * RESPONSE_MS,
    date: ctx.date,
    sessionId: ctx.sessionId,
    taskIndex: task.index,
    exercise: task.exercise,
    target: task.target,
    expected,
    chosen: correct || wrong.length === 0 ? right : (wrong[rng.int(wrong.length)] ?? right),
    options: shown,
    correct,
    attemptNo,
    hintUsed,
    responseMs: RESPONSE_MS,
    scheduled: task.scheduled,
  });

  if (rng.next() < p) {
    return { answer: hintUsed ? 'hinted' : 'correct', attempts: [attempt(1, true)] };
  }
  const first = attempt(1, false);
  const secondRight = rng.next() < p;
  return {
    answer: secondRight ? 'secondTry' : 'wrong',
    attempts: [first, attempt(2, secondRight)],
  };
}
