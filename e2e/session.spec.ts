import { expect, test, type Page } from '@playwright/test';
import { seedApp } from './seed';

// The tile the child should touch pulses forever, so Playwright would never see it "stable";
// with reduced motion the pulse becomes a still outline (exercises.module.css).
test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** Taps in the first 400 ms of a task are ignored (they were meant for the one before). */
const SETTLE_MS = 450;

/** Answers the task on screen right, like the component test of the session flow. */
async function answerTask(page: Page): Promise<string> {
  const exercise = page.getByTestId('exercise');
  await expect(exercise).toBeVisible({ timeout: 20_000 });
  const kind = (await exercise.getAttribute('data-exercise')) ?? '';
  const target = (await exercise.getAttribute('data-target')) ?? '';
  const taskId = await exercise.evaluate((el) => {
    const id = String(Math.random());
    el.setAttribute('data-e2e-id', id);
    return id;
  });
  if (kind === 'E1_INTRO_LETTER') {
    const touches = Number(await exercise.getAttribute('data-touches'));
    await page.waitForTimeout(SETTLE_MS);
    for (let i = 0; i < touches; i++) await page.getByTestId('intro-letter').click();
  } else if (kind === 'E6_BUILD_WORD') {
    await page.waitForTimeout(SETTLE_MS);
    const parts = ((await exercise.getAttribute('data-parts')) ?? '').split(' ');
    const used: number[] = [];
    for (const part of parts) {
      const tiles = exercise.locator('[data-item]');
      const count = await tiles.count();
      for (let i = 0; i < count; i++) {
        if (used.includes(i) || (await tiles.nth(i).getAttribute('data-item')) !== part) continue;
        used.push(i);
        await tiles.nth(i).click();
        break;
      }
    }
  } else {
    if (kind === 'E4_BLEND') {
      await page.waitForTimeout(SETTLE_MS);
      await page.getByTestId('blend-arrow').click();
    }
    const current = page.locator('[data-testid="exercise"][data-ready="true"]');
    await expect(current).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(SETTLE_MS);
    await current.locator(`[data-item="${target}"]`).click({ timeout: 30_000 });
  }
  // the next task's screen (or the reward) replaces this one
  await expect(page.locator(`[data-e2e-id="${taskId}"]`)).toHaveCount(0, { timeout: 20_000 });
  return kind;
}

test('a whole first session: greeting, tasks, reward, then the day is done', async ({ page }) => {
  test.setTimeout(180_000);
  await seedApp(page);
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('session-screen')).toBeVisible();

  const kinds: string[] = [];
  const reward = page.getByTestId('reward-screen');
  while (!(await reward.isVisible())) {
    await expect(page.getByTestId('exercise').or(reward)).toBeVisible({ timeout: 30_000 });
    if (await reward.isVisible()) break;
    kinds.push(await answerTask(page));
  }
  expect(kinds[0]).toBe('E1_INTRO_LETTER');
  await expect(reward).toHaveAttribute('data-can-close', 'true', { timeout: 30_000 });
  await reward.click();
  await expect(page.getByTestId('start-notice')).toHaveAttribute('data-notice', 'doneForToday');

  // the day stays done after a restart
  await page.reload();
  await expect(page.getByTestId('start-notice')).toHaveAttribute('data-notice', 'doneForToday');
  await page.getByTestId('play-button').click();
  // ▶ opens the album with the sticker of this session; the house leads back to Start
  await expect(page.getByTestId('album-screen')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('sticker-0')).toBeVisible();
  await expect(page.getByTestId('session-screen')).toHaveCount(0);
  await page.waitForTimeout(SETTLE_MS);
  await page.getByTestId('album-close').click();
  await expect(page.getByTestId('start-screen')).toBeVisible();
});

test('without recordings ▶ sends the child to the parent', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('start-notice')).toHaveAttribute('data-notice', 'needsParent', {
    timeout: 20_000,
  });
});

test('an interrupted session resumes after a reload', async ({ page }) => {
  test.setTimeout(120_000);
  await seedApp(page);
  await page.getByTestId('play-button').click();
  const first = await answerTask(page);
  expect(first).toBe('E1_INTRO_LETTER');
  const second = page.getByTestId('exercise');
  await expect(second).toBeVisible({ timeout: 20_000 });
  const pending = await second.getAttribute('data-target');
  await page.reload();
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('exercise')).toHaveAttribute('data-target', pending ?? '', {
    timeout: 20_000,
  });
});

test('the repeat button sits bottom-left and the progress dots at the top', async ({ page }) => {
  await seedApp(page);
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('exercise')).toBeVisible({ timeout: 20_000 });
  const viewport = page.viewportSize();
  const repeat = await page.getByTestId('repeat-prompt').boundingBox();
  const dots = await page.getByTestId('session-progress').boundingBox();
  if (!viewport || !repeat || !dots) throw new Error('layout not measurable');
  expect(repeat.x).toBeLessThan(viewport.width / 4);
  expect(repeat.y).toBeGreaterThan(viewport.height / 2);
  expect(dots.y).toBeGreaterThanOrEqual(24);
  expect(dots.x).toBeGreaterThan(120);
});
