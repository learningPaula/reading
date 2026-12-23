import { expect, test, type Page } from '@playwright/test';
import { fingerWay } from '../tests/session/fingerWay';
import { Finger } from './finger';
import { openTask, storedAttempts } from './seed';

/** The strokes of the letter as points on the screen. */
async function wayOnScreen(page: Page, glyph: string) {
  const card = await page.getByTestId('trace-card').boundingBox();
  if (card === null) throw new Error('no card');
  return fingerWay(glyph, 12).map((stroke) =>
    stroke.map(({ x, y }) => ({ x: card.x + x * card.width, y: card.y + y * card.height })),
  );
}
const ball = (page: Page) => page.getByTestId('trace-ball');
const place = async (page: Page) => (await ball(page).getAttribute('transform')) ?? '';

test.describe('E9: writing with a finger', () => {
  for (const [glyph, target, small] of [
    ['Ą', 'letter:ą', false],
    ['W', 'letter:w', false],
    ['s', 'small:s', true],
    ['j', 'small:j', true],
  ] as const) {
    test(`${glyph}: one stroke after another, then the next task`, async ({
      page,
      browserName,
    }) => {
      const task = await openTask(page, { exercise: 'E9_TRACE_LETTER', target, small });
      expect(task).toMatchObject({ glyph });
      await page.waitForTimeout(450); // touches in the first 400 ms do not count
      const finger = await Finger.on(page, browserName);
      for (const stroke of await wayOnScreen(page, glyph)) {
        for (const [i, point] of stroke.entries()) {
          await (i === 0 ? finger.down(point) : finger.move(point));
        }
        await finger.up();
      }
      await expect(page.getByTestId('trace-letter')).toHaveAttribute('data-written', 'true');
      await expect(page.locator(`[data-target="${target}"]`)).toHaveCount(0, { timeout: 10_000 });
      expect(await storedAttempts(page)).toEqual([]);
    });
  }

  test('the child may stop half way; the ball waits, and the paw shows the rest', async ({
    page,
    browserName,
  }) => {
    await openTask(page, { exercise: 'E9_TRACE_LETTER', target: 'letter:m' });
    await page.waitForTimeout(450);
    const finger = await Finger.on(page, browserName);
    const [stem = []] = await wayOnScreen(page, 'M');
    const half = Math.ceil(stem.length / 2);
    for (const [i, point] of stem.slice(0, half).entries()) {
      await (i === 0 ? finger.down(point) : finger.move(point));
    }
    await expect(page.getByTestId('trace-paw')).toHaveCount(0);
    await finger.up();
    const at = await place(page);
    // beside the letter: nothing but a hop
    const card = await page.getByTestId('trace-card').boundingBox();
    if (card === null) throw new Error('no card');
    await finger.down({ x: card.x + card.width - 20, y: card.y + card.height - 20 });
    await finger.up();
    expect(await place(page)).toBe(at);
    await expect(page.getByTestId('trace-paw')).toBeVisible({ timeout: 15_000 });
    // the finger goes on where the ball was left
    await finger.down(stem[half - 1] ?? { x: 0, y: 0 });
    for (const point of stem.slice(half)) await finger.move(point);
    await finger.up();
    await expect(page.getByTestId('trace-paw')).toHaveCount(0);
    expect(await place(page)).not.toBe(at);
  });

  test('a touch beside the ball is answered also with less movement', async ({
    page,
    browserName,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openTask(page, { exercise: 'E9_TRACE_LETTER', target: 'letter:o' });
    await page.waitForTimeout(450);
    const card = await page.getByTestId('trace-card').boundingBox();
    if (card === null) throw new Error('no card');
    const finger = await Finger.on(page, browserName);
    await finger.down({ x: card.x + card.width / 2, y: card.y + card.height / 2 });
    await finger.up();
    const drawn = ball(page).locator('[data-hops]');
    await expect(drawn).toHaveAttribute('data-hops', '1');
    const animation = await drawn.evaluate((el) => getComputedStyle(el).animationName);
    expect(animation).toMatch(/blink/);
    // and the paw goes on
    await expect(page.getByTestId('trace-paw')).toBeVisible();
  });

  test('a palm on the card does not stop the finger', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'two fingers need CDP touch events');
    await openTask(page, { exercise: 'E9_TRACE_LETTER', target: 'letter:l' });
    await page.waitForTimeout(450);
    const finger = await Finger.on(page, browserName);
    const card = await page.getByTestId('trace-card').boundingBox();
    if (card === null) throw new Error('no card');
    const palm = { x: card.x + card.width - 40, y: card.y + 60 };
    await finger.down(palm, 7);
    const [line = [], ...more] = await wayOnScreen(page, 'L');
    expect(more).toEqual([]);
    for (const [i, point] of line.entries()) {
      await (i === 0 ? finger.down(point) : finger.move(point));
      await finger.move({ x: palm.x - i, y: palm.y }, 7);
    }
    await expect(page.getByTestId('trace-letter')).toHaveAttribute('data-written', 'true');
    await finger.up();
    await finger.up(7);
  });
});
