/**
 * What one task does with the child's taps (SPEC §4, G28, G29), as pure functions: the screens
 * keep the state, play sounds for the outcomes and hand `taskResult()` to the engine.
 *
 * Choice tasks (E0, E2, E3, E5, E7 and the E4 question): a right first tap ends the task. The
 * first wrong tap greys that option out; the second wrong tap makes the right option pulse and
 * only it reacts then (grade "wrong"). An idle hint (third prompt repeat) or the E7 hint button
 * makes a later right answer "hinted"; only the idle hint also highlights the right option.
 * E6: a tapped tile goes into the first empty slot, a dragged one into the slot it is dropped on,
 * when it is that slot's part; otherwise it goes back (G29: counts as the first error); after the
 * second error the right tile pulses.
 */
import type {
  AttemptLog,
  ExerciseId,
  ItemId,
  LocalDate,
  SessionId,
  TaskGrade,
  TaskResult,
} from '../engine/types';

/** Prompt repeats after which the right option is highlighted (SPEC §4: "po 3 powtórzeniach"). */
export const IDLE_REPEATS_BEFORE_HINT = 3;

export interface AttemptMeta {
  sessionId: SessionId;
  date: LocalDate;
  taskIndex: number;
  exercise: ExerciseId;
  target: ItemId;
  scheduled: boolean;
}

interface Tracking {
  meta: AttemptMeta;
  /** When the child could start answering (the prompt ended), epoch ms. */
  shownAt: number;
  attempts: readonly AttemptLog[];
  /** A hint was given (E7 button or idle highlight) before the answer. */
  hinted: boolean;
  /** The idle hint: the right option is highlighted (the E7 button only reads the parts). */
  reveal: boolean;
  /** Second error made: only the right option reacts. */
  forced: boolean;
  /** Idle prompt repeats so far. */
  idleRepeats: number;
  /** Set when the task is finished. */
  grade: TaskGrade | null;
}

export interface ChoiceState extends Tracking {
  kind: 'choice';
  options: readonly ItemId[];
  correctIndex: number;
  /** Options greyed out after a wrong tap. */
  disabled: readonly number[];
}

export interface BuildState extends Tracking {
  kind: 'build';
  tiles: readonly ItemId[];
  /** The part expected in each slot, left to right. */
  slots: readonly ItemId[];
  /** Tile index placed in each slot, null while empty. */
  placed: readonly (number | null)[];
}

export type TapOutcome =
  /** Not a valid tap now (greyed option, another option while forced, finished task). */
  | 'ignored'
  /** E6: the tile went into its slot; the word is not complete yet. */
  | 'placed'
  /** Finished with a right answer: graded correct, hinted or secondTry. */
  | 'right'
  | 'wrong1'
  | 'wrong2'
  /** The forced right tap after two errors: finished, graded wrong. */
  | 'forcedRight';

/**
 * `prior`: attempts of this same task stored before the session was interrupted. The errors stay
 * made, so an interruption never turns a wrong answer into a right one. Storing an error may have
 * failed, so they are numbered again: a gap would make every later answer invalid.
 */
function track(
  meta: AttemptMeta,
  shownAt: number,
  prior: readonly AttemptLog[],
  hinted: boolean,
): Tracking {
  const attempts = prior
    .filter((a) => !a.correct)
    .slice(0, 2)
    .map((a, i): AttemptLog => ({ ...a, attemptNo: i === 0 ? 1 : 2 }));
  return {
    meta,
    shownAt,
    attempts,
    hinted: hinted || attempts.some((a) => a.hintUsed),
    reveal: false,
    forced: attempts.length === 2,
    idleRepeats: 0,
    grade: null,
  };
}

