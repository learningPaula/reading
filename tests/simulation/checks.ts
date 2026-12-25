/**
 * Independent checks of the engine's output for the simulation and the 13.4 property test.
 * They re-derive every rule from the content and the attempt log; they never call engine
 * functions, so an engine bug cannot hide behind the same bug in its own helper.
 */
import {
  SOFT_I,
  asciiSlug,
  decodingViolations,
  sentenceViolations,
  softens,
  toGraphemes,
} from '../../src/content/graphemes';
import type { AdventureMap } from '../../src/engine/adventureMap';
import type {
  AttemptLog,
  Box,
  ContentIndex,
  EngineEvent,
  EngineParams,
  ExerciseId,
  ItemId,
  LevelId,
  LocalDate,
  ProgressMap,
  SessionRecord,
  StepDef,
  StepId,
  Task,
  TaskAnswer,
  TaskOption,
} from '../../src/engine/types';
import { withoutCapital } from '../personalWords.helper';
import { choiceItems, correctChoiceIndex, isWordId } from './childModel';

/**
 * Rules as this plan declares them, written here as literals so that a check never shares the
 * engine's own parameter: the gate is not checked before the 3rd letter (decision 34), and one
 * correct position is used in at most 2 tasks in a row (decision 33).
 */
export const GATE_FREE_LETTERS = 3;
export const MAX_SAME_POSITION_IN_ROW = 2;

/** Spelling that only syllables teach (NI, SOFT_I), as far as this syllable is written with it. */
function spellingIn(index: ContentIndex, text: string): string[] {
  const taught = new Set(index.content.steps.flatMap((step) => step.teaches));
  const shown = softens(text) ? [...toGraphemes(text), SOFT_I] : toGraphemes(text);
  return shown.filter((spelling) => taught.has(spelling));
}

const PLAIN = 'aąbcćdeęfghijklłmnńoóprsśtuwyzźż';
const BARE = 'aabccdeefghijkllmnnooprsstuwyzzz';

/** Ł in small letters: read by a child who knows Ł and the small l (sz: SZ, s and z). */
function smallOf(progress: ProgressMap, capital: string): string[] {
  const small = capital.toLowerCase();
  const met = [...small].every((char) => {
    const bare = BARE.charAt(PLAIN.indexOf(char));
    return progress[`small:${bare}`] !== undefined;
  });
  return met ? [small] : [];
}

/**
 * Graphemes the child has been introduced to (by the program or the parent): of the letters, the small
 * letters, and the spelling seen in introduced syllables. "A" and "a" are two of them.
 */
export function introducedGlyphSet(index: ContentIndex, progress: ProgressMap): Set<string> {
  const { letters, smallLetters, syllables } = index.content;
  const capitals = [
    ...letters.filter((letter) => progress[letter.id]).map((letter) => letter.glyph),
    ...syllables
      .filter((syllable) => progress[syllable.id])
      .flatMap((syllable) => spellingIn(index, syllable.text)),
  ];
  return new Set([
    ...capitals,
    ...capitals.filter((text) => text !== SOFT_I).flatMap((text) => smallOf(progress, text)),
    ...smallLetters.filter((small) => progress[small.id]).map((small) => small.glyph),
  ]);
}

const displayableCache = new WeakMap<ContentIndex, ReadonlySet<string>>();

/**
 * G3: letters, syllables, reading words and sentences may be shown, also in small letters; cue words
 * never.
 */
function displayableTexts(index: ContentIndex): ReadonlySet<string> {
  let texts = displayableCache.get(index);
  if (!texts) {
    const capitals = [
      ...index.content.letters.map((letter) => letter.glyph),
      ...index.content.syllables.map((syllable) => syllable.text),
      ...index.content.looseSyllables.map((syllable) => syllable.text),
      ...index.content.words.filter((word) => word.role === 'reading').map((word) => word.text),
    ];
    const sentences = index.content.sentences.map(({ text }) => text);
    texts = new Set([
      ...[...capitals, ...sentences],
      ...capitals.map((text) => text.toLowerCase()),
      ...sentences.map((text) => text.charAt(0) + text.slice(1).toLowerCase()),
    ]);
    displayableCache.set(index, texts);
  }
  return texts;
}

