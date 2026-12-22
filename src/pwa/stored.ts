import { VERSION_FILE } from '../config/precache';

/**
 * What Cache Storage has. The newest version whose download came to its end counts, because it opens
 * at the next launch: it is the one of this page (`own`), a newer one (`other`), or some of its files
 * are gone, or there is none (`none`).
 */
export type Stored = 'own' | 'other' | 'none';

/** `scope`: the address of the app; `built`: when the version that is running here was built. */
export async function whatIsStored(
  caches: CacheStorage,
  scope: string,
  built: string,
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
  const [time = '', bundle] = newest?.split(' ') ?? [];
  // A page that is newer than all of them came from the server, because its worker has no files. The
  // older ones are only left over, and they never open again.
  if (!bundle || time < built) return 'none';
  if (!(await cache.match(new URL(bundle, scope).href))) return 'none';
  return time === built ? 'own' : 'other';
}
