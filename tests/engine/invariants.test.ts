// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { indexContent } from '../../src/content/index';
import type {
  E2Task,
  E6Task,
  E7Task,
  ItemId,
  Task,
  TaskOption,
  WordId,
} from '../../src/engine/types';
import { CONTENT, INDEX, PARAMS, e2Task } from './fixtures';
import type { InvariantContext } from './invariants';
import { taskInvariantViolations } from './invariants';

function context(overrides: Partial<InvariantContext> = {}): InvariantContext {
  return {
    index: INDEX,
    params: PARAMS,
    knownGlyphs: new Set(['A', 'O', 'U']),
    previous: [],
    kind: 'regular',
    length: 'normal',
    ...overrides,
  };
}

const at = (index: number, overrides: Partial<E2Task> = {}): Task =>
  e2Task({ id: `s1#${index}`, index, ...overrides });

const option = (item: ItemId, text: string | null): TaskOption => ({
  item,
  text,
  image: null,
  audio: null,
});

/** An E7 task: the word shown, its picture first among the options. */
const e7 = (target: WordId, others: readonly WordId[]): E7Task => ({
  ...e2Task({ target, display: [] }),
  // the E7 fields replace the E2 options
  exercise: 'E7_READ_MATCH',
  text: '',
  options: [target, ...others].map((item) => option(item, null)),
  correctIndex: 0,
  hint: [],
  reward: [],
});

describe('taskInvariantViolations', () => {
  it('accepts a valid task', () => {
    expect(taskInvariantViolations(e2Task(), context())).toEqual([]);
  });

  it('reports a displayed letter the child does not know (13.4)', () => {
    const task = e2Task({ display: ['A', 'M'] });
    expect(taskInvariantViolations(task, context())).toEqual([
      '13.4 s1#0 E2_FIND_LETTER letter:a: "M" grapheme M is not known yet',
    ]);
  });

  it('reports the same target too soon and too often (G15)', () => {
    const previous = [at(0), at(3, { correctIndex: 1 }), at(6)];
    const violations = taskInvariantViolations(at(7, { correctIndex: 1 }), context({ previous }));
    expect(violations).toEqual([
      'appearances s1#7 E2_FIND_LETTER letter:a: 4 > 3',
      'spacing s1#7 E2_FIND_LETTER letter:a',
    ]);
    // the ending task may be one appearance over the cap, with 1 task between (decision 37)
    expect(taskInvariantViolations(at(8, { source: 'ending' }), context({ previous }))).toEqual([]);
    expect(taskInvariantViolations(at(7, { source: 'ending' }), context({ previous }))).toEqual([
      'spacing s1#7 E2_FIND_LETTER letter:a',
    ]);
  });

  it('reports two new options, a third correct answer at one position and a hard easy task', () => {
    const task = at(2, { source: 'warmup' });
    const violations = taskInvariantViolations(
      task,
      context({
        previous: [
          at(0, { target: 'letter:u', introduces: 'letter:a' }),
          at(1, { target: 'letter:o', introduces: 'letter:o' }),
        ],
      }),
    );
    expect(violations).toEqual([
      'two new options s1#2 E2_FIND_LETTER letter:a: letter:a,letter:o',
      'same correct position s1#2 E2_FIND_LETTER letter:a: 3 in a row',
      'easy task with a new option s1#2 E2_FIND_LETTER letter:a',
      'warmup task for a new item s1#2 E2_FIND_LETTER letter:a',
    ]);
  });

  it('reports a warm-up, easy, ending or fill task for an item introduced in the session', () => {
    const previous = [at(0, { introduces: 'letter:a', options: [] })];
    for (const source of ['warmup', 'easy', 'ending', 'fill'] as const) {
      const task = at(3, { source, options: [] });
      expect(taskInvariantViolations(task, context({ previous }))).toEqual([
        `${source} task for a new item s1#3 E2_FIND_LETTER letter:a`,
      ]);
    }
    const review = at(3, { options: [] });
    expect(taskInvariantViolations(review, context({ previous }))).toEqual([]);
  });

  it('reports duplicate options, no correct option and 3 options in an easy task', () => {
    const [a, o, u] = [option('letter:a', 'A'), option('letter:o', 'O'), option('letter:u', 'U')];
    expect(taskInvariantViolations(e2Task({ options: [a, a] }), context())).toEqual([
      'duplicate options s1#0 E2_FIND_LETTER letter:a',
    ]);
    expect(taskInvariantViolations(e2Task({ options: [o, u] }), context())).toEqual([
      'no correct option s1#0 E2_FIND_LETTER letter:a',
    ]);
    const warmup = e2Task({ source: 'warmup', options: [a, o, u] });
    expect(taskInvariantViolations(warmup, context())).toEqual([
      'easy task with options s1#0 E2_FIND_LETTER letter:a',
    ]);
  });

  it('reports E7 pictures and stems that repeat (G13)', () => {
    expect(taskInvariantViolations(e7('word:lama', ['word:emu', 'word:mata']), context())).toEqual(
      [],
    );
    // LAMA and LAMY share the stem; below, EMU is drawn with the LAMA picture
    expect(taskInvariantViolations(e7('word:lama', ['word:lamy', 'word:mata']), context())).toEqual(
      ['E7 stems s1#0 E7_READ_MATCH word:lama'],
    );
    const words = CONTENT.words.map((w) => (w.id === 'word:emu' ? { ...w, image: 'IMG_LAMA' } : w));
    const index = indexContent({ ...CONTENT, words });
    const task = e7('word:lama', ['word:emu', 'word:mata']);
    expect(taskInvariantViolations(task, context({ index }))).toEqual([
      'E7 images s1#0 E7_READ_MATCH word:lama',
    ]);
  });

  it('reports an E6 solution that does not rebuild the word', () => {
    const task: E6Task = {
      id: 's1#0',
      index: 0,
      exercise: 'E6_BUILD_WORD',
      target: 'word:lama',
      graded: true,
      isNew: false,
      introduces: null,
      step: null,
      scheduled: true,
      source: 'review',
      prompt: [],
      requiredAudio: [],
      display: ['MA', 'LA', 'MO'],
      image: 'IMG_LAMA',
      tiles: [option('syl:ma', 'MA'), option('syl:la', 'LA'), option('syl:mo', 'MO')],
      solution: [1, 0],
    };
    const known = context({ knownGlyphs: new Set(['A', 'O', 'L', 'M']) });
    expect(taskInvariantViolations(task, known)).toEqual([]);
    expect(taskInvariantViolations({ ...task, solution: [0, 1] }, known)).toEqual([
      'E6 solution s1#0 E6_BUILD_WORD word:lama: MALA',
    ]);
  });

  it('reports a task after the ending task and new material in an extra session', () => {
    const task = at(3, { introduces: 'letter:a', source: 'new' });
    const previous = [at(0, { target: 'letter:u', source: 'ending', correctIndex: 1 })];
    expect(taskInvariantViolations(task, context({ previous, kind: 'extra' }))).toEqual([
      'task after the ending task s1#3 E2_FIND_LETTER letter:a',
      'new material in an extra session s1#3 E2_FIND_LETTER letter:a',
    ]);
  });
});