function textsOf(options: readonly TaskOption[]): string[] {
  return options.flatMap((option) => (option.text === null ? [] : [option.text]));
}

/** Every text the task's fields put on screen, read from the fields (not from task.display). */
export function shownTexts(task: Task): string[] {
  switch (task.exercise) {
    case 'E1_INTRO_LETTER':
      return [task.glyph, ...(task.small == null ? [] : [task.small])];
    case 'E9_TRACE_LETTER':
      return [task.glyph];
    case 'E4_BLEND':
      return [
        ...textsOf(task.parts),
        ...(task.question === null ? [task.text ?? ''] : textsOf(task.question.options)),
      ];
    case 'E6_BUILD_WORD':
      return textsOf(task.tiles);
    case 'E7_READ_MATCH':
      return [task.text, ...textsOf(task.options)];
    case 'E8_READ_SENTENCE':
      return [task.words.join(' '), ...textsOf(task.options)];
    default:
      return textsOf(task.options);
  }
}

/**
 * 13.4 with G1, G2 and G3: every string shown is a letter, syllable or reading word, lists in
 * task.display, and is decodable with what the child knows (plus what the task itself introduces).
 * Z5: an answer never stands out by its case; only E1 shows a capital next to a small letter.
 * `progress` is the progress when the task was planned.
 */
export function displayViolations(
  task: Task,
  index: ContentIndex,
  progress: ProgressMap,
): string[] {
  const known = introducedGlyphSet(index, progress);
  if (task.exercise === 'E1_INTRO_LETTER') {
    known.add(task.glyph);
    if (task.small != null) known.add(task.small);
  }
  // a new syllable brings its spelling (NI, the soft I of PIE)
  const fresh = index.content.syllables.find((syllable) => syllable.id === task.introduces);
  for (const spelling of spellingIn(index, fresh?.text ?? '')) {
    known.add(spelling);
    for (const small of smallOf(progress, spelling)) known.add(small);
  }
  const { display, problems } = withoutCapital(index, task, known);
  const violations = [...problems];
  for (const text of shownTexts(task)) {
    if (!task.display.includes(text)) {
      violations.push(`13.4 ${task.exercise}: "${text}" is shown but missing from display`);
    }
  }
  for (const text of display) {
    if (!displayableTexts(index).has(text)) {
      violations.push(`G3 ${task.exercise}: "${text}" is no letter, syllable, word or sentence`);
    }
    const check = task.exercise === 'E8_READ_SENTENCE' ? sentenceViolations : decodingViolations;
    for (const reason of check(text, known)) {
      violations.push(`13.4 ${task.exercise}: "${text}": ${reason}`);
    }
  }
  const cases = new Set(display.map((text) => text === text.toUpperCase()));
  if (task.exercise !== 'E1_INTRO_LETTER' && cases.size > 1) {
    violations.push(`Z5 ${task.exercise}: two cases: ${task.display.join(', ')}`);
  }
  return violations;
}

export interface ShapeContext {
  index: ContentIndex;
  params: EngineParams;
  today: LocalDate;
  /** Progress when the task was planned. */
  progress: ProgressMap;
  /** Tasks planned earlier in the same session, in order. */
  previous: readonly Task[];
}

/**
 * E8: the words in the sentence are mastered; every tile has as many pictures as the sentence, in a pair
 * of words met before (one picture: like E7); no picture twice on a tile, no two tiles alike, no two
 * words in one place that could both be meant (G14).
 */
