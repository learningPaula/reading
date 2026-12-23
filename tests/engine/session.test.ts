// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { answerTask, nextTask, sessionRecordOf, startSession } from '../../src/engine/session';
import type {
  CheckpointResult,
  EngineContext,
  ItemId,
  ItemProgress,
  ProgressMap,
  SessionState,
  Task,
} from '../../src/engine/types';
import { allCorrect, attemptsFor, grading, playSession, startInput } from './drive';
import {
  EARLIER,
  L_FAMILY,
  M_FAMILY,
  PARAMS,
  TODAY,
  TOMORROW,
  VOWEL_IDS,
  YESTERDAY,
  ctxOf,
  deepFreeze,
  e2Task,
  entry,
  item,
  masteredItem,
  noAudio,
  passingItem,
  progressOf,
  recentOf,
  recordedOnlyPhonemes,
  sessionRecord,
  sessionState,
} from './fixtures';

const ctx = ctxOf();
const start = (progress: ProgressMap, overrides: Parameters<typeof startInput>[0] = {}) =>
  deepFreeze(startSession(ctx, startInput({ progress, ...overrides })));

const options = (task: Task): ItemId[] =>
  'options' in task ? task.options.map((o) => o.item) : [];

/** The target and every item offered as a choice (options, E4 question options). */
const offered = (task: Task): ItemId[] => [
  task.target,
  ...options(task),
  ...(task.exercise === 'E4_BLEND' && task.question !== null
    ? task.question.options.map((o) => o.item)
    : []),
];

/** Vowels, M, L and their families learned long ago (box 2, due tomorrow). */
const LEARNED: readonly ItemProgress[] = [
  ...VOWEL_IDS,
  'letter:m' as const,
  'letter:l' as const,
  ...M_FAMILY,
  ...L_FAMILY,
].map((id) => passingItem(id));

describe('nextTask: start and resume', () => {
  it('returns the pending task again without advancing the RNG', () => {
    const first = nextTask(ctx, start(progressOf(...LEARNED)), { activeMs: 0 });
    const again = nextTask(ctx, first.state, { activeMs: 5000 });
    expect(again).toEqual(first);
  });

  it('continues identically after a JSON round trip between tasks', () => {
    let state: SessionState = start(progressOf(...LEARNED));
    for (let k = 0; k < 3; k++) {
      const next = nextTask(ctx, state, { activeMs: 0 });
      if (next.kind !== 'task') throw new Error('ended early');
      state = answerTask(ctx, next.state, {
        taskId: next.task.id,
        answer: next.task.graded ? 'correct' : 'ungraded',
        attempts: next.task.graded ? attemptsFor(next.task, next.state, 'correct') : [],
        at: 0,
      }).state;
    }
    const restored = JSON.parse(JSON.stringify(state)) as SessionState;
    expect(nextTask(ctx, restored, { activeMs: 0 })).toEqual(nextTask(ctx, state, { activeMs: 0 }));
  });

  it('stores the advanced RNG state with the planned task', () => {
    const state = start(progressOf(...LEARNED));
    const first = nextTask(ctx, state, { activeMs: 0 });
    expect(first.kind === 'task' && 'correctIndex' in first.task).toBe(true);
    expect(first.state.rngState).not.toBe(state.rngState);
  });

  it('returns the end again once the session has ended', () => {
    const ended = deepFreeze({ ...start({}), end: { reason: 'noMaterial' as const } });
    expect(nextTask(ctx, ended, { activeMs: 0 })).toEqual({
      state: ended,
      kind: 'end',
      reason: 'noMaterial',
    });
  });
});

