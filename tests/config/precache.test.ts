import { describe, expect, it } from 'vitest';
import { inStoringOrder } from '../../src/config/precache';

describe('inStoringOrder', () => {
  it('begins with the bundle and the page, and ends with the version', () => {
    const files = [
      'icon.svg',
      'version.txt',
      'index.html',
      'audio/words/kot.mp3',
      'assets/index-abc.css',
      'assets/index-abc.js',
    ].map((url) => ({ url, revision: null }));
    expect(inStoringOrder(files).map(({ url }) => url)).toEqual([
      'assets/index-abc.js',
      'index.html',
      'icon.svg',
      'audio/words/kot.mp3',
      'assets/index-abc.css',
      'version.txt',
    ]);
    expect(files[0]?.url).toBe('icon.svg'); // the given list stays as it was
  });
});
