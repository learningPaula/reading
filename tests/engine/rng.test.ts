// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createRng, pickOne, shuffle } from '../../src/engine/rng';

describe('createRng (mulberry32)', () => {
  it('produces the known mulberry32 sequence for seed 1', () => {
    const rng = createRng(1);
    expect(rng.next()).toBeCloseTo(0.6270739406, 9);
    expect(rng.next()).toBeCloseTo(0.0027357212, 9);
    expect(rng.next()).toBeCloseTo(0.52744704, 8);
    expect(rng.state()).toBe(1199730144);
  });

  it('gives integers in [0, n)', () => {
    const rng = createRng(1);
    expect([rng.int(10), rng.int(10), rng.int(10), rng.int(10), rng.int(10)]).toEqual([
      6, 0, 5, 9, 9,
    ]);
    const many = createRng(99);
    for (let i = 0; i < 1000; i++) {
      const value = many.int(3);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(3);
      const float = many.next();
      expect(float).toBeGreaterThanOrEqual(0);
      expect(float).toBeLessThan(1);
    }
  });

  it('continues the same sequence from a saved state', () => {
    const a = createRng(42);
    a.next();
    a.next();
    const b = createRng(a.state());
    expect([b.next(), b.next()]).toEqual([a.next(), a.next()]);
  });

  it('rejects an empty or fractional range', () => {
    expect(() => createRng(1).int(0)).toThrow(RangeError);
    expect(() => createRng(1).int(2.5)).toThrow(RangeError);
  });
});

describe('shuffle and pickOne', () => {
  it('shuffles a copy deterministically', () => {
    const input = Object.freeze([1, 2, 3, 4, 5]);
    expect(shuffle(input, createRng(7))).toEqual([4, 2, 3, 5, 1]);
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect([...shuffle(input, createRng(8))].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('picks from a list and gives undefined for an empty one', () => {
    expect(pickOne([], createRng(1))).toBeUndefined();
    expect(pickOne(['a', 'b', 'c'], createRng(1))).toBe('b');
  });
});
