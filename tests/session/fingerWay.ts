import { strokesOf } from '../../src/content/strokes';
import { frameOf, strokeLine, type Point } from '../../src/session/tracing';

/**
 * E9: where a finger goes to write the letter, for each stroke the points on its way; 0 to 1 of the
 * width and of the height of the card (`trace-card`). Also used by e2e.
 */
export function fingerWay(glyph: string, pointsPerStroke = 24): Point[][] {
  const lines = (strokesOf(glyph) ?? []).map(strokeLine);
  const { x, y, w, h } = frameOf(lines);
  return lines.map(({ points }) => {
    const every = Math.max(1, Math.floor(points.length / pointsPerStroke));
    const way = points.filter((_, i) => i % every === 0 || i === points.length - 1);
    return way.map((p) => ({ x: (p.x - x) / w, y: (p.y - y) / h }));
  });
}
