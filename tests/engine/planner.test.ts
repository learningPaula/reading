// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/engine/dates';
import {
  blockedCorrectIndex,
  canAppear,
  makePlanner,
  planEasy,
  planEnding,
  planWarmup,
  planningView,
  tryCandidates,
} from '../../src/engine/planner';
import type { Planner } from '../../src/engine/planner';
import { createRng } from '../../src/engine/rng';
import { buildTask } from '../../src/engine/taskBuilder';
import type {
  EngineParams,
  ExerciseId,
  ItemId,
  ItemProgress,
  SessionState,
  SessionTaskEntry,
} from '../../src/engine/types';
import {
  EARLIER,
  M_FAMILY,
  PARAMS,
  TODAY,
  TOMORROW,
  VOWEL_IDS,
  attempt,
  ctxOf,
  deepFreeze,
  e2Task,
  entry,
  item,
  masteredItem,
  progressOf,
  sessionRecord,
  sessionState,
  viewOf,
} from './fixtures';

const AFTER_TOMORROW = addDays(TOMORROW, 1);

/** Vowels, M and its family learned long ago (box 2), MAMA seen before. */
const LEARNED: readonly ItemProgress[] = [
  ...[...VOWEL_IDS, 'letter:m' as const, ...M_FAMILY].map((id) => item(id, { box: 2 })),
  item('word:mama', { box: 2 }),
];

/** A real task of `exercise` on `target` at `index`, already answered "correct". */
function past(
  target: ItemId,
  exercise: ExerciseId,
  index: number,
  introduces: ItemId | null = null,
): SessionTaskEntry {
  const task = buildTask(
    {
      item: target,
      exercise,
      source: 'review',
      index,
      sessionId: 's1',
      scheduled: true,
      isNew: introduces !== null,
      introduces,
      step: null,
      optionCount: null,
      blockedCorrectIndex: null,
      exclude: new Set(),
    },
    viewOf(progressOf(...LEARNED)),
    createRng(index + 1),
  );
  if (task === null) throw new Error(`cannot build ${exercise} ${target}`);
  return { task, result: { taskId: task.id, answer: 'correct', attempts: [], at: 0 } };
}

const targets = (...ids: ItemId[]): SessionTaskEntry[] =>
  ids.map((id, index) => past(id, 'E2_FIND_LETTER', index));

function planner(state: Partial<SessionState>, params: EngineParams = PARAMS, seed = 1): Planner {
  const base = sessionState({ progress: progressOf(...LEARNED), ...state });
  return makePlanner(ctxOf(undefined, params), deepFreeze(base), createRng(seed));
}

describe('planningView', () => {
  it('new is what this session introduced, not an earlier one today nor the parent (Z4)', () => {
    const intro = past('letter:a', 'E1_INTRO_LETTER', 0, 'letter:a');
    const pending = { ...past('letter:e', 'E1_INTRO_LETTER', 1, 'letter:e'), result: null };
    const view = planningView(
      ctxOf(),
      sessionState({
        progress: progressOf(
          item('letter:a', { introducedAt: TODAY }),
          item('letter:i', { introducedAt: TODAY }),
          item('letter:o', { introducedAt: TODAY, introducedBy: 'parent' }),
          item('letter:u', { introducedAt: EARLIER }),
        ),
        tasks: [intro, pending],
      }),
    );
    expect([...view.newInSession]).toEqual(['letter:a']);
  });

  it('reads confusions from the attempts and the E0 status from earlier sessions', () => {
    const e0Session = (n: number) =>
      sessionRecord({ id: `r${n}`, startedAt: n, e0: { total: 2, correct: 2 } });
    const view = planningView(
      ctxOf(),
      sessionState({
        attempts: [attempt({ correct: false, chosen: 'letter:o' })],
        sessions: [e0Session(1), e0Session(2), e0Session(3)],
      }),
    );
    expect(view.confusions.get('letter:a')?.get('letter:o')).toBe(1);
    expect(view.e0Done).toBe(true);
  });
});

describe('canAppear (G15)', () => {
  it('needs at least 2 other tasks since the last appearance', () => {
    const pl = planner({ tasks: targets('letter:a', 'letter:o', 'letter:u') });
    expect(canAppear(pl, 'letter:a')).toBe(true);
    expect(canAppear(pl, 'letter:o')).toBe(false);
    expect(canAppear(pl, 'letter:u')).toBe(false);
    expect(canAppear(pl, 'letter:i')).toBe(true);
  });

  it('never lets a removed item appear', () => {
    expect(canAppear(planner({ removed: ['letter:i'] }), 'letter:i')).toBe(false);
  });

  it('caps appearances at 3, and at 5 for an item new in this session', () => {
    const order: ItemId[] = ['letter:a', 'letter:o', 'letter:u'];
    const again = targets(...order, ...order, ...order).slice(1);
    const old = [past('letter:a', 'E2_FIND_LETTER', 0), ...again];
    expect(canAppear(planner({ tasks: old }), 'letter:a')).toBe(false);
    const fresh = [past('letter:a', 'E1_INTRO_LETTER', 0, 'letter:a'), ...again];
    expect(canAppear(planner({ tasks: fresh }), 'letter:a')).toBe(true);
  });
});