export function createChoice(
  meta: AttemptMeta,
  options: readonly ItemId[],
  correctIndex: number,
  shownAt: number,
  prior: readonly AttemptLog[] = [],
  hinted = false,
): ChoiceState {
  const tracking = track(meta, shownAt, prior, hinted);
  const disabled = tracking.attempts.map((a) => options.indexOf(a.chosen)).filter((i) => i !== -1);
  return { ...tracking, kind: 'choice', options, correctIndex, disabled };
}

export function createBuild(
  meta: AttemptMeta,
  tiles: readonly ItemId[],
  solution: readonly number[],
  shownAt: number,
  prior: readonly AttemptLog[] = [],
  hinted = false,
): BuildState {
  const slots = solution.map((tile) => {
    const item = tiles[tile];
    if (item === undefined) throw new Error(`createBuild: no tile ${String(tile)}`);
    return item;
  });
  return {
    ...track(meta, shownAt, prior, hinted),
    kind: 'build',
    tiles,
    slots,
    placed: slots.map(() => null),
  };
}

function attempt(
  s: Tracking,
  attemptNo: 1 | 2,
  chosen: ItemId,
  correct: boolean,
  options: readonly ItemId[],
  expected: ItemId | null,
  at: number,
): AttemptLog {
  return {
    at,
    date: s.meta.date,
    sessionId: s.meta.sessionId,
    taskIndex: s.meta.taskIndex,
    exercise: s.meta.exercise,
    target: s.meta.target,
    expected,
    chosen,
    options,
    correct,
    attemptNo,
    hintUsed: s.hinted,
    responseMs: Math.max(0, Math.round(at - s.shownAt)),
    scheduled: s.meta.scheduled,
  };
}

/** Grade of the attempts so far (same rule as the engine's gradeFromAttempts). */
function gradeOf(attempts: readonly AttemptLog[]): TaskGrade {
  const [first, second] = attempts;
  if (first === undefined) throw new Error('gradeOf: no attempt');
  if (first.correct) return first.hintUsed ? 'hinted' : 'correct';
  return second?.correct === true ? 'secondTry' : 'wrong';
}

/* ------------------------------------------------------------------ choice */

export function choiceTap(
  s: ChoiceState,
  index: number,
  at: number,
): { state: ChoiceState; outcome: TapOutcome } {
  const chosen = s.options[index];
  if (s.grade !== null || chosen === undefined || s.disabled.includes(index)) {
    return { state: s, outcome: 'ignored' };
  }
  const right = index === s.correctIndex;
  if (s.forced) {
    return right
      ? { state: { ...s, grade: 'wrong' }, outcome: 'forcedRight' }
      : { state: s, outcome: 'ignored' };
  }
  const attemptNo = s.attempts.length === 0 ? 1 : 2;
  const attempts = [...s.attempts, attempt(s, attemptNo, chosen, right, s.options, null, at)];
  if (right) return { state: { ...s, attempts, grade: gradeOf(attempts) }, outcome: 'right' };
  if (attemptNo === 1) {
    return { state: { ...s, attempts, disabled: [...s.disabled, index] }, outcome: 'wrong1' };
  }
  return {
    state: { ...s, attempts, disabled: [...s.disabled, index], forced: true },
    outcome: 'wrong2',
  };
}

/* ------------------------------------------------------------------ build (E6) */

/** The slot the next tile goes into, or null when the word is complete. */
export function currentSlot(s: BuildState): number | null {
  const slot = s.placed.indexOf(null);
  return slot === -1 ? null : slot;
}

/** The tile that is right for the current slot (pulses when forced or hinted). */
export function rightTile(s: BuildState): number | null {
  const slot = currentSlot(s);
  if (slot === null) return null;
  const used = new Set(s.placed.filter((t): t is number => t !== null));
  const index = s.tiles.findIndex((item, i) => !used.has(i) && item === s.slots[slot]);
  return index === -1 ? null : index;
}

type BuildResult = { state: BuildState; outcome: TapOutcome };

