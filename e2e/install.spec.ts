import { chromium, expect, test, type TestInfo } from '@playwright/test';
import { BuildServer } from './server';

/**
 * What DevTools shows under Application → Manifest → Installability (Lighthouse 12 has no PWA
 * audit, G26). It needs the full Chromium with a profile on disk: the headless shell never finds a
 * problem, and an ordinary Playwright context stops at "in-incognito".
 */
test.skip(({ browserName }) => browserName !== 'chromium', 'Chrome DevTools Protocol');
/** The full Chromium starts cold and stores every file first: over 30 s on a busy computer. */
test.describe.configure({ timeout: 90_000 });

type Manifest = Record<string, unknown>;

async function problems(info: TestInfo, change: (manifest: Manifest) => Manifest) {
  const server = await BuildServer.start();
  server.change = (path, text) =>
    path.endsWith('.webmanifest') ? JSON.stringify(change(JSON.parse(text) as Manifest)) : text;
  const context = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium',
  });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(server.url);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    const devtools = await context.newCDPSession(page);
    const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors');
    const { errors } = await devtools.send('Page.getAppManifest');
    return [...installabilityErrors.map((e) => e.errorId), ...errors.map((e) => e.message)];
  } finally {
    await context.close();
    server.close();
  }
}

// eslint-disable-next-line no-empty-pattern -- Playwright wants the fixtures destructured
test('Chromium finds nothing that prevents installation', async ({}, info) => {
  expect(await problems(info, (manifest) => manifest)).toEqual([]);
});

// eslint-disable-next-line no-empty-pattern -- as above
test('and it would find a manifest without icons', async ({}, info) => {
  const found = await problems(info, (manifest) => ({ ...manifest, icons: [] }));
  expect(found).toContain('no-acceptable-icon');
});