function sceneViolations(
  task: Extract<Task, { exercise: 'E8_READ_SENTENCE' }>,
  { index, params, progress, today }: ShapeContext,
): string[] {
  const right = index.content.sentences.find(({ id }) => id === task.target)?.scene ?? [];
  const scenes = task.options.map(({ scene = [] }) => scene);
  const shown = scenes.map((scene) => scene.join('+'));
  const violations: string[] = [];
  const { minBox, minCorrectDays } = params.mastery;
  for (const word of right) {
    const record = progress[word];
    if (!record || record.box < minBox || record.correctDays.length < minCorrectDays) {
      violations.push(`E8 ${task.target}: ${word} is not mastered`);
    }
  }
  // every sign in it came a day before at the latest: with small letters every shape too
  const text = task.words.join('');
  const shapes = text === text.toLocaleUpperCase('pl-PL') ? '' : asciiSlug(text);
  for (const x of new Set(shapes)) {
    if (progress[`small:${x}`]?.introducedAt === today) violations.push(`E8 today's ${x}: ${text}`);
  }
  if (shown[task.correctIndex] !== right.join('+'))
    violations.push(`E8 wrong scene ${shown.join()}`);
  if (new Set(shown).size !== shown.length) violations.push(`E8 scenes repeat ${shown.join()}`);
  for (const scene of scenes) {
    if (scene.length !== right.length || new Set(scene).size !== scene.length) {
      violations.push(`E8 pictures of ${task.target}: ${scene.join('+')}`);
    }
    const unmet = right.length === 1 ? [] : scene.filter((word) => !progress[word]);
    if (unmet.length > 0) violations.push(`E8 pictures never met: ${unmet.join(',')}`);
  }
  for (const place of right.keys()) {
    const there = [...new Set(scenes.flatMap((scene) => scene[place] ?? []))];
    const words = there.flatMap((id) => index.words.get(id) ?? []);
    if (new Set(words.map((word) => word.image)).size !== there.length) {
      violations.push(`E8 pictures repeat: ${there.join(',')}`);
    }
    const conflict = index.content.pictureConflicts.find(
      ([a, b]) => there.includes(a) && there.includes(b),
    );
    if (conflict) violations.push(`G14 E8 picture conflict: ${conflict.join(',')}`);
  }
  return violations;
}

/** R3 §12 task invariants: G15 repetition, options (§4/§5.3), easy tasks, E7 pictures (G13). */
export function taskShapeViolations(task: Task, ctx: ShapeContext): string[] {
  const { params, previous } = ctx;
  const violations: string[] = [];
  /** Introduced by this session, however many the day has. */
  const isNew = (item: ItemId): boolean =>
    item === task.introduces || previous.some((other) => other.introduces === item);

  const same = previous.filter((other) => other.target === task.target);
  // writing a letter (E9) takes no practice away from it
  const writes = task.exercise === 'E9_TRACE_LETTER';
  const read = same.filter((other) => other.exercise !== 'E9_TRACE_LETTER');
  // the ending task may be one appearance over the cap and needs only 1 task between (decision 37)
  const ending = task.source === 'ending';
  const max =
    (isNew(task.target) ? params.session.maxAppearancesNew : params.session.maxAppearances) +
    (ending ? 1 : 0);
  if (!writes && read.length + 1 > max) {
    violations.push(
      `G15 ${task.target}: appearance ${String(read.length + 1)} (max ${String(max)})`,
    );
  }
  const last = same.at(-1);
  // a new letter is written right after its intro
  const justMet = writes && last?.introduces === task.target && last === previous.at(-1);
  if (last && !justMet && task.index - last.index - 1 < (ending ? 1 : params.session.minGap)) {
    violations.push(
      `G15 ${task.target}: only ${String(task.index - last.index - 1)} tasks between`,
    );
  }

  const items = choiceItems(task);
  if (new Set(items).size !== items.length) violations.push(`duplicate options ${items.join(',')}`);
  const newOptions = items.filter(isNew).length;
  if (newOptions > 1 && task.exercise !== 'E0_FIRST_SOUND_PIC') {
    violations.push(`two new options ${items.join(',')}`);
  }
  const position = correctChoiceIndex(task);
  const run = previous.slice(-MAX_SAME_POSITION_IN_ROW);
  if (
    position !== null &&
    run.length === MAX_SAME_POSITION_IN_ROW &&
    run.every((other) => correctChoiceIndex(other) === position)
  ) {
    violations.push(
      `correct answer at position ${String(position)} ${String(run.length + 1)} times in a row`,
    );
  }
  if (previous.at(-1)?.target === task.target && !justMet) {
    violations.push(`${task.target} twice in a row`);
  }
  if (
    (task.source === 'warmup' || task.source === 'easy' || task.source === 'ending') &&
    (items.length > params.options.easy ||
      items.some((item) => item !== task.target && isNew(item)))
  ) {
    violations.push(`${task.source} task is not easy: ${items.join(',')}`);
  }
  if (task.exercise === 'E7_READ_MATCH') {
    const words = items.flatMap((item) => {
      const word = isWordId(item) ? ctx.index.words.get(item) : undefined;
      return word ? [word] : [];
    });
    if (new Set(words.map((word) => word.image)).size !== items.length) {
      violations.push(`G13 E7 pictures repeat: ${items.join(',')}`);
    }
    if (new Set(words.map((word) => word.stem)).size !== items.length) {
      violations.push(`G13 E7 stems repeat: ${items.join(',')}`);
    }
    const conflict = ctx.index.content.pictureConflicts.find(
      ([a, b]) => items.includes(a) && items.includes(b),
    );
    if (conflict) violations.push(`G14 E7 picture conflict: ${conflict.join(',')}`);
    if (words.some((word) => word.own) && !words.every((word) => word.own)) {
      violations.push(`G30 E7 a photo among drawings: ${items.join(',')}`);
    }
  }
  if (task.exercise === 'E8_READ_SENTENCE') {
    violations.push(...sceneViolations(task, ctx));
    const read = previous.filter((other) => other.exercise === 'E8_READ_SENTENCE');
    if (read.length > 0) violations.push('two sentences');
  }
  return violations;
}

