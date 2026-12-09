import { describe, expect, it } from 'vitest';
import { detectPlatform } from '../../src/platform/platform';

const UA = {
  androidTablet:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
  iPadDefault:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15',
  iPadMobile:
    'Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
  /** Chrome's default "desktop site" on premium Android tablets (and desktop Linux). */
  linuxDesktop:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
  chromeOS:
    'Mozilla/5.0 (X11; CrOS x86_64 16002.44.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
};

describe('detectPlatform', () => {
  it('recognises Android tablets', () => {
    expect(detectPlatform({ userAgent: UA.androidTablet, maxTouchPoints: 10 })).toBe('android');
  });

  it('recognises iPadOS even though Safari sends a Mac user agent by default', () => {
    expect(detectPlatform({ userAgent: UA.iPadDefault, maxTouchPoints: 5 })).toBe('ios');
    expect(detectPlatform({ userAgent: UA.iPadMobile, maxTouchPoints: 5 })).toBe('ios');
  });

  it('recognises Android tablets on which Chrome requests the desktop site (Linux UA + touch)', () => {
    expect(detectPlatform({ userAgent: UA.linuxDesktop, maxTouchPoints: 10 })).toBe('android');
  });

  it('treats Linux without touch and ChromeOS as "other"', () => {
    expect(detectPlatform({ userAgent: UA.linuxDesktop, maxTouchPoints: 0 })).toBe('other');
    expect(detectPlatform({ userAgent: UA.chromeOS, maxTouchPoints: 10 })).toBe('other');
  });

  it('treats a Mac without multi-touch and other systems as "other"', () => {
    expect(detectPlatform({ userAgent: UA.iPadDefault, maxTouchPoints: 0 })).toBe('other');
    expect(detectPlatform({ userAgent: UA.windows, maxTouchPoints: 0 })).toBe('other');
  });
});
