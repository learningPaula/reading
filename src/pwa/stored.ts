import { VERSION_FILE } from '../config/precache';

/**
 * What Cache Storage has. The version that was stored last counts, because it opens at the next
 * launch: it is the one of this page (`own`), another one (`other`), or not complete (`none`).
 */
export type Stored = 'own' | 'other' | 'none';

/** `scope`: the address of the app; `bundle`: the address of the script that is running here. */
export async function whatIsStored(
  caches: CacheStorage,
  scope: string,
  bundle: string,
): Promise<Stored> {
  // Workbox ends the name of its cache with the scope. Other pages of the address have their own.
  const name = (await caches.keys()).find((name) => name.endsWith(scope));
  if (name === undefined) return 'none';
  const cache = await caches.open(name);
  // In the order of storing; the addresses end with a revision. The files of an old version stay
  // until the new one becomes active.
  const versions = await cache.matchAll(scope + VERSION_FILE, { ignoreSearch: true });
  const newest = await versions.at(-1)?.text();
  if (newest === undefined) return 'none';
  const address = new URL(newest, scope).href;
  if (!(await cache.match(address))) return 'none';
  return address === bundle ? 'own' : 'other';
}