/** What the map showed so far: it never takes anything back. */
export interface MapWatch {
  land: number;
  here: number;
  won: Set<StepId>;
}

/** SPEC §3.2 with 13.4: labels are decodable, islands stay won, the child never walks back. */
export function mapViolations(
  map: AdventureMap,
  index: ContentIndex,
  progress: ProgressMap,
  watch: MapWatch,
): string[] {
  const known = introducedGlyphSet(index, progress);
  const violations: string[] = [];
  for (const { step, label, won } of map.islands) {
    if (label !== null) {
      for (const reason of decodingViolations(label, known)) {
        violations.push(`map ${step}: "${label}": ${reason}`);
      }
    }
    if (won) watch.won.add(step);
    else if (watch.won.has(step)) violations.push(`map ${step}: lost its sticker`);
  }
  const here = map.here ?? map.islands.length;
  if (map.land < watch.land || (map.land === watch.land && here < watch.here)) {
    violations.push(`map: walked back to island ${String(here)} of land ${String(map.land)}`);
  }
  watch.land = map.land;
  watch.here = here;
  return violations;
}

/** One program step with its state, re-derived from the progress (engine design §6.1). */
export interface StepState {
  step: StepDef;
  started: boolean;
  complete: boolean;
}

export function stepStates(index: ContentIndex, progress: ProgressMap): StepState[] {
  return index.content.steps.map((step) => {
    const letterIn = step.letter === null || progress[step.letter] !== undefined;
    const others = [...step.syllables, ...step.small];
    const met = others.filter((id) => progress[id] !== undefined).length;
    return {
      step,
      started:
        others.length === 0
          ? letterIn
          : others.some((id) => progress[id]?.introducedBy === 'engine'),
      complete: letterIn && met === others.length,
    };
  });
}

export function startedSteps(index: ContentIndex, progress: ProgressMap): Set<StepId> {
  return new Set(
    stepStates(index, progress)
      .filter((state) => state.started)
      .map((state) => state.step.id),
  );
}

/**
 * One step a day, however many sessions it has: a session starts at most one, and none after another
 * session of the day that started a step or went on with one. The first GATE_FREE_LETTERS letters may
 * come faster. `letters`: introduced before the session; `earlier`: the sessions of the day so far.
 */
