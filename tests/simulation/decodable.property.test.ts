// @vitest-environment node
// SPEC 13.4: no string shown to the child (word, syllable tile, distractor, personal word) contains
// a grapheme the child has not been introduced to. Property-based, on random progress states,
// with the grapheme split and the soft-I rules (G1, G2) and words the parent may have added (G30).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { capitalsOnly, indexContent, itemKindOf } from '../../src/content/index';
import { isPersonalWord, withPersonalWords } from '../../src/content/personalWords';
import { addDays, daysBetween } from '../../src/engine/dates';
import { applyKnownLetters, newProgress } from '../../src/engine/leitner';
import { DEFAULT_ENGINE_PARAMS as params } from '../../src/engine/params';
import { createRng } from '../../src/engine/rng';
import { answerTask, nextTask, startSession } from '../../src/engine/session';
import type {
  AttemptLog,
  Box,
  ContentIndex,
  EngineContext,
  FirstAttempt,
  ItemId,
  ItemProgress,
  LetterCase,
  LetterId,
  LocalDate,
  ProgressMap,
  Rng,
  SessionKind,
  SessionLength,
  SmallId,
  StepDef,
  Task,
} from '../../src/engine/types';
import { DRAWING, own } from '../personalWords.helper';
import { answerAsChild } from './childModel';
import { displayViolations } from './checks';

const index = indexContent(curriculum);
/** The program with the words of the parent; one that breaks a rule is left out, as in the app. */
const indexOf = ({ own: words }: StateShape): ContentIndex =>
  words.length === 0
    ? index
    : indexContent(
        withPersonalWords(
          curriculum,
          words.map(({ parts, name, photo }) =>
            own(parts.join(''), { parts, name, ...(photo ? {} : { picture: DRAWING }) }),
          ),
        ),
      );
const contextOf = ({ letterCase, tracing }: StateShape, all: ContentIndex): EngineContext => ({
  index: letterCase === 'upper' ? capitalsOnly(all) : all,
  params,
  audio: { has: () => true, isRecorded: () => true },
  letterCase,
  tracing,
});
const TODAY: LocalDate = '2027-03-01';
const NOW = Date.parse(`${TODAY}T09:00:00Z`);
const BOXES: readonly Box[] = [0, 1, 2, 3, 4, 5];
const SEED = 20261210;
const RUNS = 200;

/** A progress state the app can reach, described by a few numbers fast-check can shrink. */
interface StateShape {
  /** Program steps fully introduced, in order. */
  stepsDone: number;
  /** Items of the next step introduced (its letter first, then its syllables or small letters). */
  partial: number;
  /** Letters the parent marked as known (Z4), possibly far ahead of the program. */
  known: LetterId[];
  knownSmall: SmallId[];
  /** The child was past level 5 before the app had small letters: their steps are still ahead. */
  updated: boolean;
  letterCase: LetterCase;
  tracing: boolean;
  /** Percent of the available reading words already introduced. */
  wordPercent: number;
  /** E0 phonemes already introduced. */
  phonemes: number;
  /** Graded letters and syllables in box 0: more than 2 hold the brake (G6), so no new material. */
  box0: number;
  /**
   * Records due today or earlier; the others are due later. A count, not a share: due reviews
   * come before first words, and a share of a large state would always fill the session.
   */
  due: number;
  /**
   * Letters and syllables still being learned: their first attempts do not pass the gate (D5)
   * yet. The others pass it; gate items that do not pass are consolidated before first words.
   */
  learning: number;
  /** Boxes, due dates, recent answers and the confusion log come from this seed. */
  seed: number;
  /** The child's accuracy in the session played on this state, in percent. */
  accuracy: number;
  length: SessionLength;
  kind: SessionKind;
  /** Words the parent added, in tiles. */
  own: { parts: string[]; name: boolean; photo: boolean }[];
}

/** Tiles a parent can make words of: taught syllables and others, letters, clusters, soft I, digraphs. */
const TILES =
  'MA LA TA ZO SIA KA JA GO NIA RIA PIO PIE BIA DAM NEK KRZYŚ STA MAŁ SZEK CZE DŹ RZE ĘT CHA A O N K Ś SZ';

