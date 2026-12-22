import { expect, test, type Page } from '@playwright/test';
import { centre, Finger, longPress } from './finger';
import { SETTLE_MS } from './play';
import { openTask, storedAttempts } from './seed';

/**
 * Touches that Chromium gives no click for (src/platform/taps.ts): small children press long, wobble
 * and lean on the glass. In WebKit such touches cannot be made here; README, "Odbiór" has them.
 */
test.describe('touches without a click', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'touches need CDP');

  /** Clicks the browser itself sent, and those the app added. */
  async function countClicks(page: Page) {
    await page.evaluate(() => {
      const seen = { browser: 0, added: 0 };
      Object.assign(window, { seenClicks: seen });
      window.addEventListener('click', (e) => (seen[e.isTrusted ? 'browser' : 'added'] += 1), true);
    });
    return () =>
      page.evaluate(() => (window as unknown as { seenClicks: Record<string, number> }).seenClicks);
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

  test('▶ pressed long starts the app with its sound', async ({ page }) => {
    await page.goto('./');
    const play = page.getByTestId('play-button');
    await expect(play).toBeVisible();
    const clicks = await countClicks(page);
    await longPress(page, await centre(play), 900);
    // a fresh app has no recordings: the mascot sends the child to the parent
    await expect(page.getByTestId('start-notice')).toHaveAttribute('data-notice', 'needsParent');
    await expect(page.getByTestId('start-screen')).toHaveAttribute('data-audio-state', 'running');
    expect(await clicks()).toEqual({ browser: 0, added: 1 });
  });

  test('a tile pressed long is an answer', async ({ page }) => {
    const { task, right, clicks } = await openE2(page);
    await longPress(page, right, 900);
    await expect(task).toHaveCount(0);
    expect(await clicks()).toEqual({ browser: 0, added: 1 });
    expect(await storedAttempts(page)).toMatchObject([{ correct: true, hintUsed: false }]);
  });

  test('a finger that slides 20 px answers; one that slides away does not', async ({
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
    await slide(60);
    await page.waitForTimeout(300);
    await expect(task).toHaveCount(1);
    await slide(20);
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