describe('nextTask: the first day (§12)', () => {
  it('introduces A, plays two E0 tasks and ends with noMaterial', () => {
    const played = playSession(ctx, start({}));
    expect(played.tasks.map((t) => `${t.exercise}:${t.target}`)).toEqual([
      'E1_INTRO_LETTER:letter:a',
      'E0_FIRST_SOUND_PIC:phon:k',
      'E0_FIRST_SOUND_PIC:phon:l',
    ]);
    expect(played.end).toBe('noMaterial');
    expect(played.state.checkpoint?.decision).toEqual({
      kind: 'newStep',
      step: 'step:a',
      items: ['letter:a'],
    });
    // every first appearance introduces its item, so the item gets a record
    expect(played.tasks.map((t) => t.introduces)).toEqual(played.tasks.map((t) => t.target));
    expect(Object.keys(played.state.progress).sort()).toEqual(['letter:a', 'phon:k', 'phon:l']);
  });

  it('plays one E0 task in a short session', () => {
    const played = playSession(ctx, start({}, { length: 'short' }));
    expect(played.tasks.map((t) => t.exercise)).toEqual(['E1_INTRO_LETTER', 'E0_FIRST_SOUND_PIC']);
  });

  it('ends at task 0 with needsParent when nothing can be played (G9)', () => {
    const silent: EngineContext = ctxOf(noAudio);
    const played = playSession(silent, deepFreeze(startSession(silent, startInput())));
    expect(played.tasks).toEqual([]);
    expect(played.end).toBe('needsParent');
  });
});

describe('nextTask: session shape (SPEC §5.1)', () => {
  it('warms up with 3 tasks of 2 options, mastered items first', () => {
    const progress = progressOf(
      ...LEARNED,
      masteredItem('letter:e', { dueDate: TODAY }),
      masteredItem('letter:y', { dueDate: TODAY }),
    );
    const played = playSession(ctx, start(progress));
    const warmup = played.tasks.slice(0, 3);
    expect(warmup.map((t) => t.source)).toEqual(['warmup', 'warmup', 'warmup']);
    expect(warmup.map((t) => options(t).length)).toEqual([2, 2, 2]);
    expect(
      warmup
        .slice(0, 2)
        .map((t) => t.target)
        .sort(),
    ).toEqual(['letter:e', 'letter:y']);
  });

  it('decides about new material after 3 warm-up and 2 review tasks, even with more items due', () => {
    const due = LEARNED.map((p) => ({ ...p, dueDate: TODAY }));
    const played = playSession(ctx, start(progressOf(...due)));
    expect(played.state.checkpoint?.atTaskIndex).toBe(5);
    expect(played.tasks.slice(3, 5).map((t) => t.source)).toEqual(['review', 'review']);
  });

  describe('the first consonant day (step M after the vowels)', () => {
    const vowels = progressOf(...VOWEL_IDS.map((id) => passingItem(id)));
    const played = playSession(ctx, start(vowels));
    const block = played.tasks.filter((t) => t.source === 'new');

    it('starts step M with the letter and 3 syllables', () => {
      expect(played.state.checkpoint?.decision).toEqual({
        kind: 'newStep',
        step: 'step:m',
        items: ['letter:m', 'syl:ma', 'syl:mo', 'syl:mu'],
      });
      expect(sessionRecordOf(played.state, null).newStep).toBe('step:m');
    });

    it('introduces each item before practising it', () => {
      for (const task of block) {
        const intro = block.find((t) => t.introduces === task.target);
        expect(intro, task.id).toBeDefined();
        expect(intro?.index ?? Infinity).toBeLessThanOrEqual(task.index);
      }
    });

    it('runs at most 2 block tasks in a row and at most 10 in all', () => {
      const sources = played.tasks.map((t) => (t.source === 'new' ? 'N' : '-')).join('');
      expect(sources).not.toContain('NNN');
      expect(block.length).toBeLessThanOrEqual(10);
    });

    it('shows the syllable intros as demos only and does not practise the new syllables', () => {
      const intros = block.filter((t) => t.exercise === 'E4_BLEND');
      expect(intros.map((t) => t.target)).toEqual(['syl:ma', 'syl:mo', 'syl:mu']);
      for (const t of intros) {
        expect(t.exercise === 'E4_BLEND' ? t.question : 'question').toBeNull();
        expect(t.graded).toBe(false);
      }
      expect(block.filter((t) => t.target.startsWith('syl:') && t.introduces === null)).toEqual([]);
    });
  });

  describe('late start', () => {
    // U needs 2 more first attempts to pass the gate: the checkpoint refuses, a later re-check starts Y
    const progress = progressOf(
      ...['letter:a', 'letter:o', 'letter:i', 'letter:e'].map((id) => passingItem(id as ItemId)),
      passingItem('letter:u', { box: 1, recent: recentOf('111') }),
    );

    it('starts the step later in the session and moves the checkpoint there', () => {
      const played = playSession(ctx, start(progress));
      const checkpoint = played.state.checkpoint;
      expect(checkpoint?.decision).toEqual({
        kind: 'newStep',
        step: 'step:y',
        items: ['letter:y'],
      });
      const intro = played.tasks.find((t) => t.exercise === 'E1_INTRO_LETTER');
      expect(checkpoint?.atTaskIndex).toBeGreaterThan(5);
      expect(intro?.index).toBe(checkpoint?.atTaskIndex);
      expect(played.tasks.some((t) => t.source === 'consolidate' && t.target === 'letter:u')).toBe(
        true,
      );
    });

    it('does not start without the late start rule', () => {
      const strict = ctxOf(undefined, {
        ...PARAMS,
        unlock: { ...PARAMS.unlock, lateStart: false },
      });
      const played = playSession(
        strict,
        deepFreeze(startSession(strict, startInput({ progress }))),
      );
      expect(played.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'gate' });
      expect(played.tasks.some((t) => t.exercise === 'E1_INTRO_LETTER')).toBe(false);
    });
  });
});

