import { expect, test, type Page } from '@playwright/test';
import { TAP_MAX_PX } from '../src/platform/taps';
import { centre, COUNT_CLICKS, Finger, longPress } from './finger';
import { SETTLE_MS } from './play';
import { openTask, storedAttempts } from './seed';

/**
 * Touches that Chromium gives no click for (src/platform/taps.ts): small children press long, wobble
 * and lean on the glass (▶: unlock.spec.ts). In WebKit such touches cannot be made here; README,
 * "Odbiór" has them.
 */
test.describe('touches without a click', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'touches need CDP');

  /** Clicks the browser itself sent, and those the app added. */
  async function countClicks(page: Page) {
    await page.evaluate(COUNT_CLICKS);
    return () => page.evaluate('seenClicks');
  }

  const openE2 = async (page: Page) => {
    await openTask(page, { exercise: 'E2_FIND_LETTER', target: 'letter:m' });
    await page.waitForTimeout(SETTLE_MS);
    return {
      task: page.locator('[data-target="letter:m"]'),
      right: await centre(page.locator('[data-item="letter:m"]')),
      clicks: await countClicks(page),
    };
  };

  test('a tile pressed long is an answer', async ({ page }) => {
    const { task, right, clicks } = await openE2(page);
    await longPress(page, right, 900);
    await expect(task).toHaveCount(0);
    expect(await clicks()).toEqual({ browser: 0, added: 1 });
    expect(await storedAttempts(page)).toMatchObject([{ correct: true, hintUsed: false }]);
  });

  test('a finger that slides a little answers; one that slides away does not', async ({
    page,
    browserName,
  }) => {
    const { task, right, clicks } = await openE2(page);
    const finger = await Finger.on(page, browserName);
    const slide = async (px: number) => {
      await finger.down(right);
      for (let i = 1; i <= 5; i++) await finger.move({ x: right.x + (px * i) / 5, y: right.y });
      await finger.up();
    };
    for (const px of [60, TAP_MAX_PX + 2]) {
      await slide(px);
      await page.waitForTimeout(300);
      await expect(task).toHaveCount(1);
    }
    await slide(TAP_MAX_PX - 4); // more than the 15 px after which Chromium gives no click
    await expect(task).toHaveCount(0);
    expect(await clicks()).toEqual({ browser: 0, added: 1 });
  });

  test('a palm on the glass blocks no tap', async ({ page, browserName }) => {
    const { task, right, clicks } = await openE2(page);
    const finger = await Finger.on(page, browserName);
    await finger.down({ x: 400, y: 700 }, 7);
    await page.waitForTimeout(500);
    await finger.down(right);
    await page.waitForTimeout(80);
    await finger.up();
    await expect(task).toHaveCount(0);
    expect(await clicks()).toEqual({ browser: 0, added: 1 });
    await finger.up(7);
    await page.waitForTimeout(300);
    expect(await clicks()).toEqual({ browser: 0, added: 1 }); // the palm itself taps nothing
  });

  test('the heel of the hand that comes after the finger takes no tap away', async ({
    page,
    browserName,
  }) => {
    const { task, right, clicks } = await openE2(page);
    const finger = await Finger.on(page, browserName);
    await finger.down(right);
    await page.waitForTimeout(350);
    await finger.down({ x: 400, y: 700 }, 7);
    await page.waitForTimeout(250);
    await finger.up();
    await expect(task).toHaveCount(0);
    await finger.up(7);
    expect(await clicks()).toEqual({ browser: 0, added: 1 });
  });

  test('an ordinary tap is one click, from the browser', async ({ page, browserName }) => {
    const { task, right, clicks } = await openE2(page);
    const finger = await Finger.on(page, browserName);
    await finger.down(right);
    await page.waitForTimeout(80);
    await finger.up();
    await expect(task).toHaveCount(0);
    expect(await clicks()).toEqual({ browser: 1, added: 0 });
  });
});
