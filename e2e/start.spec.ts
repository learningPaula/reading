import { expect, test } from '@playwright/test';
import { holdParentLock } from './helpers';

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

test('child-proof CSS is active', async ({ page }) => {
  await page.goto('./');
  const style = await page.evaluate(() => {
    const css = getComputedStyle(document.body);
    return { touchAction: css.touchAction, userSelect: css.userSelect || css.webkitUserSelect };
  });
  expect(style.touchAction).toBe('manipulation');
  expect(style.userSelect).toBe('none');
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

test('parent screen needs a 3 s hold, and "Wróć" returns to Start', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    'Headless WebKit (Playwright 1.65.2, macOS 26) delivers page.mouse input at wrong coordinates (it hits <html>), so the hold cannot be simulated; Chromium covers this flow',
  );
  await page.goto('./');
  await page.getByTestId('parent-lock').tap();
  await expect(page.getByTestId('parent-screen')).toBeHidden();
  await holdParentLock(page);
  await expect(page.getByTestId('parent-screen')).toBeVisible();
  await page.getByRole('button', { name: 'Wróć' }).click();
  await expect(page.getByTestId('start-screen')).toBeVisible();
});
