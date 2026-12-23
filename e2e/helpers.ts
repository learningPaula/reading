import { expect, type Page } from '@playwright/test';
import { strings } from '../src/content/strings.pl';

/**
 * Press and hold the parent lock for `ms` milliseconds.
 * Chromium holds a mouse pointer on it. WebKit holds Enter on the focused lock instead (the lock
 * starts its timer on a non-repeat Enter keydown too): in some environments headless WebKit
 * delivers page.mouse input at wrong coordinates (seen landing on <html> at (-695, 1549)), and
 * the keyboard path does not depend on coordinates at all.
 */
export async function holdParentLock(page: Page, ms = 3300): Promise<void> {
  const lock = page.getByTestId('parent-lock');
  if (page.context().browser()?.browserType().name() === 'webkit') {
    await lock.focus();
    await page.keyboard.down('Enter');
    await page.waitForTimeout(ms);
    await page.keyboard.up('Enter');
    return;
  }
  const box = await lock.boundingBox();
  if (!box) throw new Error('parent lock not visible');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

/** Waits until the whole app is stored and its worker has the open page, without a reload. */
export async function untilStored(page: Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 60_000, // over 300 files, one after another
    })
    .toBe(true);
}

/** Touches the right number in the open gate (G31): „trzy razy siedem” is 21. */
export async function passGate(page: Page): Promise<void> {
  const words = await page.getByTestId('gate-question').locator('strong').innerText();
  const [a, b] = Object.entries(strings.gate.factors)
    .filter(([, name]) => words.split(' ').includes(name))
    .map(([n]) => Number(n));
  if (a === undefined || b === undefined) throw new Error(`no product: ${words}`);
  await page.getByRole('button', { name: String(a * b), exact: true }).tap();
  await expect(page.getByTestId('parent-screen')).toBeVisible();
}

/** The whole way into the parent panel: the hold, then the number. */
export async function openParentPanel(page: Page): Promise<void> {
  await holdParentLock(page);
  await passGate(page);
}