describe('nextTask: late re-checks and unlock.lateStartMinSlots', () => {
  const vowels = ['letter:a', 'letter:o', 'letter:u', 'letter:i', 'letter:e'] as const;
  // the checkpoint at task 5 was refused by the gate; U has passed it since
  const refused: CheckpointResult = {
    atTaskIndex: 5,
    answers: 5,
    correct: 5,
    weakDay: false,
    box0Items: 0,
    gate: { level: '1', passed: false, bootstrap: false, items: [] },
    decision: { kind: 'none', reason: 'gate' },
  };
  const after = (tasks: number): SessionState =>
    deepFreeze(
      sessionState({
        progress: progressOf(...vowels.map((id) => passingItem(id))),
        tasks: Array.from({ length: tasks }, (_, k) =>
          entry(e2Task({ id: `s1#${k}`, index: k, target: vowels[k % vowels.length] }), 'correct'),
        ),
        checkpoint: refused,
        lateStartPending: true,
      }),
    );

  it('re-checks while exactly lateStartMinSlots slots are left, and not later', () => {
    const slots = PARAMS.session.length.normal - PARAMS.unlock.lateStartMinSlots.normal;
    const last = nextTask(ctx, after(slots), { activeMs: 0 });
    expect(last.kind === 'task' ? last.task.introduces : null).toBe('letter:y');
    expect(last.state.checkpoint?.decision).toMatchObject({ kind: 'newStep', step: 'step:y' });
    const late = nextTask(ctx, after(slots + 1), { activeMs: 0 });
    expect(late.state.lateStartPending).toBe(false);
    expect(late.state.checkpoint).toEqual(refused);
    expect(late.kind === 'task' ? late.task.source : null).not.toBe('new');
  });
});

describe('nextTask: errors in the session (G15)', () => {
  it('removes an item after a wrong answer and makes the next task easy', () => {
    const played = playSession(
      ctx,
      start(progressOf(...LEARNED)),
      grading((task) => (task.index === 0 ? 'wrong' : 'correct')),
    );
    const [first, second, ...rest] = played.tasks;
    if (first === undefined || second === undefined) throw new Error('too short');
    expect(second.source).toBe('easy');
    expect(options(second)).toHaveLength(2);
    for (const task of [second, ...rest]) expect(offered(task)).not.toContain(first.target);
  });

  it('keeps the easy task due until one can be built', () => {
    // A and O were the last two targets: neither can be the easy task yet
    const state = deepFreeze(
      sessionState({
        progress: progressOf(masteredItem('letter:a'), masteredItem('letter:o')),
        tasks: [
          entry(e2Task(), 'correct'),
          entry(e2Task({ id: 's1#1', index: 1, target: 'letter:o' }), 'correct'),
        ],
        forceEasy: true,
      }),
    );
    const first = nextTask(ctx, state, { activeMs: 0 });
    if (first.kind !== 'task') throw new Error('no task');
    expect(first.task.source).not.toBe('easy');
    expect(first.state.forceEasy).toBe(true);
    const answered = answerTask(ctx, first.state, {
      taskId: first.task.id,
      answer: first.task.graded ? 'correct' : 'ungraded',
      attempts: first.task.graded ? attemptsFor(first.task, first.state, 'correct') : [],
      at: 0,
    });
    const second = nextTask(ctx, answered.state, { activeMs: 0 });
    expect(second.kind === 'task' ? second.task.source : second.reason).toBe('easy');
    expect(second.state.forceEasy).toBe(false);
  });

  it('asks a box-0 item again after at least 2 other tasks', () => {
    const progress = progressOf(...LEARNED, item('letter:y', { introducedAt: EARLIER }));
    const played = playSession(
      ctx,
      start(progress),
      grading((task) =>
        task.target === 'letter:y' && task.source !== 'requeue' ? 'secondTry' : 'correct',
      ),
    );
    const first = played.tasks.find((t) => t.target === 'letter:y');
    const again = played.tasks.find((t) => t.source === 'requeue');
    expect(again?.target).toBe('letter:y');
    expect((again?.index ?? 0) - (first?.index ?? 0) - 1).toBeGreaterThanOrEqual(2);
  });
});

