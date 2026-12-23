import { VERSION_FILE } from '../config/precache';

/**
 * What Cache Storage has. The newest version whose download came to its end counts, because it opens
 * at the next launch: it is the one of this page (`own`), a newer one (`other`), or some of its files
 * are gone, or there is none (`none`).
 */
export type Stored = 'own' | 'other' | 'none';

/**
 * By the name that Workbox gives it. (After iPadOS ended WebKit's network process, the list of all
 * caches can stay empty in a page that saw it empty before.)
 */
const openCache = (caches: CacheStorage, scope: string) =>
  caches.open(`workbox-precache-v2-${scope}`);

/** `scope`: the address of the app; `built`: when the version that is running here was built. */
export async function whatIsStored(
  caches: CacheStorage,
  scope: string,
  built: string,
): Promise<Stored> {
  const cache = await openCache(caches, scope);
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

/**
 * What the worker of a version does when it becomes active. `own`: the files of that version. The
 * others are no longer needed, unless `newerComes`: a newer version is being stored or waits. Its
 * files are not on the list either. It would be installed without them, and the app would not open
 * offline. (What is left behind goes when that version becomes active.)
 */
export async function deleteOthers(
  cache: Cache,
  own: ReadonlySet<string>,
  newerComes: () => boolean,
): Promise<void> {
  for (const file of await cache.keys()) {
    if (newerComes()) return;
    if (!own.has(file.url)) await cache.delete(file);
  }
}

/**
 * Before lost files are stored again: the last file of a version may be left, and with the first
 * ones of the new download it would pass for all of them.
 */
export async function forgetVersions(caches: CacheStorage, scope: string): Promise<void> {
  const cache = await openCache(caches, scope);
  await cache.delete(scope + VERSION_FILE, { ignoreSearch: true });
}