describe('blockedCorrectIndex (G13, decision 33)', () => {
  const choiceAt = (index: number, correctIndex: number): SessionTaskEntry =>
    entry(e2Task({ id: `s1#${String(index)}`, index, correctIndex }), 'correct');

  it('blocks a position only after maxSamePositionInRow tasks in a row had it', () => {
    expect(blockedCorrectIndex(sessionState(), PARAMS)).toBeNull();
    const once = sessionState({ tasks: [choiceAt(0, 1)] });
    expect(blockedCorrectIndex(once, PARAMS)).toBeNull();
    const twice = sessionState({ tasks: [choiceAt(0, 1), choiceAt(1, 1)] });
    expect(blockedCorrectIndex(twice, PARAMS)).toBe(1);
    const mixed = sessionState({ tasks: [choiceAt(0, 0), choiceAt(1, 1)] });
    expect(blockedCorrectIndex(mixed, PARAMS)).toBeNull();
    const literal: EngineParams = {
      ...PARAMS,
      session: { ...PARAMS.session, maxSamePositionInRow: 1 },
    };
    expect(blockedCorrectIndex(once, literal)).toBe(1);
  });

  it('reads an E4 question; a task without a question ends the run', () => {
    const blend = past('syl:ma', 'E4_BLEND', 1);
    const question = blend.task.exercise === 'E4_BLEND' ? blend.task.question : null;
    if (question === null) throw new Error('no E4 question');
    const blends = sessionState({ tasks: [choiceAt(0, question.correctIndex), blend] });
    expect(blockedCorrectIndex(blends, PARAMS)).toBe(question.correctIndex);
    const build = past('word:mama', 'E6_BUILD_WORD', 2);
    const broken = sessionState({ tasks: [choiceAt(0, 1), choiceAt(1, 1), build] });
    expect(blockedCorrectIndex(broken, PARAMS)).toBeNull();
  });
});

describe('tryCandidates', () => {
  it('skips candidates without a task and returns the first buildable one', () => {
    const task = tryCandidates(planner({}), [
      { item: 'word:mis', source: 'fill' },
      { item: 'letter:a', source: 'fill' },
    ]);
    expect(task?.target).toBe('letter:a');
    expect(task?.source).toBe('fill');
  });

  it('defers a 4th task of the same exercise in a row while another can be planned', () => {
    const pl = planner({ tasks: targets('letter:o', 'letter:u', 'letter:i') });
    const task = tryCandidates(pl, [
      { item: 'letter:y', source: 'fill' },
      { item: 'syl:ma', source: 'fill' },
    ]);
    expect(task?.exercise).toBe('E5_FIND_SYLLABLE');
  });

  it('plans the 4th task of the same exercise when nothing else can be planned', () => {
    const pl = planner({ tasks: targets('letter:o', 'letter:u', 'letter:i') });
    expect(tryCandidates(pl, [{ item: 'letter:y', source: 'fill' }])?.exercise).toBe(
      'E2_FIND_LETTER',
    );
  });

  it('prefers the practice types in use once 4 are used (G27, soft)', () => {
    const tasks = [
      past('letter:a', 'E2_FIND_LETTER', 0),
      past('letter:o', 'E3_FIRST_LETTER', 1),
      past('syl:mo', 'E5_FIND_SYLLABLE', 2),
      past('word:mama', 'E6_BUILD_WORD', 3),
    ];
    const progress = progressOf(...LEARNED, item('syl:ma', { box: 1 }));
    const candidate = [{ item: 'syl:ma' as const, source: 'review' as const }];
    expect(tryCandidates(planner({ tasks, progress }), candidate)?.exercise).toBe(
      'E5_FIND_SYLLABLE',
    );
    const loose = { ...PARAMS, session: { ...PARAMS.session, maxExerciseTypes: 5 } };
    expect(tryCandidates(planner({ tasks, progress }, loose), candidate)?.exercise).toBe(
      'E4_BLEND',
    );
  });

  it('never offers an item removed from the session (G15)', () => {
    const offered = new Set<ItemId>();
    for (let seed = 1; seed <= 30; seed++) {
      const task = tryCandidates(planner({ removed: ['letter:o'] }, PARAMS, seed), [
        { item: 'letter:a', source: 'fill' },
      ]);
      expect(task?.exercise).toBe('E2_FIND_LETTER');
      for (const o of task !== null && 'options' in task ? task.options : []) offered.add(o.item);
    }
    expect(offered.has('letter:o')).toBe(false);
    expect(offered.has('letter:u')).toBe(true);
  });

  it('plans an intro as E1 for a letter and E4 for a syllable', () => {
    const progress = progressOf(...LEARNED.filter((p) => p.id !== 'syl:mu'));
    const pl = planner({ progress });
    const letter = tryCandidates(pl, [{ item: 'letter:l', source: 'new', introduces: true }]);
    expect(letter).toMatchObject({ exercise: 'E1_INTRO_LETTER', introduces: 'letter:l' });
    const syllable = tryCandidates(pl, [{ item: 'syl:mu', source: 'new', introduces: true }]);
    expect(syllable).toMatchObject({ exercise: 'E4_BLEND', introduces: 'syl:mu', isNew: true });
  });
});