describe('nextTask: limits (G15)', () => {
  it('keeps appearances, spacing and the task count within the limits', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const played = playSession(ctx, start(progressOf(...LEARNED), { seed }));
      expect(played.tasks.length).toBeLessThanOrEqual(PARAMS.session.length.normal);
      const last = new Map<ItemId, number>();
      const count = new Map<ItemId, number>();
      // the ending task may follow its item after 1 other task and be one appearance over the
      // cap (decision 37)
      for (const task of played.tasks) {
        const before = last.get(task.target);
        const gap = task.source === 'ending' ? 1 : 2;
        if (before !== undefined) expect(task.index - before - 1).toBeGreaterThanOrEqual(gap);
        last.set(task.target, task.index);
        count.set(task.target, (count.get(task.target) ?? 0) + 1);
      }
      const ending = played.tasks.find((t) => t.source === 'ending')?.target;
      for (const [id, n] of count) expect(n).toBeLessThanOrEqual(id === ending ? 4 : 3);
    }
  });

  it('plays the E0 tasks at least session.minGap tasks apart when there is other material', () => {
    // the brake holds, so no block task comes between them by itself
    const shaky = L_FAMILY.map((id) => passingItem(id, { box: 0, dueDate: TOMORROW }));
    const played = playSession(ctx, start(progressOf(...LEARNED, ...shaky)));
    const e0 = played.tasks.filter((t) => t.exercise === 'E0_FIRST_SOUND_PIC').map((t) => t.index);
    expect(e0).toHaveLength(PARAMS.e0.tasksPerSession.normal);
    expect((e0[1] ?? 0) - (e0[0] ?? 0) - 1).toBeGreaterThanOrEqual(PARAMS.session.minGap);
  });

  it('ends with an easy task when the material runs out (SPEC §5.1)', () => {
    const vowels = ['letter:a', 'letter:o', 'letter:u', 'letter:i'] as const;
    const progress = progressOf(...vowels.map((id) => masteredItem(id, { dueDate: TODAY })));
    const played = playSession(
      ctx,
      start(progress, { kind: 'extra', sessions: [sessionRecord()] }),
    );
    expect(played.tasks.length).toBeLessThan(PARAMS.session.length.normal);
    const ending = played.tasks.at(-1);
    expect(ending?.source).toBe('ending');
    expect(ending === undefined ? [] : options(ending)).toHaveLength(2);
    expect(played.end).toBe('complete');
  });
});

