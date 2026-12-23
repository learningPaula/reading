import { describe, expect, it } from 'vitest';
import { AT_ONCE, inStages, precacheList } from '../../src/config/precache';

const BUILD = { time: '2026-12-22T18:16:20.123Z', pageIntegrity: 'sha256-of-the-page' };
const list = (...urls: string[]) =>
  precacheList(
    urls.map((url) => ({ url, revision: `md5 of ${url}` })),
    BUILD,
  );

describe('precacheList', () => {
  it('begins with the bundle, the styles and the page, and ends with the version', () => {
    const files = list(
      'icon.svg',
      'version.txt',
      'index.html',
      'audio/words/kot.mp3',
      'assets/index-abc.css',
      'assets/index-abc.js',
    );
    expect(files.map(({ url }) => url)).toEqual([
      'assets/index-abc.js',
      'assets/index-abc.css',
      'index.html',
      'icon.svg',
      'audio/words/kot.mp3',
      'version.txt',
    ]);
  });

  it('names the version in the revision of its last file, and takes only the page of this build', () => {
    expect(list('icon.svg', 'version.txt', 'index.html', 'assets/index-abc.js')).toEqual([
      { url: 'assets/index-abc.js', revision: 'md5 of assets/index-abc.js' },
      { url: 'index.html', revision: 'md5 of index.html', integrity: 'sha256-of-the-page' },
      { url: 'icon.svg', revision: 'md5 of icon.svg' },
      { url: 'version.txt', revision: '2026-12-22T18:16:20.123Z assets/index-abc.js' },
    ]);
  });

  it('stops a build with several bundles: which one is stored first would be a guess', () => {
    expect(() => list('index.html', 'version.txt')).toThrow(/one bundle/);
    expect(() => list('assets/a.js', 'assets/b.js', 'version.txt')).toThrow(/one bundle/);
  });
});

describe('inStages', () => {
  const sounds = Array.from({ length: 20 }, (_, i) => `audio/words/${String(i)}.mp3`);
  // as in sw.js: the plugin adds the manifest at the very end
  const files = [
    ...list('index.html', 'version.txt', 'assets/a.css', ...sounds, 'assets/a.js'),
    { url: 'manifest.webmanifest', revision: 'md5' },
  ];
  const [first, between, last] = inStages(files).map((stage) =>
    stage.map((part) => part.map(({ url }) => url)),
  );

  it('stores what begins a version before everything else, and what ends it after that', () => {
    expect(first).toEqual([['assets/a.js', 'assets/a.css', 'index.html']]);
    expect(last).toEqual([['version.txt', 'manifest.webmanifest']]);
  });

  it('asks for the other files side by side, for each of them once', () => {
    expect(between).toHaveLength(AT_ONCE);
    expect(between?.flat().sort()).toEqual([...sounds].sort());
    const lengths = between?.map((part) => part.length) ?? [];
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThanOrEqual(1);
  });
});
