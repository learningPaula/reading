import { VERSION_FILE } from '../config/precache';

/**
 * What Cache Storage has. The newest version whose download came to its end counts, because it opens
 * at the next launch: it is the one of this page (`own`), another one (`other`), or some of its files
 * are gone, or there is none (`none`).
 */
export type Stored = 'own' | 'other' | 'none';

/** `scope`: the address of the app; `bundle`: the address of the script that is running here. */
export async function whatIsStored(
  caches: CacheStorage,
  scope: string,
  bundle: string,
): Promise<Stored> {
  // By the name that Workbox gives it. (After iPadOS ended WebKit's network process, the list of all
  // caches can stay empty in a page that saw it empty before.)
  const cache = await caches.open(`workbox-precache-v2-${scope}`);
  // An old version stays until the new one becomes active, on an iPad sometimes longer. The order in
  // the cache does not tell which is which: WebKit's follows a clock that a restart of the tablet
  // sets back.
  const files = await cache.keys(scope + VERSION_FILE, { ignoreSearch: true });
  const newest = files
    .map(({ url }) => new URL(url).searchParams.get('__WB_REVISION__') ?? '')
    .sort()
    .at(-1);
  const name = newest?.split(' ')[1];
  if (!name) return 'none';
  const address = new URL(name, scope).href;
  if (!(await cache.match(address))) return 'none';
  return address === bundle ? 'own' : 'other';
}
