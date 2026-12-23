import { expect, test } from '@playwright/test';
import { strokesOf, WRITTEN_SHAPES } from '../src/content/strokes';
import { frameOf, strokeLine } from '../src/session/tracing';

/**
 * E9: the strokes (src/content/strokes.ts) belong to the letters of the real font: they run inside them,
 * nothing of a letter is left without a stroke, and the card has room for all of it.
 */
test('the strokes run along the letters of the font', async ({ page }) => {
  const letters = WRITTEN_SHAPES.map((glyph) => {
    const lines = (strokesOf(glyph) ?? []).map(strokeLine);
    return { glyph, points: lines.flatMap(({ points }) => points), frame: frameOf(lines) };
  });
  await page.goto('./');
  const problems = await page.evaluate(async (all) => {
    await document.fonts.load('700 100px Andika', 'AĄaą');
    // half a pixel for a unit; the letter stands at (150, 550)
    const [size, scale, left, line] = [800, 0.5, 150, 550];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx === null) return ['no canvas'];
    ctx.font = `700 ${String(1000 * scale)}px Andika`;
    const out: string[] = [];
    for (const { glyph, points, frame } of all) {
      ctx.clearRect(0, 0, size, size);
      ctx.fillText(glyph, left, line);
      const { data } = ctx.getImageData(0, 0, size, size);
      const inked = (x: number, y: number) => (data[(y * size + x) * 4 + 3] ?? 0) > 128;
      const at = points.map(({ x, y }) => ({ x: left + x * scale, y: line + y * scale }));
      const beside = at.filter(({ x, y }) => !inked(Math.round(x), Math.round(y))).length;
      if (beside > 0) out.push(`${glyph}: ${String(beside)} points beside the letter`);
      let farthest = 0;
      for (let y = 0; y < size; y += 4) {
        for (let x = 0; x < size; x += 4) {
          if (!inked(x, y)) continue;
          const near = Math.min(...at.map((p) => Math.hypot(p.x - x, p.y - y))) / scale;
          farthest = Math.max(farthest, near);
          const [ux, uy] = [(x - left) / scale, (y - line) / scale];
          const free = Math.min(
            ux - frame.x,
            frame.x + frame.w - ux,
            uy - frame.y,
            frame.y + frame.h - uy,
          );
          if (free < 24) out.push(`${glyph}: ${String(Math.round(free))} units to the edge`);
        }
      }
      // half of the bold line is 70; the slanted ends of K reach farther out
      if (farthest > 145) out.push(`${glyph}: ink ${String(Math.round(farthest))} units away`);
    }
    return [...new Set(out)];
  }, letters);
  expect(problems).toEqual([]);
});
