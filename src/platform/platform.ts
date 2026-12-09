export type Platform = 'ios' | 'android' | 'other';

/**
 * Coarse platform detection, ONLY for behaviour that must differ per platform (e.g. never
 * requesting fullscreen on iPad). Feature-detect APIs instead wherever possible.
 * iPadOS Safari sends a Mac user agent by default, so a Mac UA with multi-touch is iPadOS.
 * Chrome requests the desktop site by default on premium Android tablets (10"+ screen, 8 GB+
 * RAM) and then sends a Linux UA without "Android", so a Linux UA (not ChromeOS) with touch is
 * Android. Do not parse OS versions: Safari 26+ reports a frozen version.
 */
export function detectPlatform(
  nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator,
): Platform {
  const ua = nav.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
  if (/Macintosh/.test(ua) && nav.maxTouchPoints > 1) return 'ios';
  // Android tablet in Chrome's desktop-site mode. > 0, not > 1: some emulations report 1 point.
  if (/\bLinux\b/.test(ua) && !/\bCrOS\b/.test(ua) && nav.maxTouchPoints > 0) return 'android';
  return 'other';
}
