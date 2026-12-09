import { describe, expect, it, vi } from 'vitest';
import { enterFullscreen, getDisplayMode, isStandalone } from '../../src/platform/display';

const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
const IPAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15';
/** Chrome on premium Android tablets requests the desktop site by default. */
const ANDROID_DESKTOP_SITE_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';

interface FakeWindowOptions {
  matching?: string[];
  standalone?: boolean;
  userAgent?: string;
  maxTouchPoints?: number;
}

function fakeWindow({
  matching = [],
  standalone,
  userAgent = ANDROID_UA,
  maxTouchPoints = 10,
}: FakeWindowOptions = {}): Window {
  return {
    matchMedia: (query: string) => ({ matches: matching.includes(query) }),
    navigator: { standalone, userAgent, maxTouchPoints },
  } as unknown as Window;
}

function fakeDocument(
  element: Record<string, unknown> = {},
  fullscreenElement: Element | null = null,
): Document {
  return { documentElement: element, fullscreenElement } as unknown as Document;
}

describe('getDisplayMode / isStandalone', () => {
  it('detects installed apps via display-mode standalone', () => {
    expect(
      getDisplayMode(fakeWindow({ matching: ['(display-mode: standalone)'] }), fakeDocument()),
    ).toBe('standalone');
  });

  it('detects installed apps whose manifest says display "fullscreen" (Android WebAPK, iOS)', () => {
    expect(
      getDisplayMode(fakeWindow({ matching: ['(display-mode: fullscreen)'] }), fakeDocument()),
    ).toBe('fullscreen');
  });

  it('does not mistake a browser tab in Fullscreen API mode for an installed app', () => {
    const doc = fakeDocument({}, {} as Element);
    expect(getDisplayMode(fakeWindow({ matching: ['(display-mode: fullscreen)'] }), doc)).toBe(
      'browser',
    );
  });

  it('detects iOS home-screen apps via navigator.standalone', () => {
    expect(isStandalone(fakeWindow({ standalone: true }), fakeDocument())).toBe(true);
  });

  it('is false in a normal browser tab or without matchMedia', () => {
    expect(isStandalone(fakeWindow(), fakeDocument())).toBe(false);
    expect(isStandalone({ navigator: {} } as unknown as Window, fakeDocument())).toBe(false);
  });
});

describe('enterFullscreen', () => {
  it('does nothing in an installed app', async () => {
    const requestFullscreen = vi.fn(() => Promise.resolve());
    const win = fakeWindow({ matching: ['(display-mode: fullscreen)'] });
    await expect(enterFullscreen(fakeDocument({ requestFullscreen }), win)).resolves.toBe(true);
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it('never requests fullscreen on iPad (unremovable exit button, swipe-to-exit, status bar stays)', async () => {
    const requestFullscreen = vi.fn(() => Promise.resolve());
    const win = fakeWindow({ userAgent: IPAD_UA, maxTouchPoints: 5 });
    await expect(enterFullscreen(fakeDocument({ requestFullscreen }), win)).resolves.toBe(false);
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it('requests fullscreen on Android synchronously (inside the user gesture)', () => {
    const requestFullscreen = vi.fn(() => Promise.resolve());
    void enterFullscreen(fakeDocument({ requestFullscreen }), fakeWindow());
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('requests fullscreen on Android tablets showing the desktop site (Linux UA)', () => {
    const requestFullscreen = vi.fn(() => Promise.resolve());
    const win = fakeWindow({ userAgent: ANDROID_DESKTOP_SITE_UA, maxTouchPoints: 10 });
    void enterFullscreen(fakeDocument({ requestFullscreen }), win);
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('falls back to the webkit-prefixed API', async () => {
    const webkitRequestFullscreen = vi.fn();
    await expect(
      enterFullscreen(fakeDocument({ webkitRequestFullscreen }), fakeWindow()),
    ).resolves.toBe(true);
    expect(webkitRequestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('resolves false instead of throwing when refused or unsupported', async () => {
    const requestFullscreen = vi.fn(() => Promise.reject(new Error('denied')));
    await expect(enterFullscreen(fakeDocument({ requestFullscreen }), fakeWindow())).resolves.toBe(
      false,
    );
    await expect(enterFullscreen(fakeDocument({}), fakeWindow())).resolves.toBe(false);
  });
});