export function paceViolations(
  started: readonly StepId[],
  letters: number,
  earlier: readonly Pick<SessionRecord, 'newStep' | 'continuedStep'>[],
  params: EngineParams,
): string[] {
  const violations: string[] = [];
  if (started.length > 1) violations.push(`pace: started ${started.join(', ')} in one session`);
  const before = earlier.flatMap((s) => s.newStep ?? s.continuedStep ?? []);
  const free = letters < GATE_FREE_LETTERS;
  if (started.length > 0 && !free && before.length >= params.pacing.maxNewStepsPerDay) {
    violations.push(`pace: started ${started.join(', ')} on a day that had ${before.join(', ')}`);
  }
  return violations;
}

/**
 * D5/G6 unlock rule re-checked from the attempt log, for a session about to start a NEW step:
 * every introduced letter (small too) and syllable of the current level needs >= minFirstAttempts first
 * attempts among its last `window`, >= minAccuracy of them right, and right answers on
 * >= minCorrectDays days. A continuation, the first GATE_FREE_LETTERS letters and the end of
 * the program pass.
 */
export function gateViolations(
  index: ContentIndex,
  params: EngineParams,
  progress: ProgressMap,
  history: readonly AttemptLog[],
): string[] {
  const states = stepStates(index, progress);
  const next = states.find((state) => !state.complete);
  if (!next || next.started) return [];
  // a child who was past it when the small letters came: only what lies before the next step counts
  const before = states.slice(0, states.indexOf(next));
  const level: LevelId | undefined = before.filter((state) => state.started).at(-1)?.step.level;
  const letters = index.content.letters.filter((letter) => progress[letter.id]).length;
  if (level === undefined || letters < GATE_FREE_LETTERS) return [];
  const { letters: all, smallLetters, syllables } = index.content;
  const gateItems: ItemId[] = [...all, ...smallLetters, ...syllables]
    .filter((def) => def.level === level && progress[def.id])
    .map((def) => def.id);
  const violations: string[] = [];
  for (const id of gateItems) {
    const record = progress[id];
    if (record?.introducedBy === 'parent' && record.gradedCount < params.unlock.minFirstAttempts) {
      continue; // Z4: a parent-known item is exempt until it has enough answers.
    }
    const firsts = history.filter((a) => a.target === id && a.attemptNo === 1);
    const window = firsts.slice(-params.unlock.window);
    const right = window.filter((a) => a.correct && !a.hintUsed).length;
    const days = new Set(firsts.filter((a) => a.correct && !a.hintUsed).map((a) => a.date)).size;
    const accuracy = window.length === 0 ? 0 : right / window.length;
    if (
      window.length < params.unlock.minFirstAttempts ||
      accuracy < params.unlock.minAccuracy ||
      days < params.unlock.minCorrectDays
    ) {
      violations.push(
        `G6 ${next.step.id} unlocked while ${id} has ${String(right)}/${String(window.length)} right on ${String(days)} day(s)`,
      );
    }
  }
  return violations;
}

/** D5 brake, counted here: letters (small too) and syllables in box 0 answered at least once. */
export function brakeViolations(progress: ProgressMap, params: EngineParams): string[] {
  const inBoxZero = Object.values(progress).filter(
    (record) =>
      record !== undefined &&
      params.brake.kinds.includes(record.kind) &&
      record.box === 0 &&
      record.gradedCount > 0,
  ).length;
  return inBoxZero > params.brake.maxBox0Items
    ? [`brake: new material with ${String(inBoxZero)} answered items in box 0`]
    : [];
}

export interface SessionAnswer {
  exercise: ExerciseId;
  answer: TaskAnswer;
}

/** G6 weak day (UWAGI 60% criterion): no new material after >= 5 answers with < 60% right. */
export function weakDayViolations(
  answers: readonly SessionAnswer[],
  params: EngineParams,
): string[] {
  const graded = answers.filter(
    (a) => a.answer !== 'ungraded' && a.exercise !== 'E0_FIRST_SOUND_PIC',
  );
  const right = graded.filter((a) => a.answer === 'correct').length;
  return graded.length >= params.weakDay.minAnswers &&
    right / graded.length < params.weakDay.minAccuracy
    ? [`weak day: new material after ${String(right)}/${String(graded.length)} right`]
    : [];
}

