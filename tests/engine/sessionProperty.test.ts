// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { withPersonalWords } from '../../src/content/personalWords';
import { addDays } from '../../src/engine/dates';
import { makePlanner, planEnding } from '../../src/engine/planner';
import { availableWords } from '../../src/engine/program';
import { createRng } from '../../src/engine/rng';
import { answerTask, nextTask, startSession } from '../../src/engine/session';
import type {
  AttemptLog,
  Box,
  ContentIndex,
  EngineContext,
  ItemId,
  ItemProgress,
  ProgressMap,
  Rng,
  SessionKind,
  SessionLength,
  Task,
  TaskGrade,
} from '../../src/engine/types';
import { FAMILY } from '../personalWords.helper';
import { attemptsFor } from './drive';
import {
  EARLIER,
  INDEX,
  LATER_INDEX,
  PARAMS,
  SMALL_INDEX,
  TODAY,
  YESTERDAY,
  attempt,
  ctxOf,
  item,
  recentOf,
} from './fixtures';
import { glyphsOf, newTodayOf, taskInvariantViolations } from './invariants';

/** The program's own words would leave little room for those of the parent. */
const ONLY_OWN = indexContent(
  withPersonalWords(
    { ...curriculum, sentences: [], words: curriculum.words.filter(({ role }) => role === 'cue') },
    FAMILY,
  ),
);

const BOXES: readonly Box[] = [0, 1, 2, 3, 4, 5];
const GRADES: readonly TaskGrade[] = [
  'correct',
  'correct',
  'correct',
  'hinted',
  'secondTry',
  'wrong',
];

function randomRecord(id: ItemId, rng: Rng, metToday: number): ItemProgress {
  const answers = rng.int(6);
  const pattern = Array.from({ length: answers }, () => (rng.next() < 0.8 ? '1' : '0')).join('');
  const parent = /^(letter|small):/.test(id) && rng.next() < 0.1;
  return item(id, {
    box: BOXES[rng.int(BOXES.length)] ?? 0,
    dueDate: addDays(TODAY, rng.int(7) - 3),
    introducedAt: !parent && rng.next() < metToday ? TODAY : EARLIER,
    introducedBy: parent ? 'parent' : 'engine',
    correctDays: [EARLIER, YESTERDAY].filter(() => rng.next() < 0.6),
    recent: recentOf(pattern),
    gradedCount: answers,
    // mastered once, whatever came later: words of the parent need it
    masteredAt: YESTERDAY,
  });
}

/**
 * Follows the program: the first k steps (the last one maybe partly), some words, some phonemes. Small
 * letters may be missing: an update of the app put their steps before what the child has done already.
 */
function randomProgress(index: ContentIndex, rng: Rng): ProgressMap {
  const { content } = index;
  // a word waits a day for everything in it, and names have many steps to wait for
  const metToday = index === ONLY_OWN ? 0.01 : 0.15;
  const records: Partial<Record<ItemId, ItemProgress>> = {};
  const steps = content.steps.slice(0, rng.int(content.steps.length + 1));
  const updated = content.smallLetters.length > 0 && rng.next() < 0.2;
  steps.forEach((step, n) => {
    if (updated && step.small.length > 0) return;
    const others: ItemId[] = [...step.syllables, ...step.small];
    const count = n === steps.length - 1 ? rng.int(others.length + 1) : others.length;
    const ids: ItemId[] = [...(step.letter === null ? [] : [step.letter])];
    ids.push(...others.slice(0, count));
    for (const id of ids) records[id] = randomRecord(id, rng, metToday);
  });
  for (const word of availableWords(index, records, TODAY, PARAMS)) {
    if (rng.next() < 0.4) records[word] = randomRecord(word, rng, metToday);
  }
  for (const phoneme of content.phonemes) {
    if (rng.next() < 0.5) records[phoneme.id] = randomRecord(phoneme.id, rng, metToday);
  }
  return records;
}

