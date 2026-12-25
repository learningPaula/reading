/**
 * The 30-day simulation (UWAGI "Etap 2, symulacja 30 dni"): the real curriculum and engine, a
 * seeded child, one regular session a day or more, every answer stored through the in-memory
 * repository and read back in the next session. Deterministic: same options, same result.
 */
import { curriculum } from '../../src/content/curriculum';
import { capitalsOnly, indexContent, itemKindOf, levelIndex } from '../../src/content/index';
import { withPersonalWords, type PersonalWord } from '../../src/content/personalWords';
import { adventureMap } from '../../src/engine/adventureMap';
import { addDays, daysBetween } from '../../src/engine/dates';
import { progressRecords } from '../../src/engine/leitner';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { createRng } from '../../src/engine/rng';
import {
  answerTask,
  nextTask,
  sessionForToday,
  sessionRecordOf,
  startSession,
} from '../../src/engine/session';
import type {
  AttemptLog,
  ContentIndex,
  EngineContext,
  EngineParams,
  ItemId,
  ItemProgress,
  LetterCase,
  LevelId,
  LocalDate,
  ProgressMap,
  SessionLength,
  SessionRecord,
  StepId,
  Task,
  WordId,
} from '../../src/engine/types';
import { remembered } from '../../src/session/runner';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { progressMapOf } from '../../src/storage/types';
import { answerAsChild } from './childModel';
import {
  brakeViolations,
  createLeitnerWatch,
  displayViolations,
  firstWordViolations,
  gateViolations,
  mapViolations,
  paceViolations,
  startedSteps,
  taskShapeViolations,
  weakDayViolations,
  type SessionAnswer,
  type MapWatch,
} from './checks';

export const SIMULATION_START: LocalDate = '2027-01-04';
export const SIMULATION_DAYS = 30;
/** Active time per task: 20 tasks take 500 s, so the time limit (G25) never ends a session. */
export const TASK_MS = 25_000;
const DAY_MS = 86_400_000;
/** Between the starts of two sessions of one day. */
const HOUR_MS = 3_600_000;
const START_MS = Date.parse(`${SIMULATION_START}T09:00:00Z`);
/** More tasks than any session can have: reaching it means nextTask never ended the session. */
const MAX_TASKS = 100;

export const simulationIndex: ContentIndex = indexContent(curriculum);

export interface SimulationOptions {
  /** Probability that an attempt is right. */
  p: number;
  length: SessionLength;
  seed: number;
  days?: number;
  /** Sessions a day; 1 when left out. */
  perDay?: number;
  params?: EngineParams;
  /** What the child knows on the first morning; nothing when left out. */
  known?: ProgressMap;
  /** The parent's setting (Z5); small letters after level 5 when left out. */
  letterCase?: LetterCase;
  /** How often the child takes the hint of the light bulb (E7, E8); never when left out. */
  bulb?: number;
  /** The child writes with a finger (E9); true when left out, as in the app. */
  tracing?: boolean;
  /** Words the parent added (G30): before the first day, or before the day `ownFrom`. */
  own?: readonly PersonalWord[];
  ownFrom?: number;
}

/** One session: with `perDay` above 1 a day has several reports. */
export interface DayReport {
  day: number;
  /** 1 = the first one of the day. */
  session: number;
  date: LocalDate;
  /** Items due when the session starts. */
  due: number;
  /** For how many days the longest-waiting letter, syllable or word in learning has been due. */
  longestWait: number;
  tasks: number;
  graded: number;
  correct: number;
  /** Steps started in the session (at most one a day: UWAGI). */
  stepsStarted: StepId[];
  continuedStep: StepId | null;
  introduced: readonly ItemId[];
  /** Words of the parent the child heard in the task about their first letter (E3). */
  heard: readonly WordId[];
  /** Checkpoint outcome: newStep, continueStep or the refusal (gate, brake, weakDay…). */
  decision: string;
}

export interface SimulationResult {
  seed: number;
  days: DayReport[];
  /** Day on which each step started. */
  stepDays: ReadonlyMap<StepId, number>;
  /** After the last day. */
  progress: ProgressMap;
  violations: string[];
}

