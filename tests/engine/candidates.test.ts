// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  blockTask,
  confusedCandidates,
  consolidateCandidates,
  reviewCandidates,
  e0Candidates,
  fillCandidates,
  firstWordCandidates,
  requeueCandidates,
  wordsBeforeReviews,
} from '../../src/engine/candidates';
import { makePlanner } from '../../src/engine/planner';
import type { Candidate, Planner } from '../../src/engine/planner';
import { createRng } from '../../src/engine/rng';
import type {
  ItemId,
  ItemProgress,
  NewBlock,
  ProgressMap,
  SessionState,
  SessionTaskEntry,
  TaskSource,
} from '../../src/engine/types';
import {
  CONTENT,
  EARLIER,
  M_FAMILY,
  TODAY,
  TOMORROW,
  VOWEL_IDS,
  YESTERDAY,
  attempt,
  ctxOf,
  deepFreeze,
  e0Task,
  e2Task,
  item,
  masteredItem,
  passingItem,
  progressOf,
  recentOf,
  sessionRecord,
  sessionState,
} from './fixtures';

function planner(state: Partial<SessionState>): Planner {
  return makePlanner(ctxOf(), deepFreeze(sessionState(state)), createRng(1));
}

/** Answered E2-shaped tasks on `targets` at indexes 0, 1, 2, ... with the given source. */
function history(source: TaskSource, ...targets: ItemId[]): SessionTaskEntry[] {
  return targets.map((target, index) => {
    const task = e2Task({ id: `s1#${index}`, index, target, source });
    return { task, result: { taskId: task.id, answer: 'correct', attempts: [], at: 0 } };
  });
}

/** The item was introduced in this session. */
function met(item: ItemId): SessionTaskEntry[] {
  return history('new', item).map(({ task, result }) => ({
    task: { ...task, introduces: item },
    result,
  }));
}

const items = (candidates: readonly Candidate[]): ItemId[] => candidates.map((c) => c.item);

describe('reviewCandidates (G15 review mix)', () => {
  it('offers items due at the start, not new, not yet graded today', () => {
    const progress = progressOf(
      item('letter:a', { box: 1 }),
      item('letter:o', {
        box: 1,
        day: { date: TODAY, startBox: 1, graded: 1, rose: false, dropped: false },
      }),
      item('letter:u', { box: 1 }),
      item('letter:i', { introducedAt: TODAY }),
    );
    const scheduledAtStart: ItemId[] = ['letter:a', 'letter:o', 'letter:i'];
    const due = (tasks: SessionTaskEntry[]) =>
      items(
        reviewCandidates(planner({ progress, scheduledAtStart, tasks })).filter(
          (c) => c.source === 'review',
        ),
      );
    expect(due(met('letter:i'))).toEqual(['letter:a']);
    // met in an earlier session of the day that was left before any question about it
    expect(due([])).toEqual(['letter:i', 'letter:a']);
  });

  it('gives turns to due learning items, gate items and due high ones; an empty turn passes on', () => {
    const progress = progressOf(
      passingItem('letter:a', { box: 2, dueDate: TODAY }),
      passingItem('letter:o', { box: 0, dueDate: TODAY }),
      masteredItem('letter:u', { dueDate: EARLIER }),
      passingItem('letter:i', { box: 4, dueDate: YESTERDAY }),
      item('letter:e', { box: 1, dueDate: TOMORROW, recent: recentOf('1') }),
    );
    const scheduledAtStart: ItemId[] = ['letter:a', 'letter:o', 'letter:u', 'letter:i'];
    const after = (...done: ItemId[]) =>
      items(
        reviewCandidates(
          planner({ progress, scheduledAtStart, tasks: history('review', ...done) }),
        ),
      );
    const learning = ['letter:o', 'letter:a'];
    const high = ['letter:u', 'letter:i'];
    expect(after()).toEqual([...learning, 'letter:e', ...high]);
    expect(after('letter:y')).toEqual(['letter:e', ...learning, ...high]);
    expect(after('letter:y', 'letter:m')).toEqual([...high, ...learning, 'letter:e']);
  });

  it('takes a missed item (box 0) first, then the most overdue: no box waits for the lower ones', () => {
    const progress = progressOf(
      item('letter:a', { box: 1, dueDate: TODAY }),
      item('letter:o', { box: 1, dueDate: YESTERDAY }),
      item('letter:u', { box: 2, dueDate: EARLIER }),
      item('letter:i', { box: 2, dueDate: YESTERDAY }),
      item('letter:e', { box: 0, dueDate: TODAY }),
    );
    const scheduledAtStart: ItemId[] = ['letter:a', 'letter:o', 'letter:u', 'letter:i', 'letter:e'];
    const due = reviewCandidates(planner({ progress, scheduledAtStart }));
    expect(items(due.filter((c) => c.source === 'review'))).toEqual([
      'letter:e',
      'letter:u',
      'letter:o',
      'letter:i',
      'letter:a',
    ]);
  });
});

