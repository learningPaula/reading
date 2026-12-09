import { expect, test } from '@playwright/test';
import { holdParentLock } from './helpers';

test('no request leaves the app origin and no CSP violations occur', async ({
  page,
  context,
  baseURL,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    'Headless WebKit (Playwright 1.65.2, macOS 26) delivers page.mouse input at wrong coordinates (it hits <html>), so the parent screen cannot be opened; Chromium covers this flow',
  );
  const origin = new URL(baseURL ?? '').origin;
  const foreign: string[] = [];
  const cspErrors: string[] = [];
  // The context also reports requests made by the service worker (precache downloads and its
  // own fetches), which page.on('request') never sees and the page's meta CSP does not cover.
  context.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !url.startsWith('data:') && !url.startsWith('blob:'))
      foreign.push(`${request.serviceWorker() ? '[sw] ' : ''}${url}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error' && /Content[- ]Security[- ]Policy/i.test(message.text())) {
      cspErrors.push(message.text());
    }
  });

  await page.goto('./');
  await page.getByTestId('play-button').tap();
  await holdParentLock(page);
  await expect(page.getByTestId('parent-screen')).toBeVisible();
  await page.waitForLoadState('networkidle');

  expect(foreign).toEqual([]);
  expect(cspErrors).toEqual([]);
});