function decisionOf(record: SessionRecord): string {
  const decision = record.checkpoint?.decision;
  if (!decision) return 'no checkpoint';
  return decision.kind === 'none' ? decision.reason : decision.kind;
}

/** Same records in both maps (the app keeps only what the repository stored). */
function sameProgress(stored: ProgressMap, engine: ProgressMap): boolean {
  const ids = new Set([...Object.keys(stored), ...Object.keys(engine)]);
  for (const id of ids) {
    const key = id as ItemId;
    if (JSON.stringify(stored[key]) !== JSON.stringify(engine[key])) return false;
  }
  return true;
}

/** Days before the simulation on which a known item was answered right. */
const KNOWN_DAYS = [60, 55, 50, 45, 40];

/**
 * The child who has mastered everything before `level`: letters, small letters, syllables and the
 * words made of them, all in the last box, reviews spread evenly over its interval.
 */
export function knownBefore(level: LevelId, params: EngineParams): ProgressMap {
  const { content, wordNeeds } = simulationIndex;
  const taught = [...content.letters, ...content.syllables, ...content.smallLetters];
  const early = (id: ItemId): boolean => {
    const item = taught.find((def) => def.id === id);
    return item !== undefined && levelIndex(item.level) < levelIndex(level);
  };
  const ids: ItemId[] = taught.map((def) => def.id).filter(early);
  for (const [word, needs] of wordNeeds) if (needs.every(early)) ids.push(word);
  const interval = params.leitner.intervalDays[5];
  const before = (days: number) => addDays(SIMULATION_START, -days);
  return Object.fromEntries(
    ids.map((id, i): [ItemId, ItemProgress] => [
      id,
      {
        id,
        kind: itemKindOf(id),
        box: 5,
        dueDate: addDays(SIMULATION_START, i % interval),
        introducedAt: before(60),
        introducedBy: 'engine',
        correctDays: KNOWN_DAYS.map(before),
        recent: KNOWN_DAYS.map((days) => ({ date: before(days), correct: true })),
        gradedCount: KNOWN_DAYS.length,
        day: null,
        masteredAt: before(50),
      },
    ]),
  );
}

function longestWait(
  records: readonly ItemProgress[],
  today: LocalDate,
  { mastery }: EngineParams,
): number {
  const waits = records
    .filter(({ kind, box }) => !/^(phoneme|sentence)$/.test(kind) && box < mastery.minBox)
    .map(({ dueDate }) => daysBetween(dueDate, today));
  return Math.max(0, ...waits);
}

