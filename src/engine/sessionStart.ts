import { isSyllableId, itemExists } from './ids';
import { isDue, progressRecords } from './leitner';
import { createRng } from './rng';
import type {
  EngineContext,
  EngineSettings,
  ItemId,
  LocalDate,
  SessionRecord,
  SessionStartInput,
  SessionState,
  Task,
} from './types';

/** What the Start screen may open today (G16/G25). */
export type TodaySession = 'regular' | 'extra' | 'resume' | 'doneForToday';

/**
 * The first matching rule decides: an unfinished session today -> resume; no limit, or no regular
 * session today -> regular; the parent allowed an extra session for today and none ran -> extra;
 * otherwise doneForToday. Unfinished sessions of earlier days are ignored.
 */
export function sessionForToday(
  today: LocalDate,
  sessions: readonly SessionRecord[],
  settings: EngineSettings,
): TodaySession {
  const todays = sessions.filter((s) => s.date === today);
  if (todays.some((s) => s.endedAt === null)) return 'resume';
  if (!settings.oneSessionADay || !todays.some((s) => s.kind === 'regular')) return 'regular';
  if (settings.extraSessionDate === today && !todays.some((s) => s.kind === 'extra')) {
    return 'extra';
  }
  return 'doneForToday';
}

/**
 * Every item a task names or shows: target, introduced item, options, the pictures of a scene (E8), the
 * cue word (E0, E1, E3: its picture and audio), E4 parts and question options, E6 tiles.
 */
export function taskItems(task: Task): ItemId[] {
  const out: ItemId[] = [task.target];
  if (task.introduces !== null) out.push(task.introduces);
  if ('options' in task) out.push(...task.options.flatMap((o) => [o.item, ...(o.scene ?? [])]));
  if ('cueWord' in task && task.cueWord !== null) out.push(task.cueWord);
  if (task.exercise === 'E4_BLEND') {
    out.push(...task.parts.map((o) => o.item));
    if (task.question !== null) out.push(...task.question.options.map((o) => o.item));
  }
  if (task.exercise === 'E6_BUILD_WORD') out.push(...task.tiles.map((o) => o.item));
  return out;
}

/** Item ids the current content can know (a stored state may come from an older app version). */
const ITEM_ID = /^(?:letter|small|syl|word|sent|phon):/;

/**
 * Resume check after a reload or an app update: state version 1, the same day, not ended, and
 * every item of every planned task still in the content. When false, the caller ends the old
 * session record and starts a new session; progress and attempts were saved after each answer.
 */
export function canResume(ctx: EngineContext, state: SessionState, today: LocalDate): boolean {
  if (state.version !== 1 || state.date !== today || state.end !== null) return false;
  const { index } = ctx;
  // a loose syllable is no item, but words are built of it
  const known = (id: ItemId): boolean =>
    itemExists(index, id) || (isSyllableId(id) && index.tiles.has(id));
  return state.tasks.every(({ task }) =>
    taskItems(task).every((id) => ITEM_ID.test(id) && known(id)),
  );
}

/**
 * A new session: nothing planned yet. Items due today (or overdue) at the start are the
 * "scheduled" ones whose first answer of the day may raise the box (G5).
 */
export function startSession(ctx: EngineContext, input: SessionStartInput): SessionState {
  return {
    version: 1,
    id: input.id,
    kind: input.kind,
    date: input.today,
    length: input.length,
    startedAt: input.now,
    activeMs: 0,
    rngState: createRng(input.seed).state(),
    progress: input.progress,
    attempts: input.attempts,
    sessions: input.sessions,
    scheduledAtStart: progressRecords(input.progress)
      .filter((p) => isDue(p, input.today))
      .map((p) => p.id),
    tasks: [],
    errors: {},
    removed: [],
    requeue: [],
    masteredInSession: [],
    forceEasy: false,
    warmupTarget: ctx.params.session.warmupTasks,
    checkpoint: null,
    block: null,
    lateStartPending: false,
    end: null,
  };
}