describe('consolidateCandidates', () => {
  it('offers the failing gate items of the current level, the fewest first attempts first', () => {
    const progress = progressOf(
      passingItem('letter:a'),
      item('letter:o', { recent: recentOf('11') }),
      item('letter:u', { recent: recentOf('1') }),
      passingItem('letter:i'),
      item('letter:e', { introducedAt: TODAY }),
    );
    const candidates = consolidateCandidates(planner({ progress, tasks: met('letter:e') }));
    expect(items(candidates)).toEqual(['letter:u', 'letter:o']);
    expect(candidates.every((c) => c.source === 'consolidate')).toBe(true);
    // the next session of the day practises the new letter like the others
    expect(items(consolidateCandidates(planner({ progress })))).toEqual([
      'letter:e',
      'letter:u',
      'letter:o',
    ]);
  });
});

describe('e0Candidates (G8 side path)', () => {
  const e0Done = [1, 2, 3].map((n) =>
    sessionRecord({ id: `r${n}`, startedAt: n, e0: { total: 2, correct: 2 } }),
  );

  it('offers nothing once the side path is done', () => {
    expect(e0Candidates(planner({ sessions: e0Done }))).toEqual([]);
  });

  it('plans up to 2 E0 tasks in a normal session and 1 in a short one', () => {
    const tasks: SessionTaskEntry[] = [{ task: e0Task(), result: null }];
    expect(e0Candidates(planner({ tasks })).length).toBeGreaterThan(0);
    expect(e0Candidates(planner({ tasks, length: 'short' }))).toEqual([]);
  });

  it('takes due phonemes first, then unseen ones; an extra session only reviews', () => {
    const progress: ProgressMap = progressOf(
      item('phon:l', { box: 1 }),
      item('phon:k', { box: 1, dueDate: TOMORROW }),
    );
    expect(items(e0Candidates(planner({ progress })))).toEqual(['phon:l', 'phon:m', 'phon:k']);
    expect(items(e0Candidates(planner({ progress, kind: 'extra' })))).toEqual(['phon:l', 'phon:k']);
  });
});

describe('firstWordCandidates (G7)', () => {
  const learned = [...VOWEL_IDS, 'letter:m' as const, ...M_FAMILY].map((id) =>
    item(id, { box: 2 }),
  );
  const progress = progressOf(...learned);

  it('offers available words never seen; none in an extra session', () => {
    expect(items(firstWordCandidates(planner({ progress })))).toEqual(['word:mama', 'word:emu']);
    const seen = progressOf(...learned, item('word:mama'));
    expect(items(firstWordCandidates(planner({ progress: seen })))).toEqual(['word:emu']);
    expect(firstWordCandidates(planner({ progress, kind: 'extra' }))).toEqual([]);
  });

  it('takes the words of the last step first while the next step waits, then the oldest', () => {
    const upToT: ItemId[] = CONTENT.steps
      .slice(0, CONTENT.steps.findIndex((step) => step.id === 'step:t') + 1)
      .flatMap((step) => [...(step.letter === null ? [] : [step.letter]), ...step.syllables]);
    const known = upToT.map((id) => item(id, { box: 2 }));
    const words = (...met: ItemId[]) =>
      items(
        firstWordCandidates(
          planner({ progress: progressOf(...known, ...met.map((id) => item(id))) }),
        ),
      );
    const [ofM, ofL] = [
      ['word:mama', 'word:emu'],
      ['word:lama', 'word:lamy'],
    ] as const;
    const ofT = ['word:tata', 'word:mata', 'word:motyle', 'word:mamuty'] as const;
    expect(words()).toEqual([...ofT, ...ofL, ...ofM]);
    expect(words(ofT[0], ofT[1], ofT[2])).toEqual([ofT[3], ...ofL, ...ofM]);
    // all four are met: step G no longer waits for words, so those left behind have their turn
    expect(words(...ofT)).toEqual([...ofM, ...ofL]);
  });

  it('stops at 2 first words in a normal session and 1 in a short one', () => {
    const tasks = history('firstWord', 'word:lama');
    expect(firstWordCandidates(planner({ progress, tasks }))).not.toEqual([]);
    expect(firstWordCandidates(planner({ progress, tasks, length: 'short' }))).toEqual([]);
  });
});

describe('wordsBeforeReviews', () => {
  const ids = [...CONTENT.letters, ...CONTENT.syllables].map(({ id }) => id);
  /** A short session (12 tasks) after its warm-up, so 9 are left; `due` items wait for a review. */
  const afterWarmup = (due: number, overrides: Partial<ItemProgress> = {}) => ({
    length: 'short' as const,
    progress: progressOf(...ids.map((id) => item(id, { box: 2, ...overrides }))),
    scheduledAtStart: ids.slice(0, due),
    tasks: history('warmup', 'word:lama', 'word:mata', 'word:emu'),
  });

  const before = (state: Partial<SessionState>) => items(wordsBeforeReviews(planner(state)));

  it('brings one word a session', () => {
    const state = afterWarmup(3);
    expect(before(state)).toEqual(items(firstWordCandidates(planner(state))));
    expect(before(state)).toContain('word:mama');
    const tasks = [...state.tasks, ...history('firstWord', 'word:mama')];
    expect(before({ ...state, tasks })).toEqual([]);
  });

  it('brings none while more items in learning are due than the session has tasks left', () => {
    expect(before(afterWarmup(9))).not.toEqual([]);
    expect(before(afterWarmup(10))).toEqual([]);
    // what the child already knows well does not hold a new word back
    expect(before(afterWarmup(10, { box: 4 }))).not.toEqual([]);
  });
});

