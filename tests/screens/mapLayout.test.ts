import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { MAP_HEIGHT, MAP_WIDTH, mapLayout } from '../../src/screens/session/mapLayout';

describe('mapLayout', () => {
  it.each([1, 9, 10, curriculum.steps.length, 34, 45])('%i islands fit, apart', (count) => {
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
});
