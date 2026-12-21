import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import { openTask } from './seed';

interface Point {
  x: number;
  y: number;
}

/**
 * One finger. Chromium gets real touch events (CDP), so the browser's own gestures (scrolling,
 * pointercancel) take part; Playwright cannot drag by touch in WebKit, so there it is a mouse and
 * the finger has to be checked on an iPad (README, Etap 5).
 */
class Finger {
  private readonly points = new Map<number, Point>();
  private readonly page: Page;
  private readonly cdp: CDPSession | null;
  private constructor(page: Page, cdp: CDPSession | null) {
    this.page = page;
    this.cdp = cdp;
  }
  static async on(page: Page, browserName: string): Promise<Finger> {
    const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    return new Finger(page, cdp);
  }
  private async send(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd') {
    const touchPoints = [...this.points].map(([id, p]) => ({ id, ...p, radiusX: 12, radiusY: 12 }));
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  }
  async down(p: Point, id = 1) {
    this.points.set(id, p);
    if (this.cdp) return this.send(this.cdp, 'touchStart');
    await this.page.mouse.move(p.x, p.y);
    await this.page.mouse.down();
  }
  async move(p: Point, id = 1) {
    this.points.set(id, p);
    if (this.cdp) return this.send(this.cdp, 'touchMove');
    await this.page.mouse.move(p.x, p.y);
  }
  async up(id = 1) {
    this.points.delete(id);
    if (this.cdp) return this.send(this.cdp, 'touchEnd');
    await this.page.mouse.up();
  }
  async drag(from: Locator, to: Point) {
    const a = await centre(from);
    await this.down(a);
    for (let i = 1; i <= 8; i++) {
      await this.move({ x: a.x + ((to.x - a.x) * i) / 8, y: a.y + ((to.y - a.y) * i) / 8 });
    }
    await this.up();
  }
}

async function centre(target: Locator): Promise<Point> {
  const box = await target.boundingBox();
  if (box === null) throw new Error('not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const tile = (page: Page, syllable: string) =>
  page.locator(`[data-testid^="tile-"][data-item="syl:${syllable}"]`);
const slot = (page: Page, i: number) => page.getByTestId(`slot-${String(i)}`);

test.describe('E6: dragging syllables', () => {
  test.beforeEach(async ({ page }) => {
    await openTask(page, { exercise: 'E6_BUILD_WORD', target: 'word:lody' });
    await page.waitForTimeout(450); // taps in the first 400 ms do not count
  });

  test('builds the word in any order and does not skip the praise', async ({
    page,
    browserName,
  }) => {
    const finger = await Finger.on(page, browserName);
    await finger.drag(tile(page, 'dy'), await centre(slot(page, 1)));
    await expect(slot(page, 1)).toHaveText('DY');
    await expect(slot(page, 0)).toHaveText('');
    await finger.drag(tile(page, 'lo'), await centre(slot(page, 0)));
    await expect(slot(page, 0)).toHaveText('LO');
    // the browser's click after the drop must not skip the feedback
    await page.waitForTimeout(500);
    await expect(slot(page, 0)).toHaveText('LO');
    await expect(page.locator('[data-target="word:lody"]')).toHaveCount(0, { timeout: 10_000 });
  });

  test('a drop beside the slots brings the tile home; a tap still works', async ({
    page,
    browserName,
  }) => {
    const finger = await Finger.on(page, browserName);
    const lo = tile(page, 'lo');
    const home = await centre(lo);
    const size = page.viewportSize() ?? { width: 1024, height: 768 };
    await finger.drag(lo, { x: size.width * 0.85, y: size.height * 0.25 });
    await expect(slot(page, 0)).toHaveText('');
    await expect.poll(async () => Math.round((await centre(lo)).x - home.x)).toBe(0);
    await finger.down(home);
    await finger.move({ x: home.x + 12, y: home.y + 9 });
    await finger.up();
    await expect(slot(page, 0)).toHaveText('LO');
    await expect(slot(page, 1)).toHaveText('');
  });

  test('a palm resting on another tile neither stops the drag nor answers', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'two fingers need CDP touch events');
    const finger = await Finger.on(page, browserName);
    const palm = await centre(tile(page, 'dy'));
    await finger.down(palm, 7);
    const from = await centre(tile(page, 'lo'));
    const to = await centre(slot(page, 0));
    await finger.down(from);
    for (let i = 1; i <= 8; i++) {
      await finger.move({ x: palm.x, y: palm.y + i * 2 }, 7);
      await finger.move({
        x: from.x + ((to.x - from.x) * i) / 8,
        y: from.y + ((to.y - from.y) * i) / 8,
      });
    }
    await finger.up();
    await page.waitForTimeout(300);
    await finger.up(7);
    await page.waitForTimeout(300);
    await expect(slot(page, 0)).toHaveText('LO');
    await expect(slot(page, 1)).toHaveText('');
  });
});

test('E4: the letters meet and become the syllable, then the question comes', async ({ page }) => {
  await openTask(page, { exercise: 'E4_BLEND', target: 'syl:ma' });
  await page.waitForTimeout(450);
  await page.getByTestId('blend-arrow').click({ force: true }); // it pulses without end
  await expect(page.getByTestId('blend')).toHaveAttribute('data-beat', 'first');
  await expect(page.getByTestId('blend-merged')).toHaveText('MA');
  await expect(page.locator('[data-testid^="option-"]').first()).toBeVisible();
});
