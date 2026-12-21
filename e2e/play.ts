import { expect, type Locator, type Page } from '@playwright/test';

/** Taps in the first 400 ms of a task are ignored (they were meant for the one before). */
export const SETTLE_MS = 450;

/** Answers the task on screen right, like the component test of the session flow. */
export async function answerTask(page: Page): Promise<string> {
  const exercise = page.getByTestId('exercise');
  await expect(exercise).toBeVisible({ timeout: 20_000 });
  const kind = (await exercise.getAttribute('data-exercise')) ?? '';
  const target = (await exercise.getAttribute('data-target')) ?? '';
  const taskId = String(Math.random());
  const mark = (screen: Locator) =>
    screen.evaluate((el, id) => el.setAttribute('data-e2e-id', id), taskId);
  await mark(exercise);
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
    // the question of E4 is another screen than its slide
    await mark(current);
    await page.waitForTimeout(SETTLE_MS);
    await current.locator(`[data-item="${target}"]`).click({ timeout: 30_000 });
  }
  // the next task's screen (or the reward) replaces this one
  await expect(page.locator(`[data-e2e-id="${taskId}"]`)).toHaveCount(0, { timeout: 20_000 });
  return kind;
}

/** Answers every task until the reward shows; returns the exercises in order. */
export async function playToReward(page: Page): Promise<string[]> {
  const kinds: string[] = [];
  const reward = page.getByTestId('reward-screen');
  for (;;) {
    await expect(page.getByTestId('exercise').or(reward)).toBeVisible({ timeout: 30_000 });
    if (await reward.isVisible()) return kinds;
    kinds.push(await answerTask(page));
  }
}
