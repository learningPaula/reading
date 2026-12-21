import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { playToReward } from './play';
import { seedApp } from './seed';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** The page is under the service worker, the tablet in airplane mode, the app opened again. */
async function openOffline(page: Page, context: BrowserContext): Promise<void> {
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
  await expect(page.getByTestId('play-button')).toBeVisible();
}

test('the app opens offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Offline service-worker emulation is verified in Chromium');
  await page.goto('./');
  await openOffline(page, context);
  await expect(page.getByTestId('start-screen')).toBeVisible();
  // document.fonts.check() returns true when no @font-face matches at all, so load explicitly:
  // load() rejects if the font file cannot be fetched (i.e. it was not precached).
  const fontLoaded = await page.evaluate(async () => {
    const faces = await document.fonts.load('700 64px Andika', 'ŻÓŁW ąęś');
    return faces.length > 0 && faces.every((face) => face.status === 'loaded');
  });
  expect(fontLoaded).toBe(true);
  // Generated audio is precached too (G21): a phrase and a word load offline and decode.
  const audio = await page.evaluate(async () => {
    const results: number[] = [];
    const ctx = new OfflineAudioContext(1, 1, 22050);
    for (const path of ['audio/phrases/gdzie_jest.mp3', 'audio/words/sowa.mp3']) {
      const response = await fetch(path);
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      results.push(buffer.duration);
    }
    return results;
  });
  expect(audio.every((seconds) => seconds > 0.1 && seconds < 3)).toBe(true);
  // The curriculum's OpenMoji pictures are precached as svg (Etap 4): the owl of SOWA loads.
  const picture = await page.evaluate(async () => {
    const response = await fetch('pictures/1F989.svg');
    return { ok: response.ok, svg: (await response.text()).includes('<svg') };
  });
  expect(picture).toEqual({ ok: true, svg: true });
  await context.setOffline(false);
});

test('a whole session runs in airplane mode', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Offline service-worker emulation is verified in Chromium');
  test.setTimeout(120_000);
  const failed: string[] = [];
  await seedApp(page);
  await openOffline(page, context);
  page.on('requestfailed', (request) => failed.push(request.url()));
  await page.getByTestId('play-button').click({ force: true });
  expect(await playToReward(page)).toContain('E1_INTRO_LETTER');
  await expect(page.getByTestId('sticker-0')).toBeVisible();
  // pictures and voices came from the precache
  expect(failed.filter((url) => /\.(mp3|svg|js|css|woff2)$/.test(url))).toEqual([]);
  await context.setOffline(false);
});
