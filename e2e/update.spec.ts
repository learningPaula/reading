import { expect, test, type Page } from '@playwright/test';
import { appConfig } from '../src/config/app.config';
import { openParentPanel, untilStored } from './helpers';
import { BuildServer } from './server';

/**
 * The tablet's whole life with the app on a server of its own, which can go away and can release a
 * new version: a mistake here cannot be repaired from outside. Runs in WebKit too, because "no
 * network" is a closed server, not an emulation.
 */
const NEXT_TITLE = 'Nowa wersja';
const LATEST_TITLE = 'Jeszcze nowsza wersja';

// Every test downloads the whole app (over 800 files), some of them three times.
test.describe.configure({ timeout: 120_000 });
const DOWNLOAD = { timeout: 60_000 };

let server: BuildServer;

test.beforeEach(async () => {
  server = await BuildServer.start();
});

test.afterEach(() => {
  server.close();
});

/** How many times the page was loaded, counted from now. */
function countLoads(page: Page) {
  let loads = 0;
  page.on('load', () => (loads += 1));
  return () => loads;
}

const status = (page: Page) => page.getByTestId('update-status');
const checkButton = (page: Page) => page.getByRole('button', { name: 'Sprawdź aktualizacje' });
const installButton = (page: Page) => page.getByRole('button', { name: 'Zainstaluj aktualizację' });

async function openAbout(page: Page) {
  await openParentPanel(page);
  await page.getByRole('button', { name: 'O aplikacji' }).tap();
}

/** One after another they would take minutes (src/config/precache.ts). */
test('a slow file does not hold up the others, but a version ends only with all of them', async ({
  page,
}) => {
  server.held = 'audio/words/sowa.mp3';
  await page.goto(server.url);
  const isSound = (path: string) => path.endsWith('.mp3');
  await expect.poll(() => server.asked.filter(isSound).length, DOWNLOAD).toBeGreaterThan(400);
  expect(server.asked.lastIndexOf('index.html')).toBeLessThan(server.asked.findIndex(isSound));
  expect(server.asked).not.toContain('version.txt');
  server.held = null;
  await untilStored(page);
  expect(server.asked.indexOf('version.txt')).toBeGreaterThan(server.asked.findLastIndex(isSound));
});

test('after the first visit the app needs no network, without being reopened', async ({ page }) => {
  await page.goto(server.url);
  const loads = countLoads(page);
  await untilStored(page);
  server.online = false;
  const files = ['audio/phrases/gdzie_jest.mp3', 'audio/words/sowa.mp3', 'pictures/1F989.svg'];
  const missing = await page.evaluate(async (paths) => {
    const failed: string[] = [];
    for (const path of paths) {
      const ok = await fetch(path).then(
        (response) => response.ok,
        () => false,
      );
      if (!ok) failed.push(path);
    }
    return failed;
  }, files);
  expect(missing).toEqual([]);
  expect(loads()).toBe(0);
  await page.reload();
  await expect(page.getByTestId('play-button')).toBeVisible();
  await expect(page).toHaveTitle(appConfig.name);
});

test('a first download that broke off goes on by itself while the app is open', async ({
  playwright,
  browserName,
}, info) => {
  // A profile on disk, as on a tablet. Playwright's own is in memory, and there WebKit loses for
  // good what was stored before the failure.
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use;
  const context = await playwright[browserName].launchPersistentContext(
    info.outputPath('profile'),
    { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch },
  );
  try {
    const page = await context.newPage();
    server.broken = 'icon.svg';
    await page.goto(server.url);
    await openAbout(page);
    await expect(status(page)).toHaveText(/nie udało się/, DOWNLOAD);
    await expect(page.getByTestId('offline-status')).toHaveText(/jeszcze nie/);

    server.broken = null; // the next try comes after half a minute (src/pwa/PwaProvider.tsx)
    await expect(page.getByTestId('offline-status')).toHaveText('gotowe', DOWNLOAD);
    await expect(status(page)).toHaveText('brak nowej wersji');
    server.online = false;
    await page.reload();
    await expect(page.getByTestId('play-button')).toBeVisible();
  } finally {
    await context.close();
  }
});

const TROUBLES = {
  'a file cannot be downloaded': () => (server.broken = 'icon.svg'),
  'the server still sends the old page': () => (server.stale = 'index.html'),
};
for (const [trouble, begin] of Object.entries(TROUBLES)) {
  test(`a new version: ${trouble}, a second try, one tap and one reload`, async ({ page }) => {
    await page.goto(server.url);
    await untilStored(page);
    await openAbout(page);
    await expect(status(page)).toHaveText('brak nowej wersji');

    server.release(NEXT_TITLE);
    begin();
    await checkButton(page).tap();
    await expect(status(page)).toHaveText(/nie udało się/, DOWNLOAD);
    await expect(installButton(page)).toHaveCount(0);

    server.broken = null;
    server.stale = null;
    await checkButton(page).tap();
    await expect(status(page)).toHaveText('dostępna nowa wersja', DOWNLOAD);
    await expect(page).toHaveTitle(appConfig.name);

    const loads = countLoads(page);
    await installButton(page).tap();
    await expect(page).toHaveTitle(NEXT_TITLE);
    await expect(page.getByTestId('play-button')).toBeVisible();
    await page.waitForTimeout(1000);
    expect(loads()).toBe(1);
    server.online = false;
    await page.reload();
    await expect(page).toHaveTitle(NEXT_TITLE);
    await expect(page.getByTestId('play-button')).toBeVisible();
  });
}

