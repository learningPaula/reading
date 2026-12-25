import { expect, test, type Page } from '@playwright/test';
import { inkProblems } from './helpers';
import { openTask, seedHistory } from './seed';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** SPEC §9: iPad 1024x768 and 1180x820, Android 1280x800. */
const VIEWPORTS = [
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
  { width: 1280, height: 800 },
];

/** Things that leave the screen, overlap or are too small to touch, as readable messages. */
async function problems(page: Page, shown: string): Promise<string[]> {
  return page.evaluate((selector) => {
    const found: string[] = [];
    const name = (el: Element) => el.getAttribute('data-testid') ?? el.getAttribute('aria-label');
    const boxOf = (el: Element) => el.getBoundingClientRect();
    const buttons = [...document.querySelectorAll('main button')];
    const all = [...document.querySelectorAll(selector), ...buttons];
    for (const [i, el] of all.entries()) {
      const r = boxOf(el);
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) {
        found.push(`${String(name(el))} leaves the screen`);
      }
      for (const other of all.slice(i + 1)) {
        const o = boxOf(other);
        const apart = Math.max(
          o.left - r.right,
          r.left - o.right,
          o.top - r.bottom,
          r.top - o.bottom,
        );
        if (apart < 0) found.push(`${String(name(el))} over ${String(name(other))}`);
      }
    }
    for (const b of buttons) {
      const r = boxOf(b);
      // the parent's lock is small on purpose (held for 3 s)
      if (b.getAttribute('data-testid') !== 'parent-lock' && Math.min(r.width, r.height) < 95.9) {
        found.push(`${String(name(b))} is only ${String(Math.round(r.width))} px`);
      }
      if (r.left < innerWidth * 0.3 && r.top < innerHeight * 0.3) {
        found.push(`${String(name(b))} in the top-left corner`);
      }
    }
    if (document.documentElement.scrollHeight > innerHeight) found.push('the page scrolls');
    return found;
  }, shown);
}

test.beforeEach(async ({ page }) => {
  // a full-screen window cannot be resized
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('off in this test'));
  });
});

test('the map: letters met, stickers, "?" for the rest; the first task follows', async ({
  page,
}) => {
  await seedHistory(page, { sessions: 14, steps: 7, won: 6 });
  await page.getByTestId('play-button').click();
  const map = page.getByTestId('adventure-map');
  await expect(map).toBeVisible();
  const islands = map.locator('[data-testid^="island-"]');
  await expect(islands).toHaveCount(25);
  await expect(map.locator('[data-state="won"]')).toHaveText(['A', 'U', 'I', 'O', 'E', 'Y']);
  await expect(map.locator('[data-here="true"]')).toHaveText('M');
  await expect(map.locator('[data-state="unknown"]').first()).toHaveText('?');
  await expect(page.getByTestId('exercise')).toBeVisible({ timeout: 10_000 });
  await expect(map).toHaveCount(0);
});

test('the map fits every tablet', async ({ page }) => {
  await seedHistory(page, { sessions: 60, steps: 25, won: 23 });
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.reload();
    await page.getByTestId('play-button').click();
    await expect(page.getByTestId('adventure-map')).toBeVisible();
    const label = `${String(viewport.width)}x${String(viewport.height)}`;
    expect(await problems(page, '[data-testid^="island-"]'), label).toEqual([]);
    // the next round needs a fresh session: this one is resumed without a map
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('czytam-z-sowka');
          open.onerror = () => reject(open.error ?? new Error('open'));
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction(['sessions', 'sessionState'], 'readwrite');
            tx.objectStore('sessions').clear();
            tx.objectStore('sessionState').clear();
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        }),
    );
  }
});

test('the island where the child is can be hit by a finger on a small tablet', async ({ page }) => {
  await seedHistory(page, { sessions: 14, steps: 7, won: 6 });
  await page.setViewportSize({ width: 960, height: 600 });
  await page.getByTestId('play-button').click();
  const here = page.locator('[data-here="true"]');
  await expect(here).toBeVisible();
  const box = await here.boundingBox();
  expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(96);
});

test('the album on Start is beside everything else on every tablet', async ({ page }) => {
  // with the longest notice that ▶ leaves there: the database cannot be read
  await seedHistory(page, { sessions: 3, steps: 3, won: 1 });
  const placeOf = (id: string) => page.getByTestId(id).boundingBox();
  for (const viewport of [...VIEWPORTS, { width: 960, height: 600 }]) {
    await page.setViewportSize(viewport);
    const label = `${String(viewport.width)}x${String(viewport.height)}`;
    await page.reload();
    await expect(page.getByTestId('open-album'), label).toBeVisible();
    const before = [await placeOf('mascot'), await placeOf('play-button')];
    await page.evaluate(() => {
      IDBDatabase.prototype.transaction = () => {
        throw new DOMException('broken in this test', 'QuotaExceededError');
      };
    });
    await page.getByTestId('play-button').click();
    await expect(page.getByTestId('start-notice'), label).toHaveAttribute('data-notice', 'failed');
    expect([await placeOf('mascot'), await placeOf('play-button')], label).toEqual(before);
    const shown = '[data-testid="mascot"], [data-testid="start-notice"]';
    expect(await problems(page, shown), label).toEqual([]);
  }
});

test('the album fits every tablet and opens at the newest page', async ({ page }) => {
  // every letter of the program, each with its small shape: „W w”, „DŻ dż”
  await seedHistory(page, { sessions: 24, steps: 51, won: 62 });
  await page.getByTestId('open-album').click();
  await expect(page.getByTestId('album-screen')).toHaveAttribute('data-ready', 'true');
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    const label = `${String(viewport.width)}x${String(viewport.height)}`;
    const shown = '[data-testid^="sticker-"], [data-testid^="mastered-"]';
    expect(await problems(page, shown), label).toEqual([]);
    expect(await inkProblems(page, '[data-testid^="mastered-"]', 3), label).toEqual([]);
  }
  await expect(page.locator('[data-testid^="mastered-"]')).toHaveCount(39);
  await expect(page.getByTestId('sticker-23')).toBeVisible();
  await page.getByRole('button', { name: 'Poprzednia strona' }).click();
  await expect(page.getByTestId('sticker-0')).toBeVisible();
  await expect(page.getByTestId('sticker-23')).toHaveCount(0);
  // every picture is in the precache and loads
  const missing = () =>
    page.$$eval('[data-testid^="sticker-"] img', (images) =>
      (images as HTMLImageElement[]).filter((i) => i.naturalWidth === 0).map((i) => i.src),
    );
  await expect.poll(missing).toEqual([]);
});

test('a second error makes the cat think anew, not only for the rest of the first time', async ({
  page,
}) => {
  await openTask(page, {
    exercise: 'E2_FIND_LETTER',
    target: 'letter:m',
    options: ['letter:t', 'letter:m', 'letter:p'],
  });
  const mascot = page.getByTestId('session-mascot');
  await page.waitForTimeout(600); // the first 400 ms of a task do not count
  await page.getByRole('button', { name: 'T', exact: true }).click({ force: true });
  await expect(mascot).toHaveAttribute('data-mood', 'thinking');
  await page.waitForTimeout(1900);
  await page.getByRole('button', { name: 'P', exact: true }).click({ force: true });
  await page.waitForTimeout(1300); // 2.6 s after the first error have passed
  await expect(mascot).toHaveAttribute('data-mood', 'thinking');
  await expect(mascot).toHaveAttribute('data-mood', 'idle');
});