const FIRST_SMALL = index.content.steps.findIndex((step) => step.small.length > 0);

const shapes: fc.Arbitrary<StateShape> = fc.record({
  stepsDone: fc.oneof(
    { weight: 3, arbitrary: fc.integer({ min: 0, max: index.content.steps.length }) },
    // the small letters are few steps of many
    { weight: 1, arbitrary: fc.integer({ min: FIRST_SMALL, max: FIRST_SMALL + 8 }) },
  ),
  partial: fc.nat({ max: 12 }),
  known: fc.subarray(index.content.letters.map((letter) => letter.id)),
  knownSmall: fc.oneof(
    { weight: 2, arbitrary: fc.constant<SmallId[]>([]) },
    { weight: 1, arbitrary: fc.subarray(index.content.smallLetters.map((small) => small.id)) },
  ),
  updated: fc.boolean(),
  letterCase: fc.oneof(
    { weight: 3, arbitrary: fc.constant<LetterCase>('lower') },
    { weight: 1, arbitrary: fc.constantFrom<LetterCase>('both', 'upper') },
  ),
  tracing: fc.boolean(),
  // Integers, not fc.double: fast-check biases doubles towards extreme values such as 1e-300.
  wordPercent: fc.integer({ min: 0, max: 100 }),
  phonemes: fc.nat({ max: index.content.phonemes.length }),
  box0: fc.nat({ max: 4 }),
  due: fc.nat({ max: 12 }),
  learning: fc.nat({ max: 6 }),
  seed: fc.nat(),
  accuracy: fc.integer({ min: 20, max: 100 }),
  length: fc.constantFrom<SessionLength>('short', 'normal'),
  // about 1 in 5 sessions is an extra one, which only reviews
  kind: fc.oneof(
    { weight: 4, arbitrary: fc.constant<SessionKind>('regular') },
    { weight: 1, arbitrary: fc.constant<SessionKind>('extra') },
  ),
  own: fc.array(
    fc.record({
      parts: fc.array(fc.constantFrom(...TILES.split(' ')), { minLength: 2, maxLength: 4 }),
      name: fc.boolean(),
      photo: fc.boolean(),
    }),
    { maxLength: 15 },
  ),
});

/** Introduced items in the order the program introduces them. */
function introducedIds(shape: StateShape): ItemId[] {
  const ids: ItemId[] = [];
  const itemsOf = ({ letter, syllables, small }: StepDef): ItemId[] => [
    ...(letter ? [letter] : []),
    ...syllables,
    ...(shape.updated || shape.letterCase === 'upper' ? [] : small),
  ];
  const { steps } = index.content;
  for (const step of steps.slice(0, shape.stepsDone)) ids.push(...itemsOf(step));
  const next = steps[shape.stepsDone];
  if (next) {
    const items = itemsOf(next);
    ids.push(...items.slice(0, shape.partial % (items.length + 1)));
  }
  return ids;
}

/**
 * A record with random but consistent Leitner data (dates between introduction and today). A
 * learned record passes the gate: a full window of first attempts, all right, on 2 or more days.
 */
function randomRecord(id: ItemId, rng: Rng, learned: boolean): ItemProgress {
  const introducedAt = addDays(TODAY, -((learned ? 2 : 1) + rng.int(30)));
  const someDayBefore = () => addDays(introducedAt, rng.int(daysBetween(introducedAt, TODAY)));
  const count = learned ? params.unlock.window : rng.int(params.unlock.window + 1);
  const recent: FirstAttempt[] = Array.from({ length: count }, (_, n) => ({
    date: learned && n < 2 ? addDays(introducedAt, n) : someDayBefore(),
    correct: learned || rng.next() < 0.75,
  })).sort((a, b) => daysBetween(b.date, a.date));
  const correctDays = [...new Set(recent.filter((a) => a.correct).map((a) => a.date))];
  // boxes 1-5 here; buildState puts shape.box0 items in box 0
  const box = BOXES[1 + rng.int(BOXES.length - 1)] ?? 1;
  return {
    ...newProgress(id, itemKindOf(id), introducedAt, 'engine', params),
    box,
    dueDate: addDays(TODAY, 1 + rng.int(6)),
    correctDays,
    recent,
    gradedCount: recent.length + rng.int(5),
    // a mistake after that lowers only the box
    masteredAt: correctDays.length >= 2 ? (correctDays.at(-1) ?? null) : null,
  };
}

