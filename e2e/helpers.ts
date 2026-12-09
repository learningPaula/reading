import type { Page } from '@playwright/test';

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
