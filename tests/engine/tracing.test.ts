// @vitest-environment node
// E9: the child writes a letter with a finger. Never graded; a new letter right after its intro.
import { describe, expect, it } from 'vitest';
import { makeBlock } from '../../src/engine/block';
import { exercisesFor } from '../../src/engine/eligibility';
import { paramsProblems } from '../../src/engine/params';
import { createRng } from '../../src/engine/rng';
import { answerTask, nextTask, sessionRecordOf, startSession } from '../../src/engine/session';
import { buildTask } from '../../src/engine/taskBuilder';
import type {
  BuildRequest,
  EngineContext,
  ItemId,
  ItemProgress,
  PlanningView,
  SessionLength,
  SessionStartInput,
  StartDecision,
  StepId,
  Task,
} from '../../src/engine/types';
import { attemptsFor, grading, playSession, startInput } from './drive';
import {
  INDEX,
  LATER_INDEX,
  L_FAMILY,
  M_FAMILY,
  PARAMS,
  SMALL_INDEX,
  TODAY,
  VOWEL_IDS,
  YESTERDAY,
  attempt,
  audioWithout,
  ctxOf,
  item,
  masteredItem,
  passingItem,
  progressOf,
  viewOf,
} from './fixtures';

const E9 = 'E9_TRACE_LETTER' as const;
const ctx: EngineContext = { ...ctxOf(), tracing: true };

const traces = (tasks: readonly Task[]) => tasks.filter((task) => task.exercise === E9);
/** The letters written right after their intro. */
const afterIntro = (tasks: readonly Task[]) =>
  tasks.flatMap(({ exercise, target }, i) =>
    exercise === E9 && tasks[i - 1]?.introduces === target ? [target] : [],
  );
/** "N" for every new-material task, "-" for another one; writing left out. */
const newRuns = (tasks: readonly Task[]) =>
  tasks
    .filter(({ source }) => source !== 'trace')
    .map(({ source }) => (source === 'new' ? 'N' : '-'))
    .join('');
const play = (
  progress: readonly ItemProgress[],
  { context = ctx, ...input }: Partial<SessionStartInput> & { context?: EngineContext } = {},
) =>
  playSession(
    context,
    startSession(context, startInput({ progress: progressOf(...progress), ...input })),
  );

describe('the block of new material', () => {
  const block = (
    index: EngineContext['index'],
    step: StepId,
    items: readonly ItemId[],
    length: SessionLength = 'normal',
    tracing = true,
  ) => {
    const decision: StartDecision = { kind: 'newStep', step, items };
    return makeBlock(index, PARAMS, decision, length, tracing).queue.map(
      ({ item: id, intro, trace }) => `${intro ? '+' : trace ? '~' : ''}${id.split(':')[1] ?? ''}`,
    );
  };

  it('the child writes a new letter right after it met it, on top of the other tasks', () => {
    const items: ItemId[] = ['letter:m', 'syl:ma', 'syl:mo', 'syl:mu'];
    const without = block(INDEX, 'step:m', items, 'normal', false);
    expect(without).toHaveLength(PARAMS.pacing.blockMaxTasks.normal);
    expect(block(INDEX, 'step:m', items)).toEqual(['+m', '~m', ...without.slice(1)]);
  });

  it('all the small letters of a day, three or in a short session two', () => {
    const items: ItemId[] = ['small:m', 'small:a', 'small:t'];
    const written = (length: SessionLength) =>
      block(SMALL_INDEX, 'step:small-1', items, length).filter((id) => id.startsWith('~'));
    expect(written('normal')).toEqual(['~m', '~a', '~t']);
    expect(written('short')).toEqual(['~m', '~a']);
    // never more than a day brings (pacing.smallPerSession)
    expect(PARAMS.tracing.newLetters).toEqual(PARAMS.pacing.smallPerSession);
  });

  it('two letters that make one sound are not written: the child knows them both', () => {
    expect(block(LATER_INDEX, 'step:cz', ['letter:cz', 'syl:cza'])).not.toContain('~cz');
    expect(block(LATER_INDEX, 'step:l-stroke', ['letter:ł', 'syl:ła'])).toContain('~ł');
  });
});