describe('confusedCandidates (§5.3)', () => {
  it('offers introduced confused items, the most confused first', () => {
    const letters: ItemId[] = ['letter:a', 'letter:o', 'letter:u', 'letter:i'];
    const progress = progressOf(
      ...letters.map((id) => item(id, { box: 2 })),
      item('letter:e', { introducedAt: TODAY }),
    );
    const wrong = (target: ItemId, chosen: ItemId) =>
      attempt({ target, chosen, correct: false, date: YESTERDAY });
    const attempts = [
      wrong('letter:a', 'letter:o'),
      wrong('letter:u', 'letter:i'),
      wrong('letter:u', 'letter:i'),
      wrong('letter:y', 'letter:e'),
      wrong('phon:k', 'phon:l'),
    ];
    const tasks = met('letter:e');
    expect(items(confusedCandidates(planner({ progress, attempts, tasks })))).toEqual([
      'letter:u',
      'letter:i',
      'letter:a',
      'letter:o',
    ]);
  });
});

describe('fillCandidates', () => {
  it('offers mastered items first, then the least practised in this session', () => {
    const progress = progressOf(
      item('letter:o', { box: 1 }),
      masteredItem('letter:a'),
      item('letter:u'),
    );
    const tasks = history('review', 'letter:o', 'letter:e', 'letter:y');
    expect(items(fillCandidates(planner({ progress, tasks })))).toEqual([
      'letter:a',
      'letter:u',
      'letter:o',
    ]);
  });

  it('in a later session of the day, first what the earlier ones asked least', () => {
    const asked = (graded: number) => ({
      day: { date: TODAY, startBox: 0 as const, graded, rose: false, dropped: false },
    });
    const progress = progressOf(
      masteredItem('letter:a', asked(3)),
      masteredItem('letter:o'),
      masteredItem('letter:u', asked(1)),
      item('letter:i', asked(2)),
      item('letter:e', { box: 2 }),
    );
    expect(items(fillCandidates(planner({ progress })))).toEqual([
      'letter:o',
      'letter:u',
      'letter:a',
      'letter:e',
      'letter:i',
    ]);
  });
});

describe('requeueCandidates', () => {
  it('offers the requeued items that may appear now', () => {
    const tasks = history('review', 'letter:o', 'letter:e', 'letter:a');
    const pl = planner({ requeue: ['letter:a', 'letter:o'], tasks });
    expect(requeueCandidates(pl)).toEqual([{ item: 'letter:o', source: 'requeue' }]);
  });
});

describe('blockTask (§6.6)', () => {
  const vowels = progressOf(...VOWEL_IDS.map((id) => item(id, { box: 2 })));
  const block = (...queue: NewBlock['queue']): NewBlock => ({
    decision: { kind: 'newStep', step: 'step:m', items: ['letter:m', 'syl:ma'] },
    queue,
  });

  it('plans the first intro and consumes it from the queue', () => {
    const pl = planner({
      progress: vowels,
      block: block({ item: 'letter:m', intro: true }, { item: 'syl:ma', intro: true }),
    });
    expect(blockTask(pl, false)).toMatchObject({
      exercise: 'E1_INTRO_LETTER',
      source: 'new',
      step: 'step:m',
    });
    expect(pl.state.block?.queue).toEqual([{ item: 'syl:ma', intro: true }]);
  });

  it('runs at most 2 block tasks in a row unless nothing else can be planned', () => {
    const state = {
      progress: vowels,
      tasks: history('new', 'letter:e', 'letter:y'),
      block: block({ item: 'letter:m', intro: true }),
    };
    expect(blockTask(planner(state), false)).toBeNull();
    expect(blockTask(planner(state), true)?.target).toBe('letter:m');
  });

  it('keeps practice waiting for its intro and drops practice that cannot be built', () => {
    const waiting = planner({ progress: vowels, block: block({ item: 'letter:m', intro: false }) });
    expect(blockTask(waiting, false)).toBeNull();
    expect(waiting.state.block?.queue).toEqual([{ item: 'letter:m', intro: false }]);
    const alone = planner({
      progress: progressOf(item('letter:a')),
      block: block({ item: 'letter:a', intro: false }),
    });
    expect(blockTask(alone, false)).toBeNull();
    expect(alone.state.block?.queue).toEqual([]);
  });
});
