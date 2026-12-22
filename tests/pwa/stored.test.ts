import { describe, expect, it } from 'vitest';
import { whatIsStored } from '../../src/pwa/stored';

const ORIGIN = 'https://example.org';
const SCOPE = `${ORIGIN}/reading/`;
const OURS = `workbox-precache-v2-${SCOPE}`;

/** Cache Storage as both browsers have it: the files of a cache in the order of storing. */
class FakeCaches {
  readonly opened: string[] = [];
  private readonly caches = new Map<string, Map<string, string>>();

  store(name: string, ...files: Array<Record<string, string>>): void {
    const cache = this.caches.get(name) ?? new Map<string, string>();
    for (const file of files) {
      for (const [path, text] of Object.entries(file)) cache.set(SCOPE + path, text);
    }
    this.caches.set(name, cache);
  }

  keys = () => Promise.resolve([...this.caches.keys()]);

  open = (name: string) => {
    this.opened.push(name);
    const find = (address: string, { ignoreSearch = false } = {}) =>
      [...(this.caches.get(name) ?? [])]
        .filter(([url]) => (ignoreSearch ? url.split('?')[0] : url) === address)
        .map(([, text]) => ({ text: () => Promise.resolve(text) }));
    return Promise.resolve({
      match: (address: string) => Promise.resolve(find(address)[0]),
      matchAll: (address: string, options?: { ignoreSearch: boolean }) =>
        Promise.resolve(find(address, options)),
    });
  };
}

/** The first file of a version and the last one (src/config/precache.ts). */
const first = (version: string) => ({ [`assets/index-${version}.js`]: '' });
const last = (version: string) => ({
  [`version.txt?__WB_REVISION__=${version}`]: `assets/index-${version}.js`,
});

const ask = (caches: FakeCaches, version: string) =>
  whatIsStored(caches as unknown as CacheStorage, SCOPE, `${SCOPE}assets/index-${version}.js`);

describe('whatIsStored', () => {
  it('nothing on the first visit, and nothing when every cache was deleted', async () => {
    const caches = new FakeCaches();
    expect(await ask(caches, 'v1')).toBe('none');
    expect(caches.opened).toEqual([]); // that would make an empty one
  });

  it('the version of this page, whatever other pages of the address store', async () => {
    const caches = new FakeCaches();
    caches.store('other-page-v1', { 'version.txt': 'another page' });
    caches.store(OURS, first('v1'), last('v1'));
    expect(await ask(caches, 'v1')).toBe('own');
    expect(caches.opened).toEqual([OURS]);
  });

  it('another version: this page is an old one, or it came from the server', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, first('v2'), last('v2'));
    expect(await ask(caches, 'v1')).toBe('other');
  });

  it('of two versions the one stored last, because it opens at the next launch', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, first('v1'), last('v1'));
    caches.store(OURS, first('v2'));
    expect(await ask(caches, 'v1')).toBe('own'); // the download goes on, or it broke off
    caches.store(OURS, last('v2'));
    expect(await ask(caches, 'v1')).toBe('other');
    expect(await ask(caches, 'v2')).toBe('own');
  });

  it('no complete version when the download did not get to its end', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, first('v1'));
    expect(await ask(caches, 'v1')).toBe('none');
  });

  /** They were deleted during the download, and it went on. */
  it('no complete version when the files stored first are missing', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, first('v1'), last('v2'));
    expect(await ask(caches, 'v1')).toBe('none');
    expect(await ask(caches, 'v2')).toBe('none');
  });
});
