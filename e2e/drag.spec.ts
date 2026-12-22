import { expect, test, type Page } from '@playwright/test';
import { centre, Finger } from './finger';
import { openTask, storedAttempts } from './seed';

const tile = (page: Page, syllable: string) =>
  page.locator(`[data-testid^="tile-"][data-item="syl:${syllable}"]`);
const slot = (page: Page, i: number) => page.getByTestId(`slot-${String(i)}`);

test.describe('E6: dragging syllables', () => {
  test.beforeEach(async ({ page }) => {
    await openTask(page, { exercise: 'E6_BUILD_WORD', target: 'word:lody' });
    await page.waitForTimeout(450); // taps in the first 400 ms do not count
  });

  test('builds the word in any order and does not skip the praise', async ({
    page,
    browserName,
  }) => {
    const finger = await Finger.on(page, browserName);
    await finger.drag(tile(page, 'dy'), await centre(slot(page, 1)));
    await expect(slot(page, 1)).toHaveText('DY');
    await expect(slot(page, 0)).toHaveText('');
    await finger.drag(tile(page, 'lo'), await centre(slot(page, 0)));
    await expect(slot(page, 0)).toHaveText('LO');
    // the browser's click after the drop must not skip the feedback
    await page.waitForTimeout(500);
    await expect(slot(page, 0)).toHaveText('LO');
    await expect(page.locator('[data-target="word:lody"]')).toHaveCount(0, { timeout: 10_000 });
  });

  test('a drop beside the slots brings the tile home; a tap still works', async ({
    page,
    browserName,
  }) => {
    const finger = await Finger.on(page, browserName);
    const lo = tile(page, 'lo');
    const home = await centre(lo);
    const size = page.viewportSize() ?? { width: 1024, height: 768 };
    await finger.drag(lo, { x: size.width * 0.85, y: size.height * 0.25 });
    await expect(slot(page, 0)).toHaveText('');
    await expect.poll(async () => Math.round((await centre(lo)).x - home.x)).toBe(0);
    await finger.down(home);
    await finger.move({ x: home.x + 12, y: home.y + 9 });
    await finger.up();
    await expect(slot(page, 0)).toHaveText('LO');
    await expect(slot(page, 1)).toHaveText('');
  });

  for (const palmLifts of ['before', 'during', 'after'] as const) {
    test(`a palm on another tile, lifted ${palmLifts} the drag, is no answer`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'two fingers need CDP touch events');
      const finger = await Finger.on(page, browserName);
      const palm = await centre(tile(page, 'dy'));
      await finger.down(palm, 7);
      await page.waitForTimeout(400);
      const from = await centre(tile(page, 'lo'));
      const to = await centre(slot(page, 0));
      await finger.down(from);
      if (palmLifts === 'before') await finger.up(7);
      for (let i = 1; i <= 8; i++) {
        if (palmLifts !== 'before') await finger.move({ x: palm.x, y: palm.y + i * 2 }, 7);
        await finger.move({
          x: from.x + ((to.x - from.x) * i) / 8,
          y: from.y + ((to.y - from.y) * i) / 8,
        });
      }
      if (palmLifts === 'during') await finger.up(7);
      await expect(slot(page, 0)).toHaveText('');
      await finger.up();
      await expect(slot(page, 0)).toHaveText('LO');
      await page.waitForTimeout(300);
      if (palmLifts === 'after') await finger.up(7);
      await page.waitForTimeout(300);
      await expect(slot(page, 1)).toHaveText('');
      expect(await storedAttempts(page)).toEqual([]);
    });
  }
});

test('E4: the letters meet and become the syllable, then the question comes', async ({ page }) => {
  await openTask(page, { exercise: 'E4_BLEND', target: 'syl:ma' });
  await page.waitForTimeout(450);
  await page.getByTestId('blend-arrow').click({ force: true }); // it pulses without end
  await expect(page.getByTestId('blend')).toHaveAttribute('data-beat', 'first');
  await expect(page.getByTestId('blend-merged')).toHaveText('MA');
  await expect(page.locator('[data-testid^="option-"]').first()).toBeVisible();
});
