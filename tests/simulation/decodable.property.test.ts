// @vitest-environment node
// SPEC 13.4: no string shown to the child (word, syllable tile, distractor, personal word) contains
// a grapheme the child has not been introduced to. Property-based, on random progress states,
// with the grapheme split and the soft-I rules (G1, G2). Personal words come in Etap 3.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent, itemKindOf } from '../../src/content/index';
import { addDays, daysBetween } from '../../src/engine/dates';
import { applyKnownLetters, newProgress } from '../../src/engine/leitner';
import { DEFAULT_ENGINE_PARAMS as params } from '../../src/engine/params';
import { createRng } from '../../src/engine/rng';
import { answerTask, nextTask, startSession } from '../../src/engine/session';
import type {
  AttemptLog,
  Box,
  EngineContext,
  FirstAttempt,
  ItemId,
  ItemProgress,
  LetterId,
  LocalDate,
  ProgressMap,
  Rng,
  SessionKind,
  SessionLength,
} from '../../src/engine/types';
import { answerAsChild } from './childModel';
import { displayViolations } from './checks';

const index = indexContent(curriculum);
const ctx: EngineContext = { index, params, audio: { has: () => true, isRecorded: () => true } };
const TODAY: LocalDate = '2027-03-01';
const NOW = Date.parse(`${TODAY}T09:00:00Z`);
const BOXES: readonly Box[] = [0, 1, 2, 3, 4, 5];

/** A progress state the app can reach, described by a few numbers fast-check can shrink. */
interface StateShape {
  /** Program steps fully introduced, in order. */
  stepsDone: number;
  /** Items of the next step introduced (its letter first, then its syllables in order). */
  partial: number;
  /** Letters the parent marked as known (Z4), possibly far ahead of the program. */
  known: LetterId[];
  /** Percent of the available reading words already introduced. */
  wordPercent: number;
  /** E0 phonemes already introduced. */
  phonemes: number;
  /** Boxes, due dates, recent answers and the confusion log come from this seed. */
  seed: number;
  /** The child's accuracy in the session played on this state, in percent. */
  accuracy: number;
  length: SessionLength;
  kind: SessionKind;
}

const shapes: fc.Arbitrary<StateShape> = fc.record({
  stepsDone: fc.integer({ min: 0, max: index.content.steps.length }),
  partial: fc.nat({ max: 12 }),
  known: fc.subarray(index.content.letters.map((letter) => letter.id)),
  // Integers, not fc.double: fast-check biases doubles towards extreme values such as 1e-300.
  wordPercent: fc.integer({ min: 0, max: 100 }),
  phonemes: fc.nat({ max: index.content.phonemes.length }),
  seed: fc.nat(),
  accuracy: fc.integer({ min: 20, max: 100 }),
  length: fc.constantFrom<SessionLength>('short', 'normal'),
  kind: fc.constantFrom<SessionKind>('regular', 'extra'),
});

/** Introduced items in the order the program introduces them. */
function introducedIds(shape: StateShape): ItemId[] {
  const ids: ItemId[] = [];
  const steps = index.content.steps;
  for (const step of steps.slice(0, shape.stepsDone)) {
    if (step.letter) ids.push(step.letter);
    ids.push(...step.syllables);
  }
  const next = steps[shape.stepsDone];
  if (next) {
    const items: ItemId[] = [...(next.letter ? [next.letter] : []), ...next.syllables];
    ids.push(...items.slice(0, shape.partial % (items.length + 1)));
  }
  return ids;
}

/** A record with random but consistent Leitner data (dates between introduction and today). */
function randomRecord(id: ItemId, rng: Rng): ItemProgress {
  const introducedAt = addDays(TODAY, -(1 + rng.int(30)));
  const someDayBefore = () => addDays(introducedAt, rng.int(daysBetween(introducedAt, TODAY)));
  const recent: FirstAttempt[] = Array.from({ length: rng.int(params.unlock.window + 1) }, () => ({
    date: someDayBefore(),
    correct: rng.next() < 0.75,
  })).sort((a, b) => daysBetween(b.date, a.date));
  const correctDays = [...new Set(recent.filter((a) => a.correct).map((a) => a.date))];
  const box = BOXES[rng.int(BOXES.length)] ?? 0;
  return {
    ...newProgress(id, itemKindOf(id), introducedAt, 'engine', params),
    box,
    dueDate: addDays(TODAY, rng.int(10) - 3),
    correctDays,
    recent,
    gradedCount: recent.length + rng.int(5),
    masteredAt: box >= 3 && correctDays.length >= 2 ? (correctDays.at(-1) ?? null) : null,
  };
}

function buildState(shape: StateShape): { progress: ProgressMap; attempts: AttemptLog[] } {
  const rng = createRng(shape.seed);
  const ids = introducedIds(shape);
  const parts = new Set<ItemId>(ids);
  const words = index.content.words
    .filter((word) => word.role === 'reading' && word.parts.every((part) => parts.has(part)))
    .filter(() => rng.int(100) < shape.wordPercent)
    .map((word) => word.id);
  const phonemes = index.content.phonemes.slice(0, shape.phonemes).map((phoneme) => phoneme.id);
  const progress: Partial<Record<ItemId, ItemProgress>> = {};
  for (const id of [...ids, ...words, ...phonemes]) progress[id] = randomRecord(id, rng);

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
  return { progress: applyKnownLetters(progress, shape.known, TODAY, params), attempts };
}

/** Plays one whole session on the state and returns every 13.4 violation of its tasks. */
function violationsOf(shape: StateShape): string[] {
  const { progress, attempts } = buildState(shape);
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
  for (let n = 0; n < 100; n++) {
    const next = nextTask(ctx, state, { activeMs: n * 25_000 });
    state = next.state;
    if (next.kind === 'end') return violations;
    const task = next.task;
    violations.push(...displayViolations(task, index, state.progress));
    const at = NOW + n * 25_000;
    const { answer, attempts: logged } = answerAsChild(task, shape.accuracy / 100, child, {
      index,
      sessionId,
      date: TODAY,
      at,
    });
    state = answerTask(ctx, state, { taskId: task.id, answer, attempts: logged, at }).state;
  }
  return [...violations, 'the session did not end after 100 tasks'];
}

describe('13.4: only introduced graphemes on screen (property-based)', () => {
  it('holds for every task of a session played on a random progress state', () => {
    fc.assert(
      fc.property(shapes, (shape) => {
        expect(violationsOf(shape)).toEqual([]);
      }),
      { seed: 20261210, numRuns: 200 },
    );
  }, 120_000);

  it('the generator reaches the whole program, parent-known letters and words', () => {
    const samples = fc.sample(shapes, { seed: 20261210, numRuns: 200 });
    const states = samples.map((shape) => buildState(shape).progress);
    const count = (test: (progress: ProgressMap) => boolean) => states.filter(test).length;
    expect(count((progress) => progress['letter:f'] !== undefined)).toBeGreaterThan(20);
    expect(
      count((progress) => Object.keys(progress).some((id) => id.startsWith('word:'))),
    ).toBeGreaterThan(50);
    expect(
      count((progress) => Object.values(progress).some((r) => r?.introducedBy === 'parent')),
    ).toBeGreaterThan(50);
  });
});