/** The app comes back from the background and looks for a new version. */
const comeBack = (page: Page) =>
  page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));

test('two new versions in a row are installed one after the other', async ({ page }) => {
  await page.goto(server.url);
  await untilStored(page);
  await openAbout(page);
  server.release(NEXT_TITLE);
  await checkButton(page).tap();
  await expect(status(page)).toHaveText('dostępna nowa wersja', DOWNLOAD);

  // The parent installs the first one before the server has answered whether there is a newer one.
  // Its worker deletes all files but its own, and the second one must not be stored meanwhile.
  server.release(LATEST_TITLE);
  server.held = 'sw.js';
  await comeBack(page);
  await installButton(page).tap();
  server.held = null;
  await expect(page).toHaveTitle(NEXT_TITLE);
  await openAbout(page);
  await expect(status(page)).toHaveText('dostępna nowa wersja', DOWNLOAD);
  await installButton(page).tap();
  await expect(page).toHaveTitle(LATEST_TITLE);
  await expect(page.getByTestId('play-button')).toBeVisible();
  server.online = false;
  await page.reload();
  await expect(page).toHaveTitle(LATEST_TITLE);
  await expect(page.getByTestId('play-button')).toBeVisible();
});

/** The address is shared with other pages, and they share Cache Storage and the workers too. */
test.describe('another page of the address', () => {
  /**
   * What a service worker of that page does to "all other caches". `kept` files are left: the first
   * ones when storing them again broke off, the last ones (-) when the deleting did.
   */
  const deleteFiles = (page: Page, kept = 0) =>
    page.evaluate(async (count) => {
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        const files = await cache.keys();
        for (const file of count < 0 ? files.slice(0, count) : files.slice(count)) {
          await cache.delete(file);
        }
        if (count === 0) await caches.delete(name);
      }
    }, kept);

  /** The version that is installed has everything but its page. */
  const deletePage = (page: Page) =>
    page.evaluate(async () => {
      for (const name of await caches.keys()) {
        await (await caches.open(name)).delete('index.html', { ignoreSearch: true });
      }
    });

  /** The parent sees that everything is stored and that there is nothing to install. */
  async function expectHealthy(page: Page) {
    await expect(page.getByTestId('offline-status')).toHaveText('gotowe', DOWNLOAD);
    await expect(status(page)).toHaveText('brak nowej wersji');
    await expect(installButton(page)).toHaveCount(0);
  }

  /** Without a network: the page, the last file of the list and one that no screen has used yet. */
  async function expectOffline(page: Page, title: string) {
    server.online = false;
    await page.reload();
    await expect(page.getByTestId('play-button')).toBeVisible();
    await expect(page).toHaveTitle(title);
    const answers = await page.evaluate(() =>
      Promise.all(
        ['manifest.webmanifest', 'audio/words/sowa.mp3'].map((path) =>
          fetch(path).then(
            ({ ok }) => ok,
            () => false,
          ),
        ),
      ),
    );
    expect(answers).toEqual([true, true]);
  }

  test.beforeEach(async ({ page }) => {
    await page.goto(server.url);
    await untilStored(page);
  });

  for (const kept of [0, 100, -100]) {
    test(`deleted the files (${String(kept)} are left): they are stored again`, async ({
      page,
    }) => {
      await deleteFiles(page, kept);
      await page.reload();
      const loads = countLoads(page);
      await openAbout(page);
      await expectHealthy(page);
      expect(loads()).toBe(0);

      // and the next launch finds an app like any other
      await page.reload();
      await openAbout(page);
      await expectHealthy(page);
      await expectOffline(page, appConfig.name);
    });
  }

  test('unregistered the workers too, while the app was open', async ({ page }) => {
    await deleteFiles(page);
    await page.evaluate(async () => {
      for (const found of await navigator.serviceWorker.getRegistrations()) {
        await found.unregister();
      }
    });
    const loads = countLoads(page);
    await openAbout(page); // the panel makes a check
    await expectHealthy(page);
    expect(loads()).toBe(0);
    await expectOffline(page, appConfig.name);
  });

  // Without its page the old version still counts as complete, but the page that opens is newer.
  for (const [what, remove] of Object.entries({ files: deleteFiles, page: deletePage })) {
    test(`deleted the ${what} when a new version was out: it opens, and nothing is announced`, async ({
      page,
    }) => {
      server.release(NEXT_TITLE);
      await remove(page);
      await page.reload();
      await expect(page).toHaveTitle(NEXT_TITLE);
      await openAbout(page);
      await expectHealthy(page);
      await expectOffline(page, NEXT_TITLE);
    });
  }

  test('deleted the files, and storing them again broke off: the app opens, also after a release', async ({
    page,
  }) => {
    await deleteFiles(page);
    server.broken = 'audio/words/sowa.mp3';
    await page.reload();
    await openAbout(page);
    await expect(status(page)).toHaveText(/nie udało się/, DOWNLOAD);
    await expect(page.getByTestId('offline-status')).toHaveText(/jeszcze nie/);

    server.broken = null;
    server.release(NEXT_TITLE);
    // The page that opens now was stored again, and the server has neither its bundle nor its styles
    // any more. (In a test WebKit has no profile on disk, and there it forgets what a broken download
    // stored: that page is already the next version.)
    await page.reload();
    const play = page.getByTestId('play-button');
    await expect.poll(async () => (await play.boundingBox())?.width ?? 0).toBeGreaterThan(100);
    await openAbout(page);
    await expect(page.getByTestId('offline-status')).toHaveText('gotowe', DOWNLOAD);
    await page.reload();
    await expect(page).toHaveTitle(NEXT_TITLE);
    await openAbout(page);
    await expectHealthy(page);
    await expectOffline(page, NEXT_TITLE);
  });

  test('a version released while the files are stored again keeps its own files', async ({
    page,
  }) => {
    await deleteFiles(page);
    server.held = 'audio/words/sowa.mp3'; // the download goes on until the release is out
    await openAbout(page);
    await expect.poll(() => server.asked.includes('audio/words/sowa.mp3')).toBe(true);
    await comeBack(page); // the second check waits for the end of that download
    server.release(NEXT_TITLE);
    server.held = null;
    // Chromium: the new version is stored before the worker that brought the files back begins to
    // delete what is not on its list
    await expect(status(page)).toHaveText('dostępna nowa wersja', DOWNLOAD);
    await page.waitForTimeout(2000);
    server.online = false;
    await installButton(page).tap();
    await expect(page).toHaveTitle(NEXT_TITLE);
    await expect(page.getByTestId('play-button')).toBeVisible();
  });

  test('a version released after the files are back is offered like any other', async ({
    page,
  }) => {
    await deleteFiles(page);
    await openAbout(page);
    await expectHealthy(page);

    server.release(NEXT_TITLE);
    await checkButton(page).tap();
    await expect(status(page)).toHaveText('dostępna nowa wersja', DOWNLOAD);
    await expect(page).toHaveTitle(appConfig.name);
    const loads = countLoads(page);
    await installButton(page).tap();
    await expect(page).toHaveTitle(NEXT_TITLE);
    await openAbout(page);
    await expectHealthy(page);
    expect(loads()).toBe(1);
    await expectOffline(page, NEXT_TITLE);
  });
});

