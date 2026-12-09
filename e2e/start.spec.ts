import { expect, test } from '@playwright/test';
import { holdParentLock } from './helpers';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

test('Start screen: mascot and a big play button, nothing scrolls', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await expect(page.getByTestId('mascot')).toBeVisible();
  const play = page.getByTestId('play-button');
  await expect(play).toBeVisible();
  const box = await play.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(96);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(96);
  await expect(page.getByTestId('rotate-overlay')).toBeHidden();
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - window.innerWidth,
    y: document.documentElement.scrollHeight - window.innerHeight,
  }));
  expect(overflow.x).toBeLessThanOrEqual(0);
  expect(overflow.y).toBeLessThanOrEqual(0);
});

test('the Start screen fits the SPEC §9 tablet sizes, padlock top-right', async ({ page }) => {
  for (const size of [
    { width: 1024, height: 768 },
    { width: 1180, height: 820 },
    { width: 1280, height: 800 },
  ]) {
    const at = `${size.width}×${size.height}`;
    await page.setViewportSize(size);
    await page.goto('./');
    const play = page.getByTestId('play-button');
    await expect(play, at).toBeVisible();
    const box = await play.boundingBox();
    expect(box?.width ?? 0, at).toBeGreaterThanOrEqual(96);
    expect(box?.height ?? 0, at).toBeGreaterThanOrEqual(96);
    await expect(page.getByTestId('rotate-overlay'), at).toBeHidden();
    const overflow = await page.evaluate(() => ({
      x: document.documentElement.scrollWidth - window.innerWidth,
      y: document.documentElement.scrollHeight - window.innerHeight,
    }));
    expect(overflow.x, at).toBeLessThanOrEqual(0);
    expect(overflow.y, at).toBeLessThanOrEqual(0);
    // Inside the viewport, clear of the top edge and away from the top-left window controls.
    const lock = await page.getByTestId('parent-lock').boundingBox();
    if (!lock) throw new Error(`parent lock not visible at ${at}`);
    expect(lock.y, at).toBeGreaterThanOrEqual(24);
    expect(lock.x, at).toBeGreaterThanOrEqual(size.width / 2);
    expect(lock.x + lock.width, at).toBeLessThanOrEqual(size.width);
    expect(lock.y + lock.height, at).toBeLessThanOrEqual(size.height);
  }
});

test('child-proof CSS is active', async ({ page }) => {
  await page.goto('./');
  const style = await page.evaluate(() => {
    const css = getComputedStyle(document.body);
    return {
      touchAction: css.touchAction,
      userSelect: css.userSelect || css.webkitUserSelect,
      // Pull-to-refresh (SPEC §9 gestures) is off when neither html nor body chains overscroll.
      overscrollHtml: getComputedStyle(document.documentElement).overscrollBehaviorY,
      overscrollBody: css.overscrollBehaviorY,
    };
  });
  expect(style.touchAction).toBe('manipulation');
  expect(style.userSelect).toBe('none');
  expect(style.overscrollHtml).toBe('none');
  expect(style.overscrollBody).toBe('none');
});

test('tapping play unlocks audio', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('play-button').tap();
  await expect(page.getByTestId('start-screen')).toHaveAttribute('data-audio-state', 'running');
});

test('portrait shows the rotate overlay', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('./');
  await expect(page.getByTestId('rotate-overlay')).toBeVisible();
});

test('parent screen needs a 3 s hold, and "Wróć" returns to Start', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('parent-lock').tap();
  // A short tap must not unlock: wait past the hold time before checking.
  await page.waitForTimeout(3500);
  await expect(page.getByTestId('parent-screen')).toBeHidden();
  const lockBox = await page.getByTestId('parent-lock').boundingBox();
  await holdParentLock(page);
  await expect(page.getByTestId('parent-screen')).toBeVisible();
  // The finger that held the lock is still down: no control of the new screen may sit under it.
  const back = page.getByRole('button', { name: 'Wróć' });
  const backBox = await back.boundingBox();
  if (!lockBox || !backBox) throw new Error('parent lock or "Wróć" not visible');
  expect(overlaps(lockBox, backBox)).toBe(false);
  await back.tap();
  await expect(page.getByTestId('start-screen')).toBeVisible();
});

test('lifting the finger after the 3 s hold keeps the parent screen open', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Raw touch input (CDP Input.dispatchTouchEvent) is Chromium-only',
  );
  await page.goto('./');
  const box = await page.getByTestId('parent-lock').boundingBox();
  if (!box) throw new Error('parent lock not visible');
  const finger = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
  await page.waitForTimeout(3300);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);
  await expect(page.getByTestId('parent-screen')).toBeVisible();
});
