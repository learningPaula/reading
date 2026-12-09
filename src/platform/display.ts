import { detectPlatform } from './platform';

type StandaloneNavigator = Navigator & { standalone?: boolean };
type WebkitFullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => void };
type WebkitFullscreenDocument = Document & { webkitFullscreenElement?: Element | null };

/** How the app runs: installed from the home screen (standalone / fullscreen) or in a browser tab. */
export type DisplayMode = 'standalone' | 'fullscreen' | 'browser';

export function isFullscreen(doc: Document = document): boolean {
  const d = doc as WebkitFullscreenDocument;
  return (d.fullscreenElement ?? d.webkitFullscreenElement ?? null) !== null;
}

/**
 * With manifest display "fullscreen", installed apps match (display-mode: fullscreen), not
 * standalone, on Android (WebAPK) and on iOS (WebKit bug 264218). A Chrome tab in Fullscreen
 * API mode matches it too, which is why an active fullscreen element means "browser".
 */
export function getDisplayMode(win: Window = window, doc: Document = document): DisplayMode {
  const matches = (query: string) =>
    typeof win.matchMedia === 'function' && win.matchMedia(query).matches;
  if ((win.navigator as StandaloneNavigator).standalone === true) return 'standalone';
  if (matches('(display-mode: standalone)')) return 'standalone';
  if (matches('(display-mode: fullscreen)') && !isFullscreen(doc)) return 'fullscreen';
  return 'browser';
}

/** True when running as an installed (home-screen) app rather than a browser tab. */
export function isStandalone(win: Window = window, doc: Document = document): boolean {
  return getDisplayMode(win, doc) !== 'browser';
}

/**
 * Android browser tabs only. Installed apps are already chrome-less. On iPad the Fullscreen API
 * adds an exit button that cannot be hidden, exits on a downward swipe and keeps the status bar,
 * so it is never requested there. Call synchronously from a click handler, as the LAST
 * activation-consuming call of that handler (Safari 27.3+ consumes user activation here).
 * Never throws; resolves true when the page is installed or fullscreen afterwards.
 */
export async function enterFullscreen(
  doc: Document = document,
  win: Window = window,
): Promise<boolean> {
  if (isStandalone(win, doc) || isFullscreen(doc)) return true;
  if (detectPlatform(win.navigator) !== 'android') return false;
  const element = doc.documentElement as WebkitFullscreenElement;
  try {
    if (typeof element.requestFullscreen === 'function') {
      await element.requestFullscreen({ navigationUI: 'hide' });
      return true;
    }
    if (typeof element.webkitRequestFullscreen === 'function') {
      element.webkitRequestFullscreen();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