describe('planWarmup (SPEC §5.1, G8, G15)', () => {
  it('takes mastered items first, the most overdue first, with 2 options', () => {
    const progress = progressOf(
      masteredItem('letter:a', { dueDate: TODAY }),
      masteredItem('letter:o', { dueDate: EARLIER }),
      item('letter:u', { box: 2 }),
    );
    const task = planWarmup(planner({ progress }));
    expect(task).toMatchObject({ target: 'letter:o', source: 'warmup' });
    expect(task !== null && 'options' in task ? task.options : []).toHaveLength(2);
  });

  it('takes the highest box first when nothing is mastered', () => {
    const progress = progressOf(
      item('letter:a', { box: 1 }),
      item('letter:o', { box: 2 }),
      item('letter:u'),
    );
    expect(planWarmup(planner({ progress }))?.target).toBe('letter:o');
  });

  it('has nothing to offer when nothing is introduced (G8)', () => {
    expect(planWarmup(planner({ progress: {} }))).toBeNull();
  });

  it('never offers a new item as an option', () => {
    const progress = progressOf(
      item('letter:a', { box: 2 }),
      item('letter:o', { box: 2 }),
      item('letter:u', { introducedAt: TODAY }),
    );
    const offered = (tasks: SessionTaskEntry[]) =>
      Array.from({ length: 30 }, (_, seed) => {
        const task = planWarmup(planner({ progress, tasks }, PARAMS, seed + 1));
        return task !== null && 'options' in task ? task.options.map((o) => o.item) : [];
      }).flat();
    expect(offered([past('letter:u', 'E1_INTRO_LETTER', 0, 'letter:u')])).not.toContain('letter:u');
    // met in an earlier session of the day
    expect(offered([])).toContain('letter:u');
  });

  it('begins a later session of the day with what the earlier ones asked least', () => {
    const asked = (graded: number) => ({
      dueDate: TOMORROW,
      day: { date: TODAY, startBox: 3 as const, graded, rose: false, dropped: false },
    });
    const progress = progressOf(
      masteredItem('letter:a', asked(2)),
      masteredItem('letter:o', asked(1)),
      masteredItem('letter:u', { dueDate: AFTER_TOMORROW }),
      item('letter:i', { box: 2, ...asked(1) }),
      item('letter:e', { box: 1 }),
    );
    const order = (
      state: Partial<SessionState> = {},
      removed: readonly ItemId[] = [],
    ): ItemId[] => {
      const task = planWarmup(planner({ ...state, progress, removed }));
      return task === null ? [] : [task.target, ...order(state, [...removed, task.target])];
    };
    // the fifth one has no wrong answer left next to it
    expect(order()).toEqual(['letter:u', 'letter:o', 'letter:a', 'letter:e']);
    // the answers of this session itself change nothing
    const here = targets('letter:a', 'letter:o', 'letter:a', 'letter:i', 'letter:y', 'letter:y');
    expect(order({ tasks: here })).toEqual(['letter:a', 'letter:o', 'letter:u', 'letter:i']);
  });
});