/** A few wrong answers between introduced items of the same kind (confusions). */
function randomConfusions(progress: ProgressMap, rng: Rng): AttemptLog[] {
  const records = Object.values(progress).filter(
    (p): p is ItemProgress => p !== undefined && p.kind !== 'word' && p.kind !== 'phoneme',
  );
  const out: AttemptLog[] = [];
  if (records.length < 2) return out;
  for (let n = rng.int(4); n > 0; n--) {
    const a = records[rng.int(records.length)];
    const b = records[rng.int(records.length)];
    if (a === undefined || b === undefined || a.kind !== b.kind || a.id === b.id) continue;
    out.push(attempt({ target: a.id, chosen: b.id, correct: false, date: YESTERDAY }));
  }
  return out;
}

function violationsOfRun(
  index: ContentIndex,
  stateSeed: number,
  sessionSeed: number,
  length: SessionLength,
): string[] {
  const rng = createRng(stateSeed);
  const progress = randomProgress(index, rng);
  const kind: SessionKind = rng.next() < 0.2 ? 'extra' : 'regular';
  const mixed = index.content.smallLetters.length > 0 && rng.next() < 0.3;
  const ctx: EngineContext = {
    ...ctxOf(),
    index,
    letterCase: mixed ? 'both' : 'lower',
    tracing: stateSeed % 4 !== 0,
  };
  let state = startSession(ctx, {
    id: `p${stateSeed}`,
    kind,
    today: TODAY,
    now: 0,
    seed: sessionSeed,
    length,
    progress,
    attempts: randomConfusions(progress, rng),
    sessions: [],
  });
  const planned: Task[] = [];
  const out: string[] = [];
  for (let guard = 0; guard < 100; guard++) {
    const next = nextTask(ctx, state, { activeMs: planned.length * 25_000 });
    state = next.state;
    if (next.kind === 'end') {
      // SPEC §5.1: a session without its ending task could not have built one (decision 37)
      const last = planned.at(-1);
      const pl = makePlanner(ctx, state, createRng(state.rngState));
      if (last !== undefined && last.source !== 'ending' && planEnding(pl) !== null) {
        out.push(`state ${stateSeed} seed ${sessionSeed}: ${next.reason} without the ending task`);
      }
      return out;
    }
    const task = next.task;
    const violations = taskInvariantViolations(task, {
      index,
      params: PARAMS,
      knownGlyphs: glyphsOf(index, state.progress),
      previous: planned,
      newToday: newTodayOf(state.progress, TODAY),
      kind,
      length,
    });
    out.push(...violations.map((v) => `state ${stateSeed} seed ${sessionSeed}: ${v}`));
    planned.push(task);
    const grade = task.graded ? (GRADES[rng.int(GRADES.length)] ?? 'correct') : 'ungraded';
    const attempts = grade === 'ungraded' ? [] : attemptsFor(task, state, grade);
    state = answerTask(ctx, state, { taskId: task.id, answer: grade, attempts, at: 0 }).state;
  }
  return [...out, `state ${stateSeed} seed ${sessionSeed}: the session did not end`];
}

describe.each([
  ['levels 1-5', INDEX],
  ['levels 1-7', LATER_INDEX],
  ['levels 1-7 with small letters', SMALL_INDEX],
  ['the whole program, all words to read added by the parent', ONLY_OWN],
])(
  'session property: every planned task is valid (13.4, §4, §5.1, G13, G15, G16), %s',
  (_, index) => {
    for (const length of ['normal', 'short'] as const) {
      it(`holds for 200 random progress states x 5 seeds (${length})`, () => {
        const violations: string[] = [];
        for (let stateSeed = 1; stateSeed <= 200; stateSeed++) {
          for (let seed = 1; seed <= 5; seed++) {
            violations.push(...violationsOfRun(index, stateSeed, seed, length));
          }
        }
        expect(violations.slice(0, 10)).toEqual([]);
      }, 60_000);
    }
  },
);
