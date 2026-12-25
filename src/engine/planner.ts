import { exercisesFor } from './eligibility';
import { isLetterId, isSmallId } from './ids';
import { itemState, progressRecords } from './leitner';
import { confusions, e0Status } from './stats';
import { buildTask } from './taskBuilder';
import type {
  EngineContext,
  EngineParams,
  ExerciseId,
  ItemId,
  ItemProgress,
  PlanningView,
  Rng,
  SessionState,
  StepId,
  Task,
  TaskSource,
  WordId,
} from './types';

/**
 * Working set of one nextTask call. `state` is replaced (never mutated) while planning: the block
 * queue is consumed and the checkpoint stored. `view` is fixed: progress does not change while a
 * task is planned.
 */
export interface Planner {
  readonly ctx: EngineContext;
  state: SessionState;
  readonly view: PlanningView;
  readonly rng: Rng;
  /** Index of the task being planned. */
  readonly i: number;
  /** Due (or new) at the session start: the first answer of the day may raise the box (G5). */
  readonly scheduled: ReadonlySet<ItemId>;
}

/** A possible task target and why it is planned. */
export interface Candidate {
  item: ItemId;
  source: TaskSource;
  /** A block intro: E1 for a letter (a small one too), E4 for a syllable. */
  introduces?: boolean;
  step?: StepId | null;
  /** Options override (options.easy for warm-up, easy and ending tasks). */
  optionCount?: number | null;
  /** Always E3, with this word. */
  cue?: WordId;
}

/**
 * New is what this session introduced. A child may play many sessions a day: the next one practises a
 * letter of the one before like any other.
 */
export function planningView(ctx: EngineContext, state: SessionState): PlanningView {
  const newInSession = new Set<ItemId>(
    state.tasks.flatMap(({ task, result }) =>
      result === null || task.introduces === null ? [] : [task.introduces],
    ),
  );
  return {
    index: ctx.index,
    params: ctx.params,
    audio: ctx.audio,
    letterCase: ctx.letterCase,
    today: state.date,
    progress: state.progress,
    newInSession,
    confusions: confusions(state.attempts, state.date, ctx.params),
    e0Done: e0Status(state.sessions, ctx.params).done,
  };
}

export function makePlanner(ctx: EngineContext, state: SessionState, rng: Rng): Planner {
  return {
    ctx,
    state,
    view: planningView(ctx, state),
    rng,
    i: state.tasks.length,
    scheduled: new Set(state.scheduledAtStart),
  };
}

/** Tasks of the session in all: those to read, and on top of them the letters written so far (E9). */
export function sessionTasks({ session }: EngineParams, { length, tasks }: SessionState): number {
  return session.length[length] + tasks.filter(({ task }) => task.source === 'trace').length;
}

/**
 * The same for the row of dots: known from the start, so with the letters that are still to be written,
 * and at least one of them, for a session without a new letter has a known one.
 */
export function sessionDots({ params, tracing }: EngineContext, state: SessionState): number {
  const toWrite = tracing ? (state.block?.queue.filter(({ trace }) => trace).length ?? 0) : 0;
  const least = params.session.length[state.length] + (tracing ? 1 : 0);
  return Math.max(sessionTasks(params, state) + toWrite, least);
}

/** Tasks of this session that target the item; writing it (E9) takes no practice away from it. */
export function appearances(state: SessionState, id: ItemId): number {
  return state.tasks.filter(({ task }) => task.target === id && task.source !== 'trace').length;
}

/**
 * G15: an item can be the next target when it has not left the session, is below its appearance
 * cap (maxAppearancesNew for new items) and has had at least `session.minGap` other tasks
 * since its last appearance (so never the same target twice in a row). Only the ending task
 * relaxes this (decision 37): `extraAppearances` more appearances and `minGap` 1.
 */
export function canAppear(
  pl: Planner,
  id: ItemId,
  extraAppearances = 0,
  minGap = pl.ctx.params.session.minGap,
): boolean {
  const s = pl.ctx.params.session;
  if (pl.state.removed.includes(id)) return false;
  const cap = pl.view.newInSession.has(id) ? s.maxAppearancesNew : s.maxAppearances;
  if (appearances(pl.state, id) >= cap + extraAppearances) return false;
  const last = pl.state.tasks.findLastIndex(({ task }) => task.target === id);
  return last < 0 || pl.i - last - 1 >= minGap;
}

/** Correct position of a choice task or E4 question; null for E1, E6, E9 and a demo-only E4. */
function correctIndexOf(task: Task): number | null {
  if ('correctIndex' in task) return task.correctIndex;
  if (task.exercise === 'E4_BLEND' && task.question !== null) return task.question.correctIndex;
  return null;
}