describe('a later session of the day begins and ends with what went well (SPEC §5.1)', () => {
  const today = (graded: number, correct: boolean) => ({
    dueDate: TOMORROW,
    day: { date: TODAY, startBox: 1 as const, graded, rose: false, dropped: false },
    recent: [{ date: TODAY, correct }],
  });
  // U and O left the last session after their first answer: the least asked, but no good start
  const missed = [
    item('letter:u', { box: 1, ...today(1, false) }),
    masteredItem('letter:o', today(1, false)),
  ];
  const progress = progressOf(
    ...missed,
    item('letter:a', { box: 2, ...today(3, true) }),
    item('letter:i', { box: 1, ...today(2, true) }),
  );

  it('the warm-up asks what the child has just missed last, also when it is mastered', () => {
    const order = (removed: readonly ItemId[]): ItemId[] => {
      const task = planWarmup(planner({ progress, removed }));
      return task === null ? [] : [task.target, ...order([...removed, task.target])];
    };
    expect(order([])).toEqual(['letter:i', 'letter:a', 'letter:o']);
  });

  it('so do the easy task and the last one', () => {
    expect(planEasy(planner({ progress }), 'easy')?.target).toBe('letter:i');
    expect(planEnding(planner({ progress, errors: { 'letter:i': 1 } }))?.target).toBe('letter:a');
    const fresh = progressOf(...missed, item('letter:y'));
    expect(planEnding(planner({ progress: fresh }))?.target).toBe('letter:y');
  });

  it('in the first session of the day a hint changes nothing', () => {
    const here = [past('letter:o', 'E2_FIND_LETTER', 0), ...targets('letter:e', 'letter:e')];
    const known = progressOf(
      masteredItem('letter:o', today(1, false)),
      item('letter:a', { box: 2 }),
    );
    expect(planEasy(planner({ progress: known, tasks: here }), 'easy')?.target).toBe('letter:o');
  });
});

describe('planEasy', () => {
  const progress = progressOf(
    item('letter:a', { box: 2 }),
    masteredItem('letter:o'),
    item('letter:u', { box: 1 }),
  );

  it('skips items with errors in this session, then takes mastered, then the highest box', () => {
    expect(planEasy(planner({ progress }), 'easy')?.target).toBe('letter:o');
    const task = planEasy(planner({ progress, errors: { 'letter:o': 1 } }), 'easy');
    expect(task).toMatchObject({ target: 'letter:a', source: 'easy' });
    expect(task !== null && 'options' in task ? task.options : []).toHaveLength(2);
  });

  it('ends a later session of the day with something else', () => {
    const day = { date: TODAY, startBox: 3 as const, graded: 1, rose: false, dropped: false };
    const both = progressOf(
      masteredItem('letter:a', { box: 5, day }),
      masteredItem('letter:o'),
      item('letter:u', { box: 2 }),
    );
    expect(planEnding(planner({ progress: both }))?.target).toBe('letter:o');
    // but with a mastered one, however often it was asked, before one in learning
    const one = progressOf(masteredItem('letter:a', { day }), item('letter:u', { box: 2 }));
    expect(planEnding(planner({ progress: one }))?.target).toBe('letter:a');
  });

  it('plans the ending task the same way', () => {
    expect(planEasy(planner({ progress }), 'ending')).toMatchObject({
      target: 'letter:o',
      source: 'ending',
      exercise: 'E2_FIND_LETTER',
    });
  });

  it('lets the ending task go one appearance over the cap when nothing else qualifies', () => {
    const order: ItemId[] = ['letter:o', 'letter:a', 'letter:u'];
    const tasks = targets(...order, ...order, ...order);
    expect(planEasy(planner({ progress, tasks }), 'ending')).toBeNull();
    expect(planEnding(planner({ progress, tasks }))).toMatchObject({
      target: 'letter:o',
      source: 'ending',
    });
  });

  it('lets the ending task follow its item after 1 other task when nothing else qualifies', () => {
    const tasks = targets('letter:u', 'letter:o', 'letter:a');
    const errors = { 'letter:u': 1 };
    expect(planEasy(planner({ progress, tasks, errors }), 'ending')).toBeNull();
    expect(planEnding(planner({ progress, tasks, errors }))).toMatchObject({
      target: 'letter:o',
      source: 'ending',
    });
  });
});

describe('task flags (G5)', () => {
  it('marks a task scheduled when its item was due at the start or is new', () => {
    const review = [{ item: 'letter:a' as const, source: 'review' as const }];
    const plain = tryCandidates(planner({}), review);
    expect(plain).toMatchObject({ id: 's1#0', index: 0, scheduled: false, isNew: false });
    const due = tryCandidates(planner({ scheduledAtStart: ['letter:a'] }), review);
    expect(due?.scheduled).toBe(true);
    const fresh = progressOf(...LEARNED, item('letter:a', { introducedAt: TODAY }));
    const practice = (tasks: SessionTaskEntry[]) =>
      tryCandidates(planner({ progress: fresh, tasks }), [{ item: 'letter:a', source: 'new' }]);
    const intro = past('letter:a', 'E1_INTRO_LETTER', 0, 'letter:a');
    expect(practice([intro])).toMatchObject({ scheduled: true, isNew: true, introduces: null });
    // met in an earlier session of the day: its first answer there has already decided the box
    expect(practice([])).toMatchObject({ scheduled: false, isNew: false });
  });
});