function buildState(
  shape: StateShape,
  { content, wordNeeds }: ContentIndex,
): { progress: ProgressMap; attempts: AttemptLog[] } {
  const rng = createRng(shape.seed);
  const ids = introducedIds(shape);
  const met = new Set<ItemId>(ids);
  const words = content.words
    .filter(({ id, own: ofParent, parts, role }) =>
      ofParent === undefined
        ? role === 'reading' && parts.every((part) => met.has(part))
        : wordNeeds.get(id)?.every((need) => met.has(need)),
    )
    .filter(() => rng.int(100) < shape.wordPercent)
    .map((word) => word.id);
  const phonemes = index.content.phonemes.slice(0, shape.phonemes).map((phoneme) => phoneme.id);
  // sentences read before; the engine finds out which of them the child can still read today
  const sentences = index.content.sentences
    .filter(({ scene }) => scene.every((word) => words.includes(word)))
    .filter(() => rng.int(100) < shape.wordPercent / 2)
    .map((sentence) => sentence.id);
  const learning = new Set<ItemId>();
  for (let n = 0; n < shape.learning && ids.length > 0; n++) {
    const id = ids[rng.int(ids.length)];
    if (id !== undefined) learning.add(id);
  }
  const progress: Partial<Record<ItemId, ItemProgress>> = {};
  for (const id of [...ids, ...words, ...phonemes, ...sentences]) {
    progress[id] = randomRecord(id, rng, !learning.has(id));
  }
  const records = Object.values(progress).filter((record) => record !== undefined);
  for (let n = 0; n < shape.due && records.length > 0; n++) {
    const [record] = records.splice(rng.int(records.length), 1);
    if (record === undefined) continue;
    progress[record.id] = { ...record, dueDate: addDays(TODAY, -rng.int(4)) };
  }
  // few among hundreds: due, or a session would hardly ever come to them
  for (const id of words.filter(isPersonalWord)) {
    const record = progress[id];
    if (record !== undefined) progress[id] = { ...record, dueDate: TODAY };
  }
  // box 0 holds answered letters and syllables, due today (interval 0)
  const box0 = [...ids];
  for (let n = 0; n < shape.box0 && box0.length > 0; n++) {
    const [id] = box0.splice(rng.int(box0.length), 1);
    const record = id === undefined ? undefined : progress[id];
    if (id === undefined || record === undefined) continue;
    progress[id] = { ...record, box: 0, dueDate: TODAY, gradedCount: record.gradedCount + 1 };
  }

  // A few wrong answers between introduced letters: they make the engine prefer confused pairs.
  const letters = ids.filter((id) => itemKindOf(id) === 'letter');
  const attempts: AttemptLog[] = [];
  for (let n = rng.int(6); letters.length >= 2 && n > 0; n--) {
    const target = letters[rng.int(letters.length)] ?? 'letter:a';
    const chosen = letters.find((id) => id !== target) ?? target;
    const date = addDays(TODAY, -(1 + rng.int(13)));
    attempts.push({
      at: Date.parse(`${date}T09:00:00Z`) + n,
      date,
      sessionId: `${date}#1`,
      taskIndex: n,
      exercise: 'E2_FIND_LETTER',
      target,
      expected: null,
      chosen,
      options: [target, chosen],
      correct: false,
      attemptNo: 1,
      hintUsed: false,
      responseMs: 3000,
      scheduled: true,
    });
  }
  attempts.sort((a, b) => a.at - b.at);
  const known = [...shape.known, ...(shape.letterCase === 'upper' ? [] : shape.knownSmall)];
  return { progress: applyKnownLetters(progress, known, TODAY, params), attempts };
}

