import { expect, test, type Page } from '@playwright/test';
import { holdParentLock, openParentPanel, passGate } from './helpers';
import { seedHistory } from './seed';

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

/** From now on every page records the places where the mascot and ▶ have been. */
async function recordPlaces(page: Page): Promise<() => Promise<Record<string, string[]>>> {
  await page.addInitScript(() => {
    const places: Record<string, string[]> = { mascot: [], 'play-button': [] };
    const look = () => {
      // WebKit starts the app before the stylesheet has come, but shows nothing until then
      if (document.styleSheets.length === 0) return places;
      for (const [id, seen] of Object.entries(places)) {
        const box = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
        if (!box) continue;
        const place = [box.x, box.y, box.width, box.height].map(Math.round).join(' ');
        if (seen.at(-1) !== place) seen.push(place);
      }
      return places;
    };
    Object.assign(window, { look });
    new MutationObserver(look).observe(document, { childList: true, subtree: true });
  });
  return () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      return (window as unknown as { look: () => Record<string, string[]> }).look();
    });
}

// ▶ is rendered once the audio context exists, the rest once the database has answered, in either
// order.
test('▶ and the notice for the parent come later, and nothing on Start moves', async ({ page }) => {
  const placesSoFar = await recordPlaces(page);
  await page.goto('./');
  await expect(page.getByTestId('play-button')).toBeVisible();
  await expect(page.getByTestId('start-recordings')).toBeVisible(); // a fresh app has no recordings
  await expect(page.getByTestId('open-album')).toHaveCount(0); // nor a sticker
  const places = await placesSoFar();
  expect(places.mascot).toHaveLength(1);
  expect(places['play-button']).toHaveLength(1);
});

test('the album comes with the first sticker, and nothing on Start moves', async ({ page }) => {
  const placesSoFar = await recordPlaces(page);
  await seedHistory(page, { sessions: 1, steps: 1, won: 0 });
  await expect(page.getByTestId('play-button')).toBeVisible();
  await expect(page.getByTestId('open-album').getByTestId('sticker-0')).toBeVisible();
  const places = await placesSoFar();
  expect(places.mascot).toHaveLength(1);
  expect(places['play-button']).toHaveLength(1);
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
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  await expect(page.getByTestId('parent-screen')).toBeHidden();
  // The finger that held the lock is still down: no control of the new screen may sit under it.
  for (const button of await page.getByTestId('parent-gate').getByRole('button').all()) {
    const box = await button.boundingBox();
    if (!lockBox || !box) throw new Error('parent lock or a gate button not visible');
    expect(overlaps(lockBox, box)).toBe(false);
  }
  await passGate(page);
  await page.getByRole('button', { name: 'O aplikacji' }).tap();
  // Real IndexedDB, idb and migration v1 in this engine (the row waits while "otwieranie…").
  await expect(page.getByTestId('db-status')).toHaveText('działa (wersja 2)');
  const back = page.getByRole('button', { name: 'Wróć' });
  const backBox = await back.boundingBox();
  if (!lockBox || !backBox) throw new Error('parent lock or "Wróć" not visible');
  expect(overlaps(lockBox, backBox)).toBe(false);
  await back.tap();
  await expect(page.getByTestId('start-screen')).toBeVisible();
});

test('parent panel: recordings and backup tabs', async ({ page }) => {
  await page.goto('./');
  await openParentPanel(page);
  await page.getByRole('button', { name: 'Nagrania' }).tap();
  await expect(page.getByTestId('recordings-counter')).toHaveText('Nagrano 0 z 127');
  // A fresh database: the first steps need the vowels A and U (G9).
  await expect(page.getByTestId('recordings-needed').getByText('A', { exact: true })).toBeVisible();
  // Generated syllables play without a recording.
  await expect(
    page.getByTestId('rec-syl:ma').getByRole('button', { name: /Odsłuchaj/ }),
  ).toBeEnabled();
  await page.getByRole('button', { name: 'Kopia zapasowa' }).tap();
  await page.getByRole('button', { name: 'Przygotuj kopię' }).tap();
  await expect(page.getByTestId('export-summary')).toContainText('nagrania: 0');
});

test('lifting the finger after the 3 s hold keeps the gate open', async ({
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
  await expect(page.getByTestId('parent-gate')).toBeVisible();
});
