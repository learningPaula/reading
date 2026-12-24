import { expect, test, type Page } from '@playwright/test';
import { DRAWING, own } from '../tests/personalWords.helper';
import { openParentPanel } from './helpers';
import { seedHistory } from './seed';

const VIEWPORTS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
];

/** Controls that leave the screen sideways or sit too close to be hit by a finger. */
async function problems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const panel = document.querySelector('[data-testid="parent-screen"]');
    if (panel === null) return ['no panel'];
    if (panel.scrollWidth > panel.clientWidth) found.push('the panel scrolls sideways');
    for (const el of panel.querySelectorAll('button, input:not([type="file"]), table')) {
      const r = el.getBoundingClientRect();
      const name = el.textContent.slice(0, 30) || el.getAttribute('type');
      if (r.left < 0 || r.right > innerWidth) found.push(`${String(name)} leaves the screen`);
      if (el.tagName === 'BUTTON' && r.height < 40) found.push(`${String(name)} is too low`);
    }
    return found;
  });
}

test('every tab of the panel fits the tablet', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('off in this test'));
    // an iPad adds words and records only in the app opened from the home screen
    Object.defineProperty(navigator, 'standalone', { value: true });
  });
  const words = [own('ŚWIĘTOJAŃSKI'), own('AZOR', { picture: DRAWING })];
  await seedHistory(page, { sessions: 24, steps: 12, won: 6, tries: 14, own: words });
  await openParentPanel(page);
  await expect(page.getByTestId('progress-panel')).toBeVisible();
  // the weekly report comes first; the earlier weeks are one touch away each
  const week = page.getByTestId('week-panel');
  await expect(week).toContainText('Mylone');
  expect(await problems(page), 'week').toEqual([]);
  if (process.env.SHOTS !== undefined) {
    await page.screenshot({ path: `${process.env.SHOTS}/Tydzien.png` });
  }
  const now = await week.getAttribute('data-week');
  await page.getByRole('button', { name: 'Poprzedni tydzień' }).tap();
  await expect(week).not.toHaveAttribute('data-week', now ?? '');
  for (const view of [/^Sylaby/, 'Literki']) {
    await page.getByRole('button', { name: view, exact: true }).tap();
    expect(await problems(page), String(view)).toEqual([]);
  }
  await expect(page.getByTestId('progress-letter:a')).toBeVisible();
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    const look = async (what: string) => {
      const shown = `${what} ${String(viewport.width)}`;
      expect(await problems(page), shown).toEqual([]);
      if (process.env.SHOTS !== undefined) {
        await page.waitForTimeout(200);
        await page.screenshot({ path: `${process.env.SHOTS}/${shown.replaceAll(' ', '-')}.png` });
      }
    };
    for (const tab of ['Postęp', 'Nagrania', 'Ustawienia', 'Kopia zapasowa', 'O aplikacji']) {
      await page.getByRole('button', { name: tab, exact: true }).tap();
      await look(tab);
    }
    await page.getByRole('button', { name: 'Słowa', exact: true }).tap();
    await expect(page.getByTestId('own-word:my-świętojański')).toBeVisible();
    await look('Słowa');
    await page.getByRole('button', { name: 'Dodaj słowo' }).tap();
    await page.getByLabel('Słowo', { exact: true }).fill('Małgorzatkowo');
    await page.getByRole('button', { name: 'Wybierz rysunek z aplikacji' }).tap();
    await look('za długie słowo');
    await page.getByLabel('Słowo', { exact: true }).fill('Wmawmawmawma');
    await look('najszersze słowo');
    await page.getByRole('button', { name: 'Anuluj' }).tap();
  }
});

test('settings survive a restart and change the session', async ({ page }) => {
  await seedHistory(page, { sessions: 3, steps: 3, won: 1 });
  await openParentPanel(page);
  await page.getByRole('button', { name: 'Ustawienia' }).tap();
  await page.getByLabel('Imię dziecka').fill('Ola');
  await page.getByRole('button', { name: /Krótka/ }).tap();
  await page.getByLabel(/Pokazuj mapę/).uncheck();
  await page.getByTestId('known-letter:m').tap();
  await expect(page.getByTestId('known-letter:m')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('known-letter:a')).toBeDisabled();
  await page.reload();
  await openParentPanel(page);
  await expect(page.getByRole('heading', { name: 'Postęp: Ola' })).toBeVisible();
  await page.getByRole('button', { name: 'Wróć' }).tap();
  await page.getByTestId('play-button').click({ force: true });
  await expect(page.getByTestId('exercise')).toBeVisible({ timeout: 20_000 });
  // 12 tasks and a letter to write
  await expect(page.getByTestId('session-progress').locator('li')).toHaveCount(13);
});