describe('nextTask: first words (G7) and the checkpoint (G6)', () => {
  const firstWords = (played: { tasks: Task[] }) =>
    played.tasks.filter((t) => t.source === 'firstWord').map((t) => t.target);

  it('introduces first words after a good start', () => {
    const played = playSession(ctx, start(progressOf(...LEARNED)));
    const words = played.tasks.filter((t) => t.source === 'firstWord');
    expect(words).not.toEqual([]);
    for (const task of words) {
      expect(task.introduces).toBe(task.target);
      expect(played.state.progress[task.target]?.introducedAt).toBe(TODAY);
    }
  });

  it('introduces no first word after a weak start (G6)', () => {
    const due = LEARNED.map((p) => ({ ...p, dueDate: TODAY }));
    const played = playSession(
      ctx,
      start(progressOf(...due)),
      grading((task) => (task.index < 5 ? 'secondTry' : 'correct')),
    );
    expect(played.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'weakDay' });
    expect(firstWords(played)).toEqual([]);
  });

  it('does not re-check new material after a weak-day refusal, even when the child recovers', () => {
    // 2 of the first 5 answers right (40%), then every answer right: from the 8th answer on the
    // session is above 60% again, but only a refusal by the gate alone is checked again
    const due = LEARNED.map((p) => ({ ...p, dueDate: TODAY }));
    const played = playSession(
      ctx,
      start(progressOf(...due)),
      grading((task) => (task.index >= 2 && task.index < 5 ? 'secondTry' : 'correct')),
    );
    expect(played.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'weakDay' });
    expect(played.tasks.filter((t) => t.source === 'new' || t.source === 'firstWord')).toEqual([]);
  });

  it("counts only today's sessions against the new step of the day", () => {
    const vowels = progressOf(...VOWEL_IDS.map((id) => passingItem(id)));
    const yesterday = sessionRecord({ date: YESTERDAY, newStep: 'step:y' });
    const played = playSession(ctx, start(vowels, { sessions: [yesterday] }));
    expect(played.state.checkpoint?.decision).toMatchObject({ kind: 'newStep', step: 'step:m' });
    const today = sessionRecord({ date: TODAY, newStep: 'step:y' });
    const again = playSession(ctx, start(vowels, { sessions: [today] }));
    expect(again.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'alreadyToday' });
  });

  it('introduces no first word while the brake holds (G6)', () => {
    const shaky = L_FAMILY.map((id) => passingItem(id, { box: 0, dueDate: TOMORROW }));
    const progress = progressOf(...LEARNED, ...shaky);
    const played = playSession(ctx, start(progress));
    expect(played.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'brake' });
    expect(firstWords(played)).toEqual([]);
  });

  it('introduces no first word after a late re-check finds a weak day (G6, decision 27)', () => {
    // LE has only 3 first attempts: the checkpoint refuses by the gate alone, so the gate is
    // checked again later; after 5 right answers the child answers only on the second try
    const vowels: readonly ItemId[] = VOWEL_IDS;
    const progress = progressOf(
      ...LEARNED.map((p) => (vowels.includes(p.id) ? { ...p, dueDate: TODAY } : p)),
      passingItem('syl:le', { recent: recentOf('111'), gradedCount: 3 }),
    );
    const played = playSession(
      ctx,
      start(progress, { seed: 3 }),
      grading((task) => (task.index < 5 ? 'correct' : 'secondTry')),
    );
    const first = played.checkpoints.find((c) => c !== null);
    expect(first?.decision).toEqual({ kind: 'none', reason: 'gate' });
    const last = played.state.checkpoint;
    expect(last?.decision).toEqual({ kind: 'none', reason: 'weakDay' });
    expect(last?.atTaskIndex).toBeGreaterThan(first?.atTaskIndex ?? Infinity);
    // before the re-check nothing was wrong yet, so one word may have come
    const words = played.tasks.filter((t) => t.source === 'firstWord').map((t) => t.index);
    expect(words.filter((at) => at >= (last?.atTaskIndex ?? 0))).toEqual([]);
  });

  it('keeps the first checkpoint while late re-checks refuse by the gate alone', () => {
    // U needs 4 more first attempts and can appear only 3 times: every re-check refuses
    const progress = progressOf(
      ...['letter:a', 'letter:o', 'letter:i', 'letter:e'].map((id) => passingItem(id as ItemId)),
      passingItem('letter:u', { box: 1, recent: recentOf('1') }),
    );
    const played = playSession(ctx, start(progress));
    const first = played.checkpoints.find((c) => c !== null);
    expect(first?.decision).toEqual({ kind: 'none', reason: 'gate' });
    expect(played.tasks.filter((t) => t.source === 'consolidate').length).toBeGreaterThan(0);
    expect(played.state.checkpoint).toEqual(first);
  });
});

