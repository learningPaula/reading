import type { CDPSession, Locator, Page } from '@playwright/test';

interface Point {
  x: number;
  y: number;
}

/**
 * One finger. Chromium gets real touch events (CDP), so the browser's own gestures (scrolling,
 * pointercancel) take part; Playwright cannot drag by touch in WebKit, so there it is a mouse and
 * the finger has to be checked on an iPad (README, Etap 5).
 */
export class Finger {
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
  private async send(
    cdp: CDPSession,
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    points = this.points,
  ) {
    const touchPoints = [...points].map(([id, p]) => ({ id, ...p, radiusX: 12, radiusY: 12 }));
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
    const p = this.points.get(id);
    if (p === undefined) throw new Error('not down');
    this.points.delete(id);
    // touchEnd lists the fingers that are lifted (checked), not those that stay
    if (this.cdp) return this.send(this.cdp, 'touchEnd', new Map([[id, p]]));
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

export async function centre(target: Locator): Promise<Point> {
  const box = await target.boundingBox();
  if (box === null) throw new Error('not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Holds a finger still on one place for `ms`. Input.dispatchTouchEvent never makes Chromium's own
 * long press (after which it sends no click), so here a mouse plays the finger, as in DevTools.
 */
export async function longPress(page: Page, at: Point, ms: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmitTouchEventsForMouse', {
    enabled: true,
    configuration: 'mobile',
  });
  const mouse = (type: 'mousePressed' | 'mouseReleased', buttons: number) => {
    // not awaited: Chromium answers only when the whole gesture is over
    cdp
      .send('Input.dispatchMouseEvent', { type, ...at, button: 'left', buttons, clickCount: 1 })
      .catch(() => undefined);
  };
  mouse('mousePressed', 1);
  await page.waitForTimeout(ms);
  mouse('mouseReleased', 0);
  await page.waitForTimeout(300);
  await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: false });
  await cdp.detach();
}

/** For the page: `seenClicks` counts what the browser itself sends and what the app adds. */
export const COUNT_CLICKS = `
  window.seenClicks = { browser: 0, added: 0 };
  window.addEventListener('click', (e) => (seenClicks[e.isTrusted ? 'browser' : 'added'] += 1), true);
`;
