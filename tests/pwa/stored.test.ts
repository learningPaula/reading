import { describe, expect, it } from 'vitest';
import { precacheList } from '../../src/config/precache';
import { whatIsStored } from '../../src/pwa/stored';

const SCOPE = 'https://example.org/reading/';
const OURS = `workbox-precache-v2-${SCOPE}`;

/** Cache Storage with the addresses only. */
class FakeCaches {
  private readonly caches = new Map<string, string[]>();

  store(name: string, ...addresses: string[]): void {
    this.caches.set(name, [...(this.caches.get(name) ?? []), ...addresses]);
  }

  /** As in WebKit after its network process has ended: not a word about the caches there are. */
  keys = () => Promise.resolve([]);

  open = (name: string) => {
    const find = (wanted: string, { ignoreSearch = false } = {}) =>
      (this.caches.get(name) ?? [])
        .filter((address) => (ignoreSearch ? address.split('?')[0] : address) === wanted)
        .map((url) => ({ url }));
    return Promise.resolve({
      match: (address: string) => Promise.resolve(find(address)[0]),
      keys: (address: string, options?: { ignoreSearch: boolean }) =>
        Promise.resolve(find(address, options)),
    });
  };
}

/** Version v1, v2… in the order of storing, with the addresses that Workbox gives to the files. */
function files(version: string): string[] {
  const urls = ['sowa.mp3', 'index.html', 'version.txt', `assets/index-${version}.js`];
  return precacheList(
    urls.map((url) => ({ url, revision: url.endsWith('.js') ? null : version })),
    { time: `2026-12-22T1${version.slice(1)}:00:00.000Z`, pageIntegrity: '' },
  ).map(({ url, revision }) => {
    const address = new URL(url, SCOPE);
    if (revision !== null) address.searchParams.set('__WB_REVISION__', revision);
    return address.href;
  });
}

const ask = (caches: FakeCaches, version: string) =>
  whatIsStored(caches as unknown as CacheStorage, SCOPE, `${SCOPE}assets/index-${version}.js`);

describe('whatIsStored', () => {
  it('nothing on the first visit, and nothing when every cache was deleted', async () => {
    expect(await ask(new FakeCaches(), 'v1')).toBe('none');
  });

  it('the version of this page, whatever other pages of the address store', async () => {
    const caches = new FakeCaches();
    caches.store('other-page-v1', ...files('v2'));
    caches.store(OURS, ...files('v1'));
    expect(await ask(caches, 'v1')).toBe('own');
  });

  it('another version: this page is an old one, or it came from the server', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, ...files('v2'));
    expect(await ask(caches, 'v1')).toBe('other');
  });

  it('of two versions the newest one, because it opens at the next launch', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, ...files('v1'), ...files('v2').slice(0, -1));
    expect(await ask(caches, 'v1')).toBe('own'); // the download goes on, or it broke off
    caches.store(OURS, ...files('v2').slice(-1));
    expect(await ask(caches, 'v1')).toBe('other');
    expect(await ask(caches, 'v2')).toBe('own');
  });

  /** So does WebKit after a restart of the tablet between two versions. */
  it('of two versions the newest one, also when the cache lists it first', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, ...files('v2'), ...files('v1'));
    expect(await ask(caches, 'v1')).toBe('other');
    expect(await ask(caches, 'v2')).toBe('own');
  });

  it('no complete version when the download did not get to its end', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, ...files('v1').slice(0, -1));
    expect(await ask(caches, 'v1')).toBe('none');
  });

  /** They were deleted during the download, and it went on. */
  it('no complete version when the files stored first are missing', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, ...files('v1').slice(1));
    expect(await ask(caches, 'v1')).toBe('none');
    expect(await ask(caches, 'v2')).toBe('none');
  });
});