/** A tapped tile goes to the first empty slot. */
export function buildTap(s: BuildState, index: number, at: number): BuildResult {
  return placeTile(s, index, currentSlot(s), at);
}

/**
 * A tile dropped on an empty slot is judged against THAT slot: DY on the second slot of LODY is
 * right even while the first is empty. After two errors only the pulsing tile counts, and it goes
 * to its own slot whichever slot it was dropped on.
 */
export function buildDrop(s: BuildState, index: number, slot: number, at: number): BuildResult {
  return placeTile(s, index, s.forced ? currentSlot(s) : slot, at);
}

function placeTile(s: BuildState, index: number, slot: number | null, at: number): BuildResult {
  const item = s.tiles[index];
  if (
    s.grade !== null ||
    item === undefined ||
    slot === null ||
    s.placed[slot] !== null ||
    s.placed.includes(index)
  ) {
    return { state: s, outcome: 'ignored' };
  }
  if (s.forced && index !== rightTile(s)) return { state: s, outcome: 'ignored' };
  const expected = s.slots[slot] ?? null;
  if (item !== expected) {
    const attemptNo = s.attempts.length === 0 ? 1 : 2;
    const attempts = [...s.attempts, attempt(s, attemptNo, item, false, s.tiles, expected, at)];
    return attemptNo === 1
      ? { state: { ...s, attempts }, outcome: 'wrong1' }
      : { state: { ...s, attempts, forced: true }, outcome: 'wrong2' };
  }
  const placed = s.placed.map((t, i) => (i === slot ? index : t));
  if (placed.includes(null)) return { state: { ...s, placed }, outcome: 'placed' };
  if (s.forced) return { state: { ...s, placed, grade: 'wrong' }, outcome: 'forcedRight' };
  // Complete without a decisive error in this attempt: log it on the first slot (AttemptLog doc).
  const first = s.slots[0] ?? item;
  const attemptNo = s.attempts.length === 0 ? 1 : 2;
  const attempts = [...s.attempts, attempt(s, attemptNo, first, true, s.tiles, first, at)];
  return { state: { ...s, placed, attempts, grade: gradeOf(attempts) }, outcome: 'right' };
}

/* ------------------------------------------------------------------ both */

export type TaskInteraction = ChoiceState | BuildState;

/** Index of the option or tile to highlight now, or null. */
export function highlighted(s: TaskInteraction): number | null {
  if (s.grade !== null || !(s.forced || s.reveal)) return null;
  return s.kind === 'choice' ? s.correctIndex : rightTile(s);
}

/**
 * The child did nothing for the idle time (8 s after the prompt ended): repeat the prompt; at the
 * IDLE_REPEATS_BEFORE_HINT-th repeat the right answer is highlighted and the answer counts as hinted.
 */
export function idle<S extends TaskInteraction>(s: S): { state: S; hint: boolean } {
  if (s.grade !== null) return { state: s, hint: false };
  const idleRepeats = s.idleRepeats + 1;
  const hint = idleRepeats >= IDLE_REPEATS_BEFORE_HINT && !s.reveal && !s.forced;
  return {
    state: { ...s, idleRepeats, hinted: s.hinted || hint, reveal: s.reveal || hint },
    hint,
  };
}

/** E7 hint button (the word's parts read one by one): a right answer then counts as hinted. */
export function applyHint<S extends TaskInteraction>(s: S): S {
  return s.grade !== null ? s : { ...s, hinted: true };
}

/** The result for answerTask; throws while the task is not finished. */
export function taskResult(taskId: string, s: TaskInteraction, at: number): TaskResult {
  if (s.grade === null) throw new Error(`taskResult: ${taskId} is not finished`);
  return { taskId, answer: s.grade, attempts: s.attempts, at };
}

/** An ungraded task (E1, an E4 without a question) is finished without attempts. */
export function ungradedResult(taskId: string, at: number): TaskResult {
  return { taskId, answer: 'ungraded', attempts: [], at };
}
