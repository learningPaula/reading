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

/** The next version: another title and another icon, so two files have to be downloaded. */
function nextVersion(path: string, text: string): string {
  if (path === 'index.html') {
    return text.replace(/<title>[^<]*<\/title>/, `<title>${NEXT_TITLE}</title>`);
  }
  if (path !== 'sw.js') return text;
  return text.replace(/(url:"(?:index\.html|icon\.svg)",revision:")/g, '$1next-');
}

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

test('a first download that broke off is started again by the next check', async ({
  page,
  browserName,
}) => {
  server.broken = 'icon.svg';
  await page.goto(server.url);
  await openAbout(page);
  await expect(status(page)).toHaveText(/nie udało się/, { timeout: 20_000 });
  await expect(page.getByTestId('offline-status')).toHaveText(/jeszcze nie/);

  server.broken = null;
  await checkButton(page).tap();
  await expect(page.getByTestId('offline-status')).toHaveText('gotowe', { timeout: 20_000 });
  await expect(status(page)).toHaveText('brak nowej wersji');
  // Playwright's WebKit keeps its cache in memory and loses files of it after a failed download
  if (browserName === 'webkit') return;
  server.online = false;
  await page.reload();
  await expect(page.getByTestId('play-button')).toBeVisible();
});

test('a new version: a broken download, a second try, one tap and one reload', async ({ page }) => {
  await page.goto(server.url);
  await untilStored(page);
  await openAbout(page);
  await expect(status(page)).toHaveText('brak nowej wersji');

  server.change = nextVersion;
  server.broken = 'icon.svg';
  await checkButton(page).tap();
  await expect(status(page)).toHaveText(/nie udało się/);
  await expect(installButton(page)).toHaveCount(0);

  server.broken = null;
  await checkButton(page).tap();
  await expect(status(page)).toHaveText('dostępna nowa wersja');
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

/** The address is shared with other pages, and their service workers may delete "all other caches". */
test('files deleted by another page of the address are stored again', async ({ page }) => {
  await page.goto(server.url);
  await untilStored(page);
  await page.evaluate(async () => {
    for (const name of await caches.keys()) await caches.delete(name);
  });
  await page.reload();
  const loads = countLoads(page);
  await openAbout(page);
  await expect(page.getByTestId('offline-status')).toHaveText('gotowe', { timeout: 20_000 });
  // the same version once more: no news for the parent
  await expect(status(page)).toHaveText('brak nowej wersji');
  await expect(installButton(page)).toHaveCount(0);
  expect(loads()).toBe(0);

  server.online = false;
  await page.reload();
  await expect(page.getByTestId('play-button')).toBeVisible();
  // the last file of the list, and one that no screen has asked for yet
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
});

/** src/main.tsx asks for these two files to learn whether everything is stored. */
test('the page is on the list of stored files, and the manifest ends it', async ({ request }) => {
  const list = await (await request.get(`${server.url}sw.js`)).text();
  const files = [...list.matchAll(/\burl:"([^"]+)",revision:/g)].map(([, url]) => url);
  expect(files.length).toBeGreaterThan(300);
  expect(files).toContain('index.html');
  expect(files.at(-1)).toBe('manifest.webmanifest');
});

test('an update installed in one window does not reload another one', async ({ page, context }) => {
  await page.goto(server.url);
  await untilStored(page);
  const child = await context.newPage();
  await child.goto(server.url);
  await untilStored(child);
  const loads = countLoads(child);

  server.change = nextVersion;
  await page.bringToFront();
  await openAbout(page);
  await installButton(page).tap();
  await expect(page).toHaveTitle(NEXT_TITLE);

  await child.bringToFront();
  await child.waitForTimeout(1000);
  expect(loads()).toBe(0);
  await expect(child).toHaveTitle(appConfig.name);
  await openAbout(child);
  await expect(status(child)).toHaveText('dostępna nowa wersja');
  await installButton(child).tap();
  await expect(child).toHaveTitle(NEXT_TITLE);
});