/**
 * G13 (decision 33): the position the next correct answer must not take: the one the last
 * session.maxSamePositionInRow tasks all had, else null. A task without a question ends the run.
 * With 1 this is G13 word for word; with 2 a 2-option task is not forced to alternate.
 */
export function blockedCorrectIndex(state: SessionState, params: EngineParams): number | null {
  const n = params.session.maxSamePositionInRow;
  const run = state.tasks.slice(-n).map(({ task }) => correctIndexOf(task));
  const first = run[0];
  if (run.length < n || first === undefined || first === null) return null;
  return run.every((position) => position === first) ? first : null;
}

/** The exercise of the last task and how many tasks in a row used it. */
function exerciseRun(state: SessionState): { exercise: ExerciseId | null; count: number } {
  const exercise = state.tasks.at(-1)?.task.exercise ?? null;
  let count = 0;
  for (let k = state.tasks.length - 1; k >= 0; k--) {
    if (state.tasks[k]?.task.exercise !== exercise) break;
    count += 1;
  }
  return { exercise, count };
}

/** Intros (E1), the E0 side path, reading (E7, E8) and writing (E9) do not count for the type cap (G27). */
const UNCAPPED: ReadonlySet<ExerciseId> = new Set<ExerciseId>([
  'E0_FIRST_SOUND_PIC',
  'E1_INTRO_LETTER',
  'E7_READ_MATCH',
  'E8_READ_SENTENCE',
  'E9_TRACE_LETTER',
]);

function buildCandidate(pl: Planner, candidate: Candidate, exercise: ExerciseId): Task | null {
  const id = candidate.item;
  const introduces = candidate.introduces === true || pl.state.progress[id] === undefined;
  const isNew = introduces || pl.view.newInSession.has(id);
  return buildTask(
    {
      item: id,
      exercise,
      source: candidate.source,
      index: pl.i,
      sessionId: pl.state.id,
      scheduled: isNew || pl.scheduled.has(id),
      isNew,
      introduces: introduces ? id : null,
      step: candidate.step ?? null,
      optionCount: candidate.optionCount ?? null,
      blockedCorrectIndex: blockedCorrectIndex(pl.state, pl.ctx.params),
      exclude: new Set(pl.state.removed),
      ...(candidate.cue !== undefined && { cue: candidate.cue }),
    },
    pl.view,
    pl.rng,
  );
}

function exercisesOf(pl: Planner, { item, source, introduces, cue }: Candidate): ExerciseId[] {
  if (introduces === true) {
    return [isLetterId(item) || isSmallId(item) ? 'E1_INTRO_LETTER' : 'E4_BLEND'];
  }
  return cue === undefined ? exercisesFor(item, pl.view, source) : ['E3_FIRST_LETTER'];
}

/**
 * The first buildable task from the candidates, in order. Exercises of one candidate are tried
 * least used first; once session.maxExerciseTypes practice types are in use, the used ones come
 * first (G27, soft). A 4th task of the same exercise in a row is only planned when nothing else
 * can be (session.maxSameExerciseInRow, soft).
 */
export function tryCandidates(pl: Planner, candidates: readonly Candidate[]): Task | null {
  const s = pl.ctx.params.session;
  const run = exerciseRun(pl.state);
  const used = new Map<ExerciseId, number>();
  for (const { task } of pl.state.tasks) {
    used.set(task.exercise, (used.get(task.exercise) ?? 0) + 1);
  }
  const practiceTypes = [...used.keys()].filter((e) => !UNCAPPED.has(e)).length;
  const capReached = practiceTypes >= s.maxExerciseTypes;
  const rank = (e: ExerciseId): number =>
    (capReached && !UNCAPPED.has(e) && !used.has(e) ? 1000 : 0) + (used.get(e) ?? 0);
  const deferred: { candidate: Candidate; exercise: ExerciseId }[] = [];
  for (const candidate of candidates) {
    const exercises = exercisesOf(pl, candidate);
    for (const exercise of [...exercises].sort((a, b) => rank(a) - rank(b))) {
      if (run.exercise === exercise && run.count >= s.maxSameExerciseInRow) {
        deferred.push({ candidate, exercise });
        continue;
      }
      const task = buildCandidate(pl, candidate, exercise);
      if (task !== null) return task;
    }
  }
  for (const { candidate, exercise } of deferred) {
    const task = buildCandidate(pl, candidate, exercise);
    if (task !== null) return task;
  }
  return null;
}