/** The order decides what a launch finds when a download broke off (src/config/precache.ts). */
test('the bundle, the styles and the page are stored first, and what names the version last', async ({
  request,
}) => {
  const read = async (path: string) => (await request.get(`${server.url}${path}`)).text();
  const list = await read('sw.js');
  const files = [...list.matchAll(/"url":"([^"]+)"/g)].map(([, url]) => url);
  expect(files.length).toBeGreaterThan(300);
  const [bundle, styles] = files;
  const page = await read('index.html');
  expect(page).toContain(`src="/czytanie/${String(bundle)}"`);
  expect(page).toContain(`href="/czytanie/${String(styles)}"`);
  expect(files[2]).toBe('index.html');
  expect(files.filter((path) => /\.(?:js|css)$/.test(String(path)))).toEqual([bundle, styles]);
  expect(files.slice(-2)).toEqual(['version.txt', 'manifest.webmanifest']);
  const revision = /"revision":"([^"]+)","url":"version\.txt"/.exec(list)?.[1] ?? '';
  const [time = '', path] = revision.split(' ');
  expect(time).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
  expect(path).toBe(bundle);
  // The page compares it with its own time, which must be the same one (src/pwa/stored.ts).
  expect((await read(String(bundle))).includes(time)).toBe(true);
  // A new version waits until it is told to take over (src/pwa/sw.ts).
  expect(list).toContain('SKIP_WAITING');
});

test('an update installed in one window does not reload another one', async ({ page, context }) => {
  await page.goto(server.url);
  await untilStored(page);
  const child = await context.newPage();
  await child.goto(server.url);
  await untilStored(child);
  const loads = countLoads(child);

  server.release(NEXT_TITLE);
  await page.bringToFront();
  await openAbout(page);
  await installButton(page).tap();
  await expect(page).toHaveTitle(NEXT_TITLE);

  await child.bringToFront();
  await child.waitForTimeout(1000);
  expect(loads()).toBe(0);
  await expect(child).toHaveTitle(appConfig.name);
  await openAbout(child);
  await expect(status(child)).toHaveText('dostępna nowa wersja', DOWNLOAD);
  await installButton(child).tap();
  await expect(child).toHaveTitle(NEXT_TITLE);
});