describe('nextTask: time (G25)', () => {
  const limit = PARAMS.session.timeLimitMs.normal;

  it('ends with timeLimit when the active time reaches the limit', () => {
    const next = nextTask(ctx, start(progressOf(...LEARNED)), { activeMs: limit });
    expect(next).toMatchObject({ kind: 'end', reason: 'timeLimit' });
  });

  it('plans the ending task 45 s before the limit, then completes', () => {
    const next = nextTask(ctx, start(progressOf(...LEARNED)), { activeMs: limit - 45_000 });
    if (next.kind !== 'task') throw new Error('no task');
    expect(next.task.source).toBe('ending');
    expect(options(next.task)).toHaveLength(2);
    const answered = answerTask(ctx, next.state, {
      taskId: next.task.id,
      answer: 'correct',
      attempts: attemptsFor(next.task, next.state, 'correct'),
      at: 0,
    });
    expect(nextTask(ctx, answered.state, { activeMs: limit - 40_000 })).toMatchObject({
      kind: 'end',
      reason: 'complete',
    });
  });

  it('keeps the active time in the state, so a resumed session counts on from it', () => {
    // 9 min 10 s of a 10-minute session played, then the app is reloaded
    const next = nextTask(ctx, start(progressOf(...LEARNED)), { activeMs: limit - 50_000 });
    if (next.kind !== 'task') throw new Error('no task');
    expect(next.task.source).not.toBe('ending');
    const answered = answerTask(ctx, next.state, {
      taskId: next.task.id,
      answer: 'correct',
      attempts: attemptsFor(next.task, next.state, 'correct'),
      at: 0,
    });
    const restored = JSON.parse(JSON.stringify(answered.state)) as SessionState;
    expect(restored.activeMs).toBe(limit - 50_000);
    // the UI counts on from the stored time: 10 s later the ending task comes
    expect(nextTask(ctx, restored, { activeMs: restored.activeMs + 10_000 })).toMatchObject({
      kind: 'task',
      task: { source: 'ending' },
    });
    // a clock that starts again at 0 never takes the session back in time
    expect(nextTask(ctx, restored, { activeMs: 0 }).state.activeMs).toBe(limit - 50_000);
  });

  it('makes the last slot the ending task', () => {
    const played = playSession(ctx, start(progressOf(...LEARNED)), allCorrect, 1000);
    expect(played.tasks).toHaveLength(PARAMS.session.length.normal);
    expect(played.tasks.at(-1)?.source).toBe('ending');
    expect(played.end).toBe('complete');
  });
});

describe('nextTask: extra session (G16, scenario d)', () => {
  it('reviews only: no new material, no first words, no box moves for items answered today', () => {
    const progress = progressOf(
      ...['letter:a', 'letter:o', 'letter:u', 'letter:i'].map((id) =>
        item(id as ItemId, { introducedAt: EARLIER }),
      ),
    );
    const regular = playSession(ctx, start(progress));
    const record = sessionRecordOf(regular.state, 1);
    const extra = playSession(
      ctx,
      start(regular.state.progress, { id: 's2', kind: 'extra', sessions: [record] }),
    );
    expect(extra.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'extraSession' });
    expect(extra.tasks.filter((t) => t.source === 'new' || t.source === 'firstWord')).toEqual([]);
    const boxes = (s: SessionState) =>
      Object.values(s.progress).map((p) => `${p?.id ?? ''}:${p?.box ?? ''}`);
    expect(boxes(extra.state)).toEqual(boxes(regular.state));
    expect(extra.tasks.length).toBeGreaterThan(0);
  });
});

describe('nextTask: known letters (Z4, scenario c)', () => {
  it('starts step M with its syllables only when the parent marked the vowels and M as known', () => {
    const known = [...VOWEL_IDS, 'letter:m' as const].map((id) =>
      item(id, { box: 3, introducedBy: 'parent', introducedAt: TODAY }),
    );
    const played = playSession(ctx, start(progressOf(...known)));
    expect(played.state.checkpoint?.decision).toEqual({
      kind: 'newStep',
      step: 'step:m',
      items: ['syl:ma', 'syl:mo', 'syl:mu'],
    });
    expect(played.tasks.some((t) => t.exercise === 'E1_INTRO_LETTER')).toBe(false);
    expect(played.tasks.filter((t) => t.introduces !== null).map((t) => t.exercise)).toContain(
      'E4_BLEND',
    );
  });
});

describe('nextTask: missing recordings (G9, M4, scenario b)', () => {
  it('refuses new syllables without their recordings and still plays a full review session', () => {
    const audioCtx = ctxOf(recordedOnlyPhonemes);
    const known = VOWEL_IDS.map((id) => item(id, { box: 3, introducedBy: 'parent' }));
    const played = playSession(
      audioCtx,
      deepFreeze(startSession(audioCtx, startInput({ progress: progressOf(...known) }))),
    );
    expect(played.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'missingAudio' });
    expect(played.end).toBe('complete');
    expect(played.tasks.length).toBeGreaterThanOrEqual(PARAMS.session.length.normal - 2);
  });
});
