import { expect, test } from '@playwright/test';
import { openParentPanel } from './helpers';
import { answerTask, playToReward, SETTLE_MS } from './play';
import { openTask, seedApp, seedHistory, storedAttempts } from './seed';

// The tile the child should touch pulses forever, so Playwright would never see it "stable";
// with reduced motion the pulse becomes a still outline (exercises.module.css).
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('a whole first session: greeting, tasks, reward, then ▶ has the next one', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await seedApp(page);
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('session-screen')).toBeVisible();

  const kinds = await playToReward(page);
  const reward = page.getByTestId('reward-screen');
  expect(kinds[0]).toBe('E1_INTRO_LETTER');
  await expect(reward).toHaveAttribute('data-can-close', 'true', { timeout: 30_000 });
  await reward.click();
  await expect(page.getByTestId('open-album').getByTestId('sticker-0')).toBeVisible();

  // the sticker is there after a restart; the house of the album leads back to Start
  await page.reload();
  await page.getByTestId('open-album').click();
  await expect(page.getByTestId('album-screen')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('sticker-0')).toBeVisible();
  await page.waitForTimeout(SETTLE_MS);
  await page.getByTestId('album-close').click();
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await expect(page.getByTestId('start-notice')).toHaveCount(0);

  // the next session of the same day brings the next letter
  await page.waitForTimeout(SETTLE_MS);
  await page.getByTestId('play-button').click();
  const next = page.locator('[data-testid="exercise"][data-exercise="E1_INTRO_LETTER"]');
  await expect(next).toHaveAttribute('data-target', 'letter:u', { timeout: 20_000 });
});

test('one session a day, set by the parent: then ▶ opens the album until the parent changes it', async ({
  page,
}) => {
  await seedHistory(page, { sessions: 3, steps: 3, won: 1, doneToday: true });
  await expect(page.getByTestId('open-album')).toBeVisible();
  await expect(page.getByTestId('start-notice')).toHaveCount(0);
  await openParentPanel(page);
  await page.getByRole('button', { name: 'Ustawienia' }).tap();
  await page.getByTestId('sessions-one').tap();
  await expect(page.getByTestId('today-status')).toHaveAttribute('data-today', 'doneForToday');
  await page.getByRole('button', { name: 'Wróć' }).tap();
  const notice = page.getByTestId('start-notice');
  await expect(notice).toHaveAttribute('data-notice', 'doneForToday');

  // the day stays done after a restart
  await page.reload();
  await expect(notice).toHaveAttribute('data-notice', 'doneForToday');
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('album-screen')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('sticker-2')).toBeVisible();
  await expect(page.getByTestId('session-screen')).toHaveCount(0);
  await page.waitForTimeout(SETTLE_MS);
  await page.getByTestId('album-close').click();

  await openParentPanel(page);
  await page.getByRole('button', { name: 'Ustawienia' }).tap();
  await page.getByTestId('sessions-none').tap();
  await expect(page.getByTestId('today-status')).toHaveAttribute('data-today', 'regular');
  await page.getByRole('button', { name: 'Wróć' }).tap();
  await expect(notice).toHaveCount(0);
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('session-screen')).toBeVisible();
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
  await seedApp(page);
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
  await seedApp(page);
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

test('a sentence: the light bulb reads it word by word, then the right picture ends it', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openTask(page, { exercise: 'E8_READ_SENTENCE', target: 'sent:kot_je_rybe', small: true });
  const sentence = page.getByTestId('read-sentence');
  const options = page.getByTestId('exercise').locator('[data-item]');
  await expect(sentence.locator('span')).toHaveText(['Kot', 'je', 'rybę.']);
  await expect(options).toHaveCount(3);

  // every word lights up while its file sounds
  await sentence.evaluate((card) => {
    const seen: string[] = [];
    new MutationObserver(() => {
      const now = card.querySelector('[data-now="true"]')?.textContent ?? '-';
      if (seen.at(-1) !== now) seen.push(now);
      card.dataset.seen = seen.join(' ');
    }).observe(card, { attributes: true, subtree: true, attributeFilter: ['data-now'] });
  });
  await page.waitForTimeout(SETTLE_MS);
  await page.getByTestId('hint-button').click();
  await expect(sentence).toHaveAttribute('data-seen', 'Kot je rybę. -', { timeout: 15_000 });

  const wrong = options.and(page.locator(':not([data-item="sent:kot_je_rybe"])')).first();
  await wrong.click();
  await expect(wrong).toHaveAttribute('data-off', 'true');
  expect(await answerTask(page)).toBe('E8_READ_SENTENCE');
  expect(await storedAttempts(page)).toMatchObject([
    { exercise: 'E8_READ_SENTENCE', correct: false, attemptNo: 1, hintUsed: true },
    { exercise: 'E8_READ_SENTENCE', correct: true, attemptNo: 2 },
  ]);
});
