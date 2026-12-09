import { expect, test } from '@playwright/test';

test('the app opens offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Offline service-worker emulation is verified in Chromium');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // First install does not claim the open page (prompt mode); a reload puts it under the SW.
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await expect(page.getByTestId('play-button')).toBeVisible();
  // document.fonts.check() returns true when no @font-face matches at all, so load explicitly:
  // load() rejects if the font file cannot be fetched (i.e. it was not precached).
  const fontLoaded = await page.evaluate(async () => {
    const faces = await document.fonts.load('700 64px Andika', 'ŻÓŁW ąęś');
    return faces.length > 0 && faces.every((face) => face.status === 'loaded');
  });
  expect(fontLoaded).toBe(true);
  await context.setOffline(false);
});