/** E0 and sentences have places of their own in a session: no review, warm-up or fill brings them. */
export function isReviewed({ kind }: ItemProgress): boolean {
  return kind !== 'phoneme' && kind !== 'sentence';
}

/** Introduced letters, syllables and words that are not new in this session (warm-up, easy, fill). */
export function settledItems(pl: Planner): ItemProgress[] {
  return progressRecords(pl.state.progress).filter(
    (p) => isReviewed(p) && !pl.view.newInSession.has(p.id),
  );
}

/**
 * Graded answers to the item in earlier sessions of the day. The easiest items are the same all day:
 * without this every session of the day would begin and end alike.
 */
export function askedBefore(state: SessionState, { id, day }: ItemProgress): number {
  if (day?.date !== state.date) return 0;
  const here = state.tasks.filter(({ task, result }) => task.target === id && result !== null);
  return day.graded - here.filter(({ task }) => task.graded).length;
}

/**
 * The child has just missed it, in an earlier session of the day. Such an item often left that
 * session after one answer, so it is among the least asked, but a session begins and ends with a
 * success (SPEC §5.1): it goes last there.
 */
const justMissed = (pl: Planner, p: ItemProgress): boolean =>
  askedBefore(pl.state, p) > 0 && p.recent.at(-1)?.correct === false;

const isMastered = (pl: Planner, p: ItemProgress): boolean =>
  itemState(p, pl.ctx.params) === 'mastered';

/**
 * Easy task after an item left the session, or the ending task (SPEC §5.1): a letter or syllable
 * with no error in this session, one just missed in an earlier session of the day last, mastered
 * first, then the least asked in those sessions, then the highest box, then the fewest appearances;
 * 2 options with no new one (E2 / E5).
 */
export function planEasy(
  pl: Planner,
  source: 'easy' | 'ending',
  extraAppearances = 0,
  minGap = pl.ctx.params.session.minGap,
): Task | null {
  const appeared = (p: ItemProgress) => appearances(pl.state, p.id);
  const items = settledItems(pl)
    .filter(
      (p) =>
        p.kind !== 'word' &&
        (pl.state.errors[p.id] ?? 0) === 0 &&
        canAppear(pl, p.id, extraAppearances, minGap),
    )
    .sort(
      (a, b) =>
        Number(justMissed(pl, a)) - Number(justMissed(pl, b)) ||
        Number(isMastered(pl, b)) - Number(isMastered(pl, a)) ||
        askedBefore(pl.state, a) - askedBefore(pl.state, b) ||
        b.box - a.box ||
        appeared(a) - appeared(b),
    );
  return tryCandidates(
    pl,
    items.map((p) => ({ item: p.id, source, optionCount: pl.ctx.params.options.easy })),
  );
}

/**
 * The ending task (SPEC §5.1 pt 5: the session always ends with an easy task; decision 37):
 * planEasy first. When no easy item qualifies, this last task may be one appearance over the G15
 * cap, and then also follow its item's last appearance after 1 other task instead of
 * `session.minGap`. Every other rule stays: no item that left the session, none with an error in
 * this session, never the previous task's target, 2 options and no new one.
 */
export function planEnding(pl: Planner): Task | null {
  return planEasy(pl, 'ending') ?? planEasy(pl, 'ending', 1) ?? planEasy(pl, 'ending', 1, 1);
}

/**
 * Warm-up (SPEC §5.1, G8, G15): mastered items first, the most overdue first; then the others,
 * the highest box first; in both those that earlier sessions of the day asked least go ahead. What
 * the child has just missed in one of them comes last. 2 options with no new one. Null when nothing
 * qualifies.
 */
export function planWarmup(pl: Planner): Task | null {
  const items = settledItems(pl).filter((p) => p.kind !== 'word' && canAppear(pl, p.id));
  const asked = (a: ItemProgress, b: ItemProgress) =>
    askedBefore(pl.state, a) - askedBefore(pl.state, b);
  const mastered = items
    .filter((p) => isMastered(pl, p))
    .sort((a, b) => asked(a, b) || a.dueDate.localeCompare(b.dueDate) || b.box - a.box);
  const others = items
    .filter((p) => !isMastered(pl, p))
    .sort((a, b) => asked(a, b) || b.box - a.box || a.dueDate.localeCompare(b.dueDate));
  const order = [...mastered, ...others].sort(
    (a, b) => Number(justMissed(pl, a)) - Number(justMissed(pl, b)),
  );
  return tryCandidates(
    pl,
    order.map((p) => ({
      item: p.id,
      source: 'warmup',
      optionCount: pl.ctx.params.options.easy,
    })),
  );
}