describe('when', () => {
  /** Every step of the program done: nothing new comes any more. */
  const done = (record: (id: ItemId) => ItemProgress = (id) => masteredItem(id)) =>
    INDEX.content.steps
      .flatMap(({ letter, syllables }): ItemId[] => [...(letter ? [letter] : []), ...syllables])
      .map(record);

  it('the first day: A, its sound, and at once with the finger', () => {
    const { tasks } = play([]);
    expect(tasks.map((task) => `${task.exercise}:${task.target}`)).toEqual([
      'E1_INTRO_LETTER:letter:a',
      'E9_TRACE_LETTER:letter:a',
      'E0_FIRST_SOUND_PIC:phon:k',
      'E0_FIRST_SOUND_PIC:phon:l',
    ]);
    expect(tasks[1]).toMatchObject({ source: 'trace', step: 'step:a', introduces: null });
  });

  it('the day of a consonant: once, and two new tasks in a row stay two', () => {
    const vowels = VOWEL_IDS.map((id) => passingItem(id));
    const { tasks, state } = play(vowels);
    expect(traces(tasks).map(({ target }) => target)).toEqual(['letter:m']);
    expect(newRuns(tasks)).not.toContain('NNN');
    expect(afterIntro(tasks)).toEqual(['letter:m']);
    expect(sessionRecordOf(state, null)).toMatchObject({ newStep: 'step:m', tasks: 21 });
  });

  it('three small letters: each right after its intro, also when two new tasks just ran', () => {
    const { content } = SMALL_INDEX;
    const known = [...content.letters, ...content.syllables]
      .filter(({ level }) => level < '5b')
      .map(({ id }) => masteredItem(id));
    const context = { ...ctx, index: SMALL_INDEX };
    const { tasks } = play(known, { context });
    expect(afterIntro(tasks)).toEqual(['small:m', 'small:a', 'small:t']);
    expect(traces(tasks)).toHaveLength(3);
    expect(newRuns(tasks)).not.toContain('NNN');
  });

  it('comes on top of the tasks to read: a session has as many of them as without it', () => {
    const read = (length: SessionLength, tracing: boolean) =>
      play(done(), { length, context: { ...ctx, tracing } }).tasks.filter(
        ({ source }) => source !== 'trace',
      );
    for (const length of ['short', 'normal'] as const) {
      expect(read(length, true)).toHaveLength(PARAMS.session.length[length]);
      expect(read(length, false)).toHaveLength(PARAMS.session.length[length]);
    }
  });

  it('a session without a new letter: one that the child knows, in the second part', () => {
    for (const length of ['short', 'normal'] as const) {
      const { tasks } = play(done(), { length });
      const [trace, ...more] = traces(tasks);
      expect(more).toEqual([]);
      expect(trace?.index).toBe(PARAMS.tracing.reviewFromTask[length]);
      expect(trace).toMatchObject({ source: 'trace', step: null, graded: false });
    }
  });

  it('also in an extra session, and on a day with new syllables only', () => {
    expect(traces(play(done(), { kind: 'extra' }).tasks)).toHaveLength(1);
    const family = [
      ...VOWEL_IDS,
      'letter:m' as const,
      ...M_FAMILY,
      'letter:l' as const,
      ...L_FAMILY.slice(0, 3),
    ].map((id) => passingItem(id));
    const { tasks } = play(family);
    expect(tasks.some(({ introduces }) => introduces === 'syl:li')).toBe(true);
    expect(traces(tasks)).toHaveLength(1);
  });

  it('first a letter that was confused, then one still being learned', () => {
    const chosen = (progress: readonly ItemProgress[], input: Partial<SessionStartInput> = {}) =>
      new Set(
        Array.from({ length: 12 }, (_, seed) =>
          traces(play(progress, { ...input, seed: seed + 1 }).tasks).map(({ target }) => target),
        ).flat(),
      );
    const learning = new Set<ItemId>(['letter:g', 'letter:e']);
    const progress = done((id) => (learning.has(id) ? passingItem(id) : masteredItem(id)));
    expect(chosen(progress)).toEqual(learning);
    const mistake = attempt({
      date: YESTERDAY,
      sessionId: 'before',
      target: 'letter:c',
      chosen: 'letter:o',
      correct: false,
    });
    // the other one of the pair when the first has just been asked for
    for (const id of chosen(progress, { attempts: [mistake] })) {
      expect(['letter:c', 'letter:o']).toContain(id);
    }
    expect(chosen(done()).size).toBeGreaterThan(4);
  });

  it('not a letter that left the session after two errors', () => {
    const progress = done((id) =>
      id === 'letter:g' ? passingItem(id, { dueDate: TODAY, box: 1 }) : masteredItem(id),
    );
    const { tasks, state } = playSession(
      ctx,
      startSession(ctx, startInput({ progress: progressOf(...progress) })),
      grading((task) => (task.target === 'letter:g' ? 'wrong' : 'correct')),
    );
    expect(state.removed).toEqual(['letter:g']);
    expect(traces(tasks)[0]?.target).not.toBe('letter:g');
  });

  it('never when the parent switched it off', () => {
    const off = { ...ctx, tracing: false };
    expect(traces(play([], { context: off }).tasks)).toEqual([]);
    expect(traces(play(done(), { context: off }).tasks)).toEqual([]);
  });

  it('switched off in the middle of a session: the letter to write goes, also the later ones', () => {
    const known = [...SMALL_INDEX.content.letters, ...SMALL_INDEX.content.syllables]
      .filter(({ level }) => level < '5b')
      .map(({ id }) => masteredItem(id));
    const on = { ...ctx, index: SMALL_INDEX };
    let state = startSession(on, startInput({ progress: progressOf(...known) }));
    let stuckAt = -1;
    while (stuckAt === -1) {
      const next = nextTask(on, state, { activeMs: 0 });
      if (next.kind === 'end') throw new Error('nothing to write');
      state = next.state;
      const { exercise, graded, id, index } = next.task;
      if (exercise === E9) stuckAt = index;
      else {
        const answer = graded ? 'correct' : 'ungraded';
        const attempts = answer === 'correct' ? attemptsFor(next.task, state, answer) : [];
        state = answerTask(on, state, { taskId: id, answer, attempts, at: 0 }).state;
      }
    }
    // the parent switches writing off and comes back to the session
    const { tasks, state: ended } = playSession({ ...on, tracing: false }, state);
    expect(traces(tasks)).toEqual([]);
    expect(tasks[0]?.index).toBe(stuckAt);
    const all = ended.tasks.map(({ task }) => task);
    expect(traces(all)).toEqual([]);
    expect(all).toHaveLength(PARAMS.session.length.normal);
    expect(newRuns(all)).not.toContain('NNN');
  });

  it('takes nothing from the practice of its letter, but keeps the distance', () => {
    const count = (context: EngineContext) => {
      const { tasks } = play(
        VOWEL_IDS.map((id) => passingItem(id)),
        { context },
      );
      return tasks.filter(({ target, graded }) => target === 'letter:m' && graded).length;
    };
    expect(count(ctx)).toBe(count({ ...ctx, tracing: false }));
    for (let seed = 1; seed <= 20; seed++) {
      const { tasks } = play(done(), { seed });
      for (const trace of traces(tasks)) {
        const near = tasks.slice(Math.max(0, trace.index - 2), trace.index + 3);
        expect(near.filter(({ target }) => target === trace.target)).toEqual([trace]);
      }
    }
  });
});

