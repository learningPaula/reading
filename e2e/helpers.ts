import { expect, type Page } from '@playwright/test';
import { strings } from '../src/content/strings.pl';

/**
 * Press and hold the parent lock for `ms` milliseconds.
 * Chromium holds a mouse pointer on it. WebKit holds Enter on the focused lock instead (the lock
 * starts its timer on a non-repeat Enter keydown too): in some environments headless WebKit
 * delivers page.mouse input at wrong coordinates (seen landing on <html> at (-695, 1549)), and
 * the keyboard path does not depend on coordinates at all.
 */
export async function holdParentLock(page: Page, ms = 3300): Promise<void> {
  const lock = page.getByTestId('parent-lock');
  if (page.context().browser()?.browserType().name() === 'webkit') {
    await lock.focus();
    await page.keyboard.down('Enter');
    await page.waitForTimeout(ms);
    await page.keyboard.up('Enter');
    return;
  }
  const box = await lock.boundingBox();
  if (!box) throw new Error('parent lock not visible');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

/** Waits until the whole app is stored and its worker has the open page, without a reload. */
export async function untilStored(page: Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 60_000, // over 800 files
    })
    .toBe(true);
}

/** Touches the right number in the open gate (G31): „trzy razy siedem” is 21. */
export async function passGate(page: Page): Promise<void> {
  const words = await page.getByTestId('gate-question').locator('strong').innerText();
  const [a, b] = Object.entries(strings.gate.factors)
    .filter(([, name]) => words.split(' ').includes(name))
    .map(([n]) => Number(n));
  if (a === undefined || b === undefined) throw new Error(`no product: ${words}`);
  await page.getByRole('button', { name: String(a * b), exact: true }).tap();
  await expect(page.getByTestId('parent-screen')).toBeVisible();
}

/** The whole way into the parent panel: the hold, then the number. */
export async function openParentPanel(page: Page): Promise<void> {
  await holdParentLock(page);
  await passGate(page);
}

/**
 * Texts inside `selector` that come closer than `free` px to the edge of the tile they stand on, as
 * readable messages. Up and down it is the ink that counts, not the line it stands in: ł and Ś are
 * high, p, j and Ą hang below the line.
 */
export async function inkProblems(page: Page, selector: string, free: number): Promise<string[]> {
  return page.evaluate(
    async ({ selector, free }) => {
      const canvas = document.createElement('canvas').getContext('2d');
      if (canvas === null) return ['no canvas'];
      const texts = [...document.querySelectorAll(`${selector} *`)].filter(
        (el) => el.children.length === 0 && (el.textContent ?? '') !== '',
      );
      if (texts.length === 0) return [`no text in ${selector}`];
      // on a busy computer the first text is on the screen before its font
      await Promise.all(
        texts.map((el) => {
          const { fontSize, fontWeight } = getComputedStyle(el);
          return document.fonts.load(`${fontWeight} ${fontSize} Andika`, el.textContent ?? '');
        }),
      );
      return texts.flatMap((el): string[] => {
        const text = el.textContent ?? '';
        const { fontSize, fontWeight } = getComputedStyle(el);
        canvas.font = `${fontWeight} ${fontSize} Andika`;
        const ink = canvas.measureText(text);
        const range = document.createRange();
        range.selectNodeContents(el);
        const line = range.getBoundingClientRect();
        const baseline = line.top + ink.fontBoundingBoxAscent;
        let tile = el;
        while (
          getComputedStyle(tile).backgroundColor === 'rgba(0, 0, 0, 0)' &&
          tile.parentElement
        ) {
          tile = tile.parentElement;
        }
        const edge = tile.getBoundingClientRect();
        const border = parseFloat(getComputedStyle(tile).borderTopWidth);
        const room = {
          above: baseline - ink.actualBoundingBoxAscent - edge.top,
          below: edge.bottom - baseline - ink.actualBoundingBoxDescent,
          left: line.left - edge.left,
          right: edge.right - line.right,
        };
        return Object.entries(room).flatMap(([side, px]) =>
          px - border < free ? [`"${text}": ${(px - border).toFixed(1)} px free ${side}`] : [],
        );
      });
    },
    { selector, free },
  );
}
