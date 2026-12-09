import type { Page } from '@playwright/test';

/** Press and hold the parent lock with a mouse pointer for `ms` milliseconds. */
export async function holdParentLock(page: Page, ms = 3300): Promise<void> {
  const box = await page.getByTestId('parent-lock').boundingBox();
  if (!box) throw new Error('parent lock not visible');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}