/** Plays one whole session on the state: every 13.4 violation of its tasks, and the tasks. */
function play(shape: StateShape): { violations: string[]; tasks: Task[] } {
  const all = indexOf(shape);
  const ctx = contextOf(shape, all);
  const { progress, attempts } = buildState(shape, all);
  const sessionId = `${TODAY}#1`;
  let state = startSession(ctx, {
    id: sessionId,
    kind: shape.kind,
    today: TODAY,
    now: NOW,
    seed: shape.seed,
    length: shape.length,
    progress,
    attempts,
    sessions: [],
  });
  const child = createRng(shape.seed + 1);
  const violations: string[] = [];
  const tasks: Task[] = [];
  for (let n = 0; n < 100; n++) {
    const next = nextTask(ctx, state, { activeMs: n * 25_000 });
    state = next.state;
    if (next.kind === 'end') return { violations, tasks };
    const task = next.task;
    tasks.push(task);
    violations.push(...displayViolations(task, all, state.progress));
    const at = NOW + n * 25_000;
    const { answer, attempts: logged } = answerAsChild(task, shape.accuracy / 100, child, {
      index: all,
      sessionId,
      date: TODAY,
      at,
    });
    state = answerTask(ctx, state, { taskId: task.id, answer, attempts: logged, at }).state;
  }
  return { violations: [...violations, 'the session did not end after 100 tasks'], tasks };
}

describe('13.4: only introduced graphemes on screen (property-based)', () => {
  it('holds for every task of a session played on a random progress state', () => {
    fc.assert(
      fc.property(shapes, (shape) => {
        expect(play(shape).violations).toEqual([]);
      }),
      { seed: SEED, numRuns: RUNS },
    );
  }, 120_000);

  it('the generator reaches the whole program, parent-known letters and words', () => {
    const samples = fc.sample(shapes, { seed: SEED, numRuns: RUNS });
    const states = samples.map((shape) => buildState(shape, indexOf(shape)).progress);
    const count = (test: (progress: ProgressMap) => boolean) => states.filter(test).length;
    expect(count((progress) => progress['letter:f'] !== undefined)).toBeGreaterThan(20);
    expect(
      count((progress) => Object.keys(progress).some((id) => id.startsWith('word:'))),
    ).toBeGreaterThan(50);
    expect(
      count((progress) => Object.values(progress).some((r) => r?.introducedBy === 'parent')),
    ).toBeGreaterThan(50);
  }, 120_000);

  it('the sessions played introduce new steps and first words', () => {
    // the new material is what 13.4 guards most: tiles and words never shown before
    const played = fc.sample(shapes, { seed: SEED, numRuns: RUNS }).map((s) => play(s).tasks);
    const runsWith = (test: (task: Task) => boolean) => played.filter((s) => s.some(test)).length;
    expect(runsWith((task) => task.source === 'new')).toBeGreaterThanOrEqual(30);
    expect(runsWith((task) => task.source === 'firstWord')).toBeGreaterThanOrEqual(8);
    // small letters on their own, and words written in them
    const isSmall = (text: string) => text !== text.toUpperCase();
    expect(runsWith((task) => task.introduces?.startsWith('small:') === true)).toBeGreaterThan(5);
    expect(
      runsWith(({ exercise, display }) => /^E[67]/.test(exercise) && display.every(isSmall)),
    ).toBeGreaterThan(10);
    // sentences, new ones and in small letters too
    const reads = (task: Task) => task.exercise === 'E8_READ_SENTENCE';
    expect(runsWith(reads)).toBeGreaterThanOrEqual(15);
    expect(runsWith((task) => reads(task) && task.introduces !== null)).toBeGreaterThan(5);
    expect(runsWith((task) => reads(task) && task.display.every(isSmall))).toBeGreaterThan(3);
    // words of the parent, names in small letters too
    const isOwn = ({ target }: Task) => isPersonalWord(target);
    const isName = (text: string) => /^[A-ZŁŚŻŹĆŃÓ][a-ząćęłńóśźż]+$/.test(text);
    expect(runsWith(isOwn)).toBeGreaterThan(20);
    expect(runsWith((task) => isOwn(task) && task.display.some(isName))).toBeGreaterThan(3);
  }, 120_000);
});
