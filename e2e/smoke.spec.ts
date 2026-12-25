import { expect, test } from '@playwright/test';
import { playToReward, SETTLE_MS } from './play';
import { seedHistory } from './seed';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/**
 * SPEC §11 Etap 8 (criteria 13.2, 13.8): a whole session from the middle of the program, from Start
 * to the sticker, by touching only what the child can see: nobody touches the map or the reward.
 */
test('a whole session from the middle of the program ends by itself with a sticker', async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // criterion 13.8, over a whole session: nothing outside the app's own address
  const origin = new URL(baseURL ?? '').origin;
  context.on('request', (request) => {
    if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(origin)) {
      errors.push(`request to ${request.url()}`);
    }
  });
  await seedHistory(page, { sessions: 9, steps: 9, won: 5 });
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('adventure-map')).toBeVisible();

  const played = await playToReward(page);
  // writing comes on top of the twenty tasks for reading
  const kinds = played.filter((kind) => kind !== 'E9_TRACE_LETTER');
  expect(kinds).toHaveLength(20);
  expect(played.length - kinds.length).toBeLessThanOrEqual(2);
  expect(new Set(kinds).size).toBeGreaterThanOrEqual(4);
  for (let i = 3; i < kinds.length; i++) {
    expect(new Set(kinds.slice(i - 3, i + 1)).size, `${String(i)}: ${kinds.join(' ')}`).not.toBe(1);
  }

  // the tenth sticker, then Start by itself, with the album that holds it
  await expect(page.getByTestId('sticker-9')).toBeVisible();
  await expect(page.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(SETTLE_MS);
  await page.getByTestId('open-album').click();
  await expect(page.getByTestId('album-screen')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('sticker-9')).toBeVisible();
  expect(errors).toEqual([]);
});
