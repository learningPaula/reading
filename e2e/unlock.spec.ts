import { expect, test, type Page } from '@playwright/test';
import { COUNT_CLICKS, longPress } from './finger';

/**
 * ▶ needs a real touch: without one the browser lets no sound out, and a child who cannot read gets
 * no instructions. Playwright's evaluate(), its locators and its trace count as a touch of the user,
 * so this file has no trace and reads the page only through CDP.
 */
test.use({ trace: 'off' });
test.skip(({ browserName }) => browserName !== 'chromium', 'needs CDP');

async function openStart(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const read = async (expression: string): Promise<unknown> => {
    const options = { returnByValue: true, userGesture: false };
    return (await cdp.send('Runtime.evaluate', { expression, ...options })).result.value;
  };
  const element = (testId: string) => `document.querySelector('[data-testid="${testId}"]')`;
  await page.addInitScript(COUNT_CLICKS);
  await page.goto('./');
  await expect.poll(() => read(`${element('play-button')} !== null`)).toBe(true);
  expect(await read('navigator.userActivation.hasBeenActive')).toBe(false);
  return {
    read,
    play: element('play-button'),
    sound: () => read(`${element('start-screen')}.dataset.audioState`),
    notice: () => read(`${element('start-notice')}?.dataset.notice`),
  };
}

test('▶ pressed long starts the app with its sound', async ({ page }) => {
  const { read, play, sound, notice } = await openStart(page);
  expect(await sound()).toBe('suspended');
  const { x, y } = (await read(`(() => {
    const box = ${play}.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  })()`)) as { x: number; y: number };
  await longPress(page, { x, y }, 900);
  // a fresh app has no recordings: the mascot sends the child to the parent
  await expect.poll(notice).toBe('needsParent');
  expect(await sound()).toBe('running');
  expect(await read('seenClicks')).toEqual({ browser: 0, added: 1 });
});

test('a click without a touch would start it silent: the test above can fail', async ({ page }) => {
  const { read, play, sound, notice } = await openStart(page);
  await read(`void setTimeout(() => ${play}.click(), 10)`);
  await expect.poll(notice).toBe('needsParent');
  expect(await sound()).toBe('suspended');
});
