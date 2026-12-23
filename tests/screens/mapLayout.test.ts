import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { LAND_LEVELS, levelIndex } from '../../src/content/index';
import { MAP_HEIGHT, MAP_WIDTH, mapLayout } from '../../src/screens/session/mapLayout';

/** Islands of each land of the program. */
const LANDS = LAND_LEVELS.map((first, land) => {
  const next = LAND_LEVELS[land + 1];
  return curriculum.steps.filter(
    ({ level }) =>
      levelIndex(level) >= levelIndex(first) &&
      (next === undefined || levelIndex(level) < levelIndex(next)),
  ).length;
}).filter((count) => count > 0);

describe('mapLayout', () => {
  it.each([1, 9, 10, 34, 45, ...LANDS])('%i islands fit, apart', (count) => {
    const { points, radius } = mapLayout(count);
    expect(points).toHaveLength(count);
    const reach = radius * 1.18;
    for (const [i, p] of points.entries()) {
      expect(p.x - reach).toBeGreaterThanOrEqual(0);
      expect(p.x + reach).toBeLessThanOrEqual(MAP_WIDTH);
      expect(p.y - reach).toBeGreaterThanOrEqual(0);
      expect(p.y + reach).toBeLessThanOrEqual(MAP_HEIGHT);
      for (const q of points.slice(i + 1)) {
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(2 * radius * 1.05);
      }
    }
  });

  it('every row runs from left to right and the first one ends before the lock', () => {
    const { points } = mapLayout(25);
    const rows = [points.slice(0, 8), points.slice(8, 17), points.slice(17)];
    for (const row of rows) {
      expect(row.map((p) => p.x)).toEqual([...row.map((p) => p.x)].sort((a, b) => a - b));
    }
    expect(Math.max(...(rows[0] ?? []).map((p) => p.x))).toBeLessThanOrEqual(800);
  });

  it('the way comes from the land before and goes on to the next one', () => {
    const xs = (path: string) =>
      [...path.matchAll(/(-?[\d.]+) -?[\d.]+/g)].map(([, x]) => Number(x));
    const alone = xs(mapLayout(12).path);
    expect(alone[0]).toBe(mapLayout(12).points[0]?.x);
    expect(alone.at(-1)).toBe(mapLayout(12).points.at(-1)?.x);
    const between = xs(mapLayout(12, { from: true, on: true }).path);
    expect(between[0]).toBeLessThan(0);
    expect(between.at(-1)).toBeGreaterThan(MAP_WIDTH);
    expect(mapLayout(12, { from: true, on: true }).points).toEqual(mapLayout(12).points);
  });
});
