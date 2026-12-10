// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { E2Task, ItemId, Task } from '../../src/engine/types';
import { INDEX, PARAMS, e2Task } from './fixtures';
import type { InvariantContext } from './invariants';
import { taskInvariantViolations } from './invariants';

function context(overrides: Partial<InvariantContext> = {}): InvariantContext {
  return {
    index: INDEX,
    params: PARAMS,
    knownGlyphs: new Set(['A', 'O', 'U']),
    previous: [],
    newToday: new Set<ItemId>(),
    kind: 'regular',
    ...overrides,
  };
}

const at = (index: number, overrides: Partial<E2Task> = {}): Task =>
  e2Task({ id: `s1#${index}`, index, ...overrides });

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
        previous: [at(0, { target: 'letter:u' }), at(1, { target: 'letter:o' })],
        newToday: new Set(['letter:a', 'letter:o']),
      }),
    );
    expect(violations).toEqual([
      'two new options s1#2 E2_FIND_LETTER letter:a: letter:a,letter:o',
      'same correct position s1#2 E2_FIND_LETTER letter:a: 3 in a row',
      'easy task with a new option s1#2 E2_FIND_LETTER letter:a',
      'warmup task for a new item s1#2 E2_FIND_LETTER letter:a',
    ]);
  });

  it('reports a warm-up, easy, ending or fill task for an item introduced today', () => {
    const newToday = new Set<ItemId>(['letter:a']);
    for (const source of ['warmup', 'easy', 'ending', 'fill'] as const) {
      const task = at(0, { source, options: [] });
      expect(taskInvariantViolations(task, context({ newToday }))).toEqual([
        `${source} task for a new item s1#0 E2_FIND_LETTER letter:a`,
      ]);
    }
    const review = at(0, { options: [] });
    expect(taskInvariantViolations(review, context({ newToday }))).toEqual([]);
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