describe('the task', () => {
  const build = (id: ItemId, view: PlanningView, overrides: Partial<BuildRequest> = {}) =>
    buildTask(
      {
        item: id,
        exercise: E9,
        source: 'trace',
        index: 3,
        sessionId: 's1',
        scheduled: true,
        isNew: false,
        introduces: null,
        step: null,
        optionCount: null,
        blockedCorrectIndex: null,
        exclude: new Set(),
        ...overrides,
      },
      view,
      createRng(1),
    );

  it('shows one letter and says how: "Popatrz, jak się pisze" and its sound, then the turn', () => {
    const view = viewOf(progressOf(item('letter:m')));
    expect(build('letter:m', view)).toMatchObject({
      exercise: E9,
      target: 'letter:m',
      graded: false,
      glyph: 'M',
      display: ['M'],
      prompt: ['phr:popatrz_jak_sie_pisze', 'ph:m'],
      requiredAudio: [
        { key: 'phr:popatrz_jak_sie_pisze', recordedOnly: false },
        { key: 'ph:m', recordedOnly: true },
        { key: 'phr:teraz_ty', recordedOnly: false },
      ],
    });
    expect(build('letter:m', { ...view, audio: audioWithout('ph:m') })).toBeNull();
    expect(build('letter:m', { ...view, audio: audioWithout('phr:teraz_ty') })).toBeNull();
  });

  it('a small letter is written small, and Ł in the shape that the child reads', () => {
    const knows = (...ids: ItemId[]) =>
      viewOf(progressOf(...ids.map((id) => item(id))), { index: SMALL_INDEX });
    expect(build('small:a', knows('letter:a', 'small:a'))).toMatchObject({ glyph: 'a' });
    expect(build('letter:a', knows('letter:a', 'small:a'))).toMatchObject({ glyph: 'A' });
    expect(build('letter:ł', knows('letter:ł'))).toMatchObject({ glyph: 'Ł' });
    const both = knows('letter:ł', 'letter:l', 'small:l');
    expect(build('letter:ł', both)).toMatchObject({
      glyph: 'ł',
      prompt: [expect.anything(), 'ph:ł'],
    });
    expect(build('letter:ł', { ...both, letterCase: 'upper' })).toMatchObject({ glyph: 'Ł' });
  });

  it('is for single letters only', () => {
    const view = viewOf(progressOf(item('letter:cz'), item('syl:ma'), item('word:mama')), {
      index: LATER_INDEX,
    });
    for (const id of ['letter:cz', 'syl:ma', 'word:mama'] as const) {
      expect(exercisesFor(id, view, 'trace')).toEqual([]);
      expect(build(id, view)).toBeNull();
    }
    expect(exercisesFor('letter:m', view, 'trace')).toEqual([E9]);
    expect(exercisesFor('letter:m', view, 'review')).not.toContain(E9);
  });

  it('changes no box and logs no attempt', () => {
    let state = startSession(ctx, startInput());
    for (let k = 0; k < 2; k++) {
      const next = nextTask(ctx, state, { activeMs: 0 });
      if (next.kind !== 'task') throw new Error('ended early');
      const answered = answerTask(ctx, next.state, {
        taskId: next.task.id,
        answer: 'ungraded',
        attempts: [],
        at: 0,
      });
      state = answered.state;
      if (next.task.exercise === E9) expect(answered).toMatchObject({ changed: [], logged: [] });
    }
    expect(state.tasks.map(({ task }) => task.exercise)).toContain(E9);
    expect(state.progress['letter:a']).toMatchObject({ box: 0, gradedCount: 0 });
  });
});

describe('the numbers', () => {
  it('a review trace must come before the ending task', () => {
    const tracing = { ...PARAMS.tracing, reviewFromTask: { short: 11, normal: 8 } };
    expect(paramsProblems({ ...PARAMS, tracing })).toEqual([
      'tracing.reviewFromTask.short leaves no place before the ending task',
    ]);
    expect(paramsProblems(PARAMS)).toEqual([]);
  });
});