/**
 * Decision 27: a first word or sentence is new material, so none comes after a checkpoint that found a
 * weak day or the brake. `answers` are the session's answers before that checkpoint and `progress` the
 * progress when it ran.
 */
export function firstWordViolations(
  word: ItemId,
  answers: readonly SessionAnswer[],
  progress: ProgressMap,
  params: EngineParams,
): string[] {
  return [...weakDayViolations(answers, params), ...brakeViolations(progress, params)].map(
    (violation) => `new to read: ${word}: ${violation}`,
  );
}

interface ItemDay {
  start: Box | null;
  graded: number;
  rose: boolean;
  /** Which session of the watch graded it first. */
  session: number;
}

export interface LeitnerWatch {
  /** Call when a session starts, with the progress it starts from. */
  startSession(progress: ProgressMap, today: LocalDate): void;
  /** Call once per answered task with the child's answer and the events answerTask returned. */
  check(task: Task, answer: TaskAnswer, events: readonly EngineEvent[], today: LocalDate): string[];
}

/**
 * G5 from the engine's boxChanged events: only the first graded answer of the day, right and
 * scheduled, may raise the box, by exactly `leitner.up`, once a day; a drop never goes below the
 * start-of-day box minus `leitner.down`; only the task's target changes. The day may have many
 * sessions: the first one that graded an item decides, the later ones leave its box alone. Scheduled
 * means due when the session started (due date today or earlier) or without a record then: worked
 * out here from the progress the session started with, so a wrong `task.scheduled` is reported
 * instead of trusted.
 */
export function createLeitnerWatch(params: EngineParams): LeitnerWatch {
  const days = new Map<string, ItemDay>();
  let session: { today: LocalDate; notScheduled: ReadonlySet<ItemId> } | null = null;
  let sessions = 0;
  return {
    startSession(progress, today) {
      sessions += 1;
      const notScheduled = new Set<ItemId>();
      for (const record of Object.values(progress)) {
        if (record !== undefined && record.dueDate > today) notScheduled.add(record.id);
      }
      session = { today, notScheduled };
    },
    check(task, answer, events, today) {
      const violations: string[] = [];
      const key = `${task.target}@${today}`;
      const day = days.get(key) ?? { start: null, graded: 0, rose: false, session: sessions };
      const scheduled = session?.today === today ? !session.notScheduled.has(task.target) : null;
      if (scheduled === null) {
        violations.push(`G5 ${key}: no session started on ${today}`);
      } else if (task.scheduled !== scheduled) {
        violations.push(
          `G5 ${key}: task.scheduled is ${String(task.scheduled)}, but it was ${
            scheduled ? '' : 'not '
          }due at the session start`,
        );
      }
      for (const event of events) {
        if (event.type !== 'boxChanged') continue;
        if (event.item !== task.target) {
          violations.push(`G5 ${event.item} changed box on a task for ${task.target}`);
          continue;
        }
        if (day.graded > 0 && day.session !== sessions) {
          violations.push(`G5 ${key} changed box in a later session of the day`);
        }
        const start = day.start ?? event.from;
        day.start = start;
        if (event.to > event.from) {
          if (answer !== 'correct') violations.push(`G5 ${key} rose on a "${answer}" answer`);
          if (!task.scheduled) violations.push(`G5 ${key} rose on an unscheduled task`);
          if (day.graded > 0) violations.push(`G5 ${key} rose on a later answer of the day`);
          if (day.rose) violations.push(`G5 ${key} rose twice`);
          if (event.to - event.from !== params.leitner.up) {
            violations.push(`G5 ${key} rose by ${String(event.to - event.from)}`);
          }
          if (scheduled === false) {
            violations.push(`G5 ${key} rose, but it was not due at the session start`);
          }
          day.rose = true;
        } else if (event.to < Math.max(0, start - params.leitner.down)) {
          violations.push(`G5 ${key} dropped from ${String(start)} to ${String(event.to)}`);
        }
      }
      if (task.graded && day.graded === 0) day.session = sessions;
      if (task.graded) day.graded += 1;
      days.set(key, day);
      return violations;
    },
  };
}
