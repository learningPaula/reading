import { expect, test } from '@playwright/test';

// A test of the AudioContext's state must not give the page user activation before the context
// exists: a context created after it may start "running" by itself. Every Playwright evaluate or
// locator call carries an emulated user gesture, and so does a trace's DOM snapshot of the page
// (seen with Playwright 1.65 in Chromium and WebKit: activation right when page.goto() resolves).
// So traces of this file keep the screenshots but no DOM snapshots.
test.use({ trace: { mode: 'retain-on-failure', snapshots: false } });

test('tapping play unlocks audio', async ({ page }) => {
  // The app creates the AudioContext before the tap (prepareAudio). The page reports that on the
  // console, and the test waits for it without touching the page: only then is the context known
  // to be waiting for the tap.
  await page.addInitScript(() => {
    const NativeAudioContext = window.AudioContext;
    window.AudioContext = class extends NativeAudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        console.log('audio-context-created');
      }
    };
  });
  const created = page.waitForEvent(
    'console',
    (message) => message.text() === 'audio-context-created',
  );
  await page.goto('./');
  await created;
  const startScreen = page.getByTestId('start-screen');
  await expect(startScreen).toHaveAttribute('data-audio-state', 'suspended');
  await page.getByTestId('play-button').tap();
  await expect(startScreen).toHaveAttribute('data-audio-state', 'running');
});