export async function simulate(options: SimulationOptions): Promise<SimulationResult> {
  const params = options.params ?? DEFAULT_ENGINE_PARAMS;
  const { letterCase = 'lower', tracing = true, own, ownFrom = 1, perDay = 1 } = options;
  const audio = { has: () => true, isRecorded: () => true };
  const contextOf = (content: ContentIndex): EngineContext => {
    const index = letterCase === 'upper' ? capitalsOnly(content) : content;
    return { index, params, audio, letterCase, tracing };
  };
  const alone = contextOf(simulationIndex);
  const withOwn =
    own === undefined ? alone : contextOf(indexContent(withPersonalWords(curriculum, own)));
  const repository = createMemoryRepository();
  const child = createRng(options.seed * 7919 + 13);
  const leitner = createLeitnerWatch(params);
  const history: AttemptLog[] = progressRecords(options.known ?? {}).flatMap((record) =>
    record.recent.map(({ date, correct }): AttemptLog => ({
      at: 0,
      date,
      sessionId: `${date}#1`,
      taskIndex: 0,
      exercise: 'E2_FIND_LETTER',
      target: record.id,
      expected: null,
      chosen: record.id,
      options: [record.id],
      correct,
      attemptNo: 1,
      hintUsed: false,
      responseMs: 0,
      scheduled: true,
    })),
  );
  const days: DayReport[] = [];
  const stepDays = new Map<StepId, number>();
  const violations: string[] = [];
  const watch: MapWatch = { land: 0, here: 0, won: new Set() };
  await repository.commit({ progress: progressRecords(options.known ?? {}) });

  for (let played = 0; played < (options.days ?? SIMULATION_DAYS) * perDay; played++) {
    const day = Math.floor(played / perDay) + 1;
    const session = (played % perDay) + 1;
    const ctx = day < ownFrom ? alone : withOwn;
    const { index } = ctx;
    const today = addDays(SIMULATION_START, day - 1);
    const startedAt = START_MS + (day - 1) * DAY_MS + (session - 1) * HOUR_MS;
    const report = (found: readonly string[]) => {
      const when = `day ${String(day)}${perDay > 1 ? `, session ${String(session)}` : ''}`;
      for (const violation of found) violations.push(`${when}: ${violation}`);
    };
    const snapshot = await repository.loadSnapshot(
      addDays(today, -params.session.confusionWindowDays),
    );
    const kind = sessionForToday(today, snapshot.sessions, snapshot.settings);
    if (kind !== 'regular') report([`sessionForToday gave ${kind}, expected regular`]);
    const sessionId = `${today}#${String(session)}`;
    const startProgress = progressMapOf(snapshot.progress);
    leitner.startSession(startProgress, today);
    report(mapViolations(adventureMap(index, startProgress), index, startProgress, watch));
    let state = startSession(ctx, {
      id: sessionId,
      kind: 'regular',
      today,
      now: startedAt,
      seed: options.seed * 1000 + day + (session - 1) * 1_000_003,
      length: options.length,
      progress: startProgress,
      ...remembered(snapshot, today),
    });
    const before = startedSteps(index, state.progress);
    await repository.commit({ session: sessionRecordOf(state, null), sessionState: state });

    const planned: Task[] = [];
    const answers: SessionAnswer[] = [];
    /** Progress when each task was planned: a checkpoint runs while a task is planned. */
    const progressAt: ProgressMap[] = [];
    let newMaterialChecked = false;
    for (;;) {
      if (planned.length === MAX_TASKS) {
        report([`session did not end after ${String(MAX_TASKS)} tasks`]);
        break;
      }
      const next = nextTask(ctx, state, { activeMs: planned.length * TASK_MS });
      state = next.state;
      if (next.kind === 'end') break;
      const task = next.task;
      progressAt.push(state.progress);
      report(displayViolations(task, index, state.progress));
      report(
        taskShapeViolations(task, {
          index,
          params,
          today,
          progress: state.progress,
          previous: planned,
        }),
      );
      if (task.source === 'new' && !newMaterialChecked) {
        newMaterialChecked = true;
        report(weakDayViolations(answers, params));
        report(brakeViolations(state.progress, params));
        report(gateViolations(index, params, state.progress, history));
      }
      // Decision 27: the checkpoint the session holds now (a late re-check replaces the first
      // one); its weak day and brake are re-derived here from the answers and the progress.
      if (task.introduces !== null && /^(word|sent):/.test(task.introduces)) {
        const at = state.checkpoint?.atTaskIndex;
        report(
          at === undefined
            ? [`new to read: ${task.introduces} before the checkpoint`]
            : firstWordViolations(
                task.introduces,
                answers.slice(0, at),
                progressAt[at] ?? state.progress,
                params,
              ),
        );
      }
      planned.push(task);

      const at = startedAt + task.index * TASK_MS;
      const { answer, attempts } = answerAsChild(task, options.p, child, {
        index,
        sessionId,
        date: today,
        at,
        bulb: options.bulb ?? 0,
      });
      const result = answerTask(ctx, state, { taskId: task.id, answer, attempts, at });
      report(leitner.check(task, answer, result.events, today));
      state = result.state;
      history.push(...result.logged);
      answers.push({ exercise: task.exercise, answer });
      // What the app stores after every answer. The app also stores `sessionState: state` here
      // (resume, R3); the simulation stores it only at the start and clears it at the end:
      // copying it after every answer made the four rows take 186 s instead of 44 s.
      await repository.commit({
        progress: result.changed,
        attempts: result.logged,
        session: sessionRecordOf(state, null),
      });
    }

    if (planned.length === 0) report([`no task to show: ${String(state.end?.reason)}`]);
    const record = sessionRecordOf(state, startedAt + planned.length * TASK_MS);
    await repository.commit({ session: record, sessionState: null });
    const stored = await repository.loadSnapshot(today);
    if (!sameProgress(progressMapOf(stored.progress), state.progress)) {
      report(['stored progress differs from the engine state (a change missing from "changed")']);
    }
    const limited = { ...stored.settings, oneSessionADay: true };
    if (sessionForToday(today, stored.sessions, limited) !== 'doneForToday') {
      report(['a finished session does not close the day of a parent who wants one']);
    }
    const started = [...startedSteps(index, state.progress)].filter((id) => !before.has(id));
    const earlier = snapshot.sessions.filter(({ date }) => date === today);
    const letters = index.content.letters.filter(({ id }) => startProgress[id]).length;
    report(paceViolations(started, letters, earlier, params));
    for (const id of started) stepDays.set(id, day);
    days.push({
      day,
      session,
      date: today,
      due: snapshot.progress.filter((record) => record.dueDate <= today).length,
      longestWait: longestWait(snapshot.progress, today, params),
      tasks: record.tasks,
      graded: record.graded,
      correct: record.correct,
      stepsStarted: started,
      continuedStep: record.continuedStep,
      introduced: record.introduced,
      heard: record.heard ?? [],
      decision: decisionOf(record),
    });
  }
  const { progress } = await repository.loadSnapshot(SIMULATION_START);
  return { seed: options.seed, days, stepDays, progress: progressMapOf(progress), violations };
}

