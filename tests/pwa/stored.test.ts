import { describe, expect, it } from 'vitest';
import { precacheList } from '../../src/config/precache';
import { deleteOthers, forgetVersions, whatIsStored } from '../../src/pwa/stored';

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
    const find = (wanted?: string, { ignoreSearch = false } = {}) =>
      (this.caches.get(name) ?? [])
        .filter((url) => !wanted || (ignoreSearch ? url.split('?')[0] : url) === wanted)
        .map((url) => ({ url }));
    return Promise.resolve({
      match: (address: string) => Promise.resolve(find(address)[0]),
      keys: (address?: string, options?: { ignoreSearch: boolean }) =>
        Promise.resolve(find(address, options)),
      delete: (file: string | { url: string }, options?: { ignoreSearch: boolean }) => {
        const address = typeof file === 'string' ? file : file.url;
        const gone = find(address, options).map(({ url }) => url);
        const left = (this.caches.get(name) ?? []).filter((url) => !gone.includes(url));
        this.caches.set(name, left);
        return Promise.resolve(gone.length > 0);
      },
    });
  };
}

/** When version v1, v2… was built. */
const built = (version: string) => `2026-12-22T1${version.slice(1)}:00:00.000Z`;

/** Its files in the order of storing, with the addresses that Workbox gives to them. */
function files(version: string): string[] {
  const urls = ['sowa.mp3', 'index.html', 'version.txt', `assets/index-${version}.js`];
  return precacheList(
    urls.map((url) => ({ url, revision: url.endsWith('.js') ? null : version })),
    { time: built(version), pageIntegrity: '' },
  ).map(({ url, revision }) => {
    const address = new URL(url, SCOPE);
    if (revision !== null) address.searchParams.set('__WB_REVISION__', revision);
    return address.href;
  });
}

const ask = (caches: FakeCaches, version: string) =>
  whatIsStored(caches as unknown as CacheStorage, SCOPE, built(version));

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

  it('a newer version: this page is an old one', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, ...files('v2'));
    expect(await ask(caches, 'v1')).toBe('other');
  });

  /** Its worker has no files, so this page came from the server. */
  it('nothing for a page that is newer than every stored version', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, ...files('v1'), ...files('v2'));
    expect(await ask(caches, 'v3')).toBe('none');
    caches.store(OURS, ...files('v3').slice(0, -1));
    expect(await ask(caches, 'v3')).toBe('none'); // the download goes on
    caches.store(OURS, ...files('v3').slice(-1));
    expect(await ask(caches, 'v3')).toBe('own');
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

/** A version becomes active, and its worker cleans up. */
describe('deleteOthers', () => {
  const cleanUp = async (caches: FakeCaches, version: string, newerComes = () => false) =>
    deleteOthers(
      (await caches.open(OURS)) as unknown as Cache,
      new Set(files(version)),
      newerComes,
    );

  it('deletes the files of older versions and nothing else', async () => {
    const caches = new FakeCaches();
    caches.store('other-page-v1', ...files('v1'));
    caches.store(OURS, ...files('v1'), ...files('v2'));
    await cleanUp(caches, 'v2');
    const left = (await (await caches.open(OURS)).keys()).map(({ url }) => url);
    expect(left).toEqual(files('v2'));
    expect(await (await caches.open('other-page-v1')).keys()).toHaveLength(files('v1').length);
  });

  /** Chromium begins to look for the next version before the worker that takes over cleans up. */
  it('leaves everything as it is while a newer version is being stored or waits', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, ...files('v1'), ...files('v2'));
    await cleanUp(caches, 'v1', () => true);
    expect(await ask(caches, 'v1')).toBe('other');
    expect(await ask(caches, 'v2')).toBe('own');
  });

  it('stops as soon as a newer version comes', async () => {
    const caches = new FakeCaches();
    caches.store(OURS, ...files('v1'), ...files('v2'));
    let asked = 0;
    await cleanUp(caches, 'v2', () => ++asked > 2);
    const left = (await (await caches.open(OURS)).keys()).map(({ url }) => url);
    expect(left).toEqual([...files('v1').slice(2), ...files('v2')]);
  });
});

/** Someone deleted all files but the last ones, and the app stores them again. */
describe('forgetVersions', () => {
  it('the last file that was left does not make the new download complete before its end', async () => {
    const caches = new FakeCaches();
    const [first = '', ...rest] = files('v1');
    caches.store(OURS, ...rest.slice(-1));
    caches.store('other-page-v1', ...files('v2'));
    await forgetVersions(caches as unknown as CacheStorage, SCOPE);
    caches.store(OURS, first);
    expect(await ask(caches, 'v1')).toBe('none');
    caches.store(OURS, ...rest);
    expect(await ask(caches, 'v1')).toBe('own');
  });
});
