import { expect, test, type Page } from '@playwright/test';
import { recordingList } from '../src/audio/recordingList';
import { curriculum } from '../src/content/curriculum';

// The tile the child should touch pulses forever, so Playwright would never see it "stable";
// with reduced motion the pulse becomes a still outline (exercises.module.css).
test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** Every key of the parent's recording list (phonemes, syllables, the name). */
const RECORDED = recordingList(curriculum).allKeys;

/**
 * Stores a short tone as the parent's recording of every key, straight into IndexedDB (the app
 * opened the database first, so the stores exist), then reloads so the app reads them.
 */
async function seedRecordings(page: Page) {
  await page.goto('./');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.waitForFunction(async () => {
    const dbs = await indexedDB.databases();
    return dbs.some((db) => db.name === 'czytam-z-sowka');
  });
  await page.evaluate(async (keys) => {
    // 150 ms of a 440 Hz tone, mono 16-bit WAV at 24 kHz
    const rate = 24000;
    const samples = Math.round(rate * 0.15);
    const buffer = new ArrayBuffer(44 + samples * 2);
    const view = new DataView(buffer);
    const text = (offset: number, value: string) => {
      for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
    };
    text(0, 'RIFF');
    view.setUint32(4, 36 + samples * 2, true);
    text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, samples * 2, true);
    for (let i = 0; i < samples; i++) {
      view.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8000), true);
    }
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('czytam-z-sowka');
      open.onerror = () => reject(open.error ?? new Error('open'));
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('recordings', 'readwrite');
        for (const key of keys) {
          tx.objectStore('recordings').put({
            key,
            bytes: buffer.slice(0),
            mimeType: 'audio/wav',
            durationMs: 150,
            recordedAt: Date.now(),
          });
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error ?? new Error('tx'));
      };
    });
  }, RECORDED);
  await page.reload();
}

/** Answers the task on screen right, like the component test of the session flow. */
async function answerTask(page: Page): Promise<string> {
  const exercise = page.getByTestId('exercise');
  await expect(exercise).toBeVisible({ timeout: 20_000 });
  const kind = (await exercise.getAttribute('data-exercise')) ?? '';
  const target = (await exercise.getAttribute('data-target')) ?? '';
  const taskId = await exercise.evaluate((el) => {
    const id = String(Math.random());
    el.setAttribute('data-e2e-id', id);
    return id;
  });
  if (kind === 'E1_INTRO_LETTER') {
    const touches = Number(await exercise.getAttribute('data-touches'));
    for (let i = 0; i < touches; i++) await page.getByTestId('intro-letter').click();
  } else if (kind === 'E6_BUILD_WORD') {
    const parts = ((await exercise.getAttribute('data-parts')) ?? '').split(' ');
    const used: number[] = [];
    for (const part of parts) {
      const tiles = exercise.locator('[data-item]');
      const count = await tiles.count();
      for (let i = 0; i < count; i++) {
        if (used.includes(i) || (await tiles.nth(i).getAttribute('data-item')) !== part) continue;
        used.push(i);
        await tiles.nth(i).click();
        break;
      }
    }
  } else {
    if (kind === 'E4_BLEND') await page.getByTestId('blend-arrow').click();
    const current = page.locator('[data-testid="exercise"][data-ready="true"]');
    await current.locator(`[data-item="${target}"]`).click({ timeout: 30_000 });
  }
  // the next task's screen (or the reward) replaces this one
  await expect(page.locator(`[data-e2e-id="${taskId}"]`)).toHaveCount(0, { timeout: 20_000 });
  return kind;
}

test('a whole first session: greeting, tasks, reward, then the day is done', async ({ page }) => {
  test.setTimeout(180_000);
  await seedRecordings(page);
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('session-screen')).toBeVisible();

  const kinds: string[] = [];
  const reward = page.getByTestId('reward-screen');
  while (!(await reward.isVisible())) {
    await expect(page.getByTestId('exercise').or(reward)).toBeVisible({ timeout: 30_000 });
    if (await reward.isVisible()) break;
    kinds.push(await answerTask(page));
  }
  expect(kinds[0]).toBe('E1_INTRO_LETTER');
  await expect(reward).toHaveAttribute('data-can-close', 'true', { timeout: 30_000 });
  await reward.click();
  await expect(page.getByTestId('start-notice')).toHaveAttribute('data-notice', 'doneForToday');

  // the day stays done after a restart
  await page.reload();
  await expect(page.getByTestId('start-notice')).toHaveAttribute('data-notice', 'doneForToday');
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('session-screen')).toHaveCount(0);
});

test('without recordings ▶ sends the child to the parent', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('start-notice')).toHaveAttribute('data-notice', 'needsParent', {
    timeout: 20_000,
  });
});

test('an interrupted session resumes after a reload', async ({ page }) => {
  test.setTimeout(120_000);
  await seedRecordings(page);
  await page.getByTestId('play-button').click();
  const first = await answerTask(page);
  expect(first).toBe('E1_INTRO_LETTER');
  const second = page.getByTestId('exercise');
  await expect(second).toBeVisible({ timeout: 20_000 });
  const pending = await second.getAttribute('data-target');
  await page.reload();
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('exercise')).toHaveAttribute('data-target', pending ?? '', {
    timeout: 20_000,
  });
});

test('the repeat button sits bottom-left and the progress dots at the top', async ({ page }) => {
  await seedRecordings(page);
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('exercise')).toBeVisible({ timeout: 20_000 });
  const viewport = page.viewportSize();
  const repeat = await page.getByTestId('repeat-prompt').boundingBox();
  const dots = await page.getByTestId('session-progress').boundingBox();
  if (!viewport || !repeat || !dots) throw new Error('layout not measurable');
  expect(repeat.x).toBeLessThan(viewport.width / 4);
  expect(repeat.y).toBeGreaterThan(viewport.height / 2);
  expect(dots.y).toBeGreaterThanOrEqual(24);
  expect(dots.x).toBeGreaterThan(120);
});