/** UWAGI at 85%: at least the vowels and M and L introduced (their steps started) by day 30. */
export function meetsProgressCriterion(index: ContentIndex, result: SimulationResult): boolean {
  return index.content.steps
    .filter((s) => s.level === '1' || s.letter === 'letter:m' || s.letter === 'letter:l')
    .every((step) => result.stepDays.has(step.id));
}

const percent = (correct: number, graded: number): string =>
  graded === 0 ? '-' : `${String(Math.round((100 * correct) / graded))}%`;

/** The summary printed by the simulation test, a line per session (columns: README, "Symulacja 30 dni"). */
export function formatDays(title: string, result: SimulationResult): string {
  const step = 13; // 'step:closed-1'
  const header = [
    'day',
    'date'.padEnd(10),
    'tasks',
    'right/graded',
    'accuracy',
    'step started'.padEnd(step),
    'continued'.padEnd(step),
    'checkpoint'.padEnd(step),
    'introduced',
  ].join('  ');
  const lines = result.days.map((d) =>
    [
      (String(d.day) + (d.session > 1 ? `#${String(d.session)}` : '')).padStart(3),
      d.date.padEnd(10),
      String(d.tasks).padStart(5),
      `${String(d.correct)}/${String(d.graded)}`.padStart(12),
      percent(d.correct, d.graded).padStart(8),
      (d.stepsStarted.join(',') || '-').padEnd(step),
      (d.continuedStep ?? '-').padEnd(step),
      d.decision.padEnd(step),
      d.introduced.join(' ') || '-',
    ].join('  '),
  );
  return [`${title} (seed ${String(result.seed)})`, header, ...lines].join('\n');
}

function median(values: readonly number[]): number | undefined {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/** One line per row of the test: how many runs met the criterion, when L started, violations. */
export function formatRow(
  title: string,
  index: ContentIndex,
  results: readonly SimulationResult[],
): string {
  const met = results.filter((r) => meetsProgressCriterion(index, r)).length;
  const lStep = index.content.steps.find((s) => s.letter === 'letter:l')?.id;
  const lDays = results.flatMap((r) => {
    const day = lStep === undefined ? undefined : r.stepDays.get(lStep);
    return day === undefined ? [] : [day];
  });
  const violations = results.reduce((n, r) => n + r.violations.length, 0);
  return (
    `${title}: vowels+M+L started in ${String(met)}/${String(results.length)} runs; ` +
    `L started in ${String(lDays.length)} runs, median day ${String(median(lDays) ?? '-')}; ` +
    `steps started by day 30: median ${String(median(results.map((r) => r.stepDays.size)) ?? '-')}; ` +
    `violations: ${String(violations)}`
  );
}
