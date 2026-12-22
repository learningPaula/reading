/**
 * - `unknown`: not checked yet (or no service workers here);
 * - `offline`: the tablet has no network, so nothing was asked;
 * - `failed`: the check or the download broke off; the next check starts it again;
 * - `ready`: a new version is stored and waits for the parent (SPEC §9).
 */
export type UpdateState =
  'unknown' | 'checking' | 'upToDate' | 'offline' | 'failed' | 'downloading' | 'ready';

export interface UpdateSnapshot {
  /** All files of the app are stored: it opens and runs without a network. */
  offlineReady: boolean;
  update: UpdateState;
}

export interface Updates {
  /** The same object until something changes (useSyncExternalStore). */
  readonly getSnapshot: () => UpdateSnapshot;
  readonly subscribe: (listener: () => void) => () => void;
  /** Registers the service worker; once, at the app's start. */
  readonly start: () => Promise<void>;
  /** Asks the server for a new version; the answer is the snapshot. */
  readonly check: () => Promise<void>;
  /** The parent installs the new version: this page reloads, once. */
  readonly apply: () => void;
}

export interface UpdateOptions {
  /** sw.js under the base path: a name that never changes (CLAUDE.md). */
  url: string;
  scope: string;
  /** Whether the app's files are in Cache Storage. */
  isStored: () => Promise<boolean>;
  reload: () => void;
  isOnline: () => boolean;
}

/** The new version takes over in a fraction of a second; after this time the page asks no more. */
export const TAKEOVER_LIMIT_MS = 3000;

/**
 * The second address of the same sw.js (the server ignores the query). A browser never installs a
 * worker twice, but one from another address is a new worker to it.
 */
const AGAIN = '?again';
const isAgain = (worker: ServiceWorker | null | undefined) =>
  worker?.scriptURL.endsWith(AGAIN) ?? false;

/**
 * The app's service worker in "prompt" mode: a new version is downloaded in the background and
 * waits. It takes over when the parent installs it, or on its own at the next launch once every
 * window of the app has been closed – never while the app is running.
 *
 * The state is read from the registration itself. workbox-window remembers events instead and stops
 * listening after the first update it saw in a long-open page, so a download that broke off was
 * followed by "no new version" for ever.
 *
 * The worker can outlive its files. Other pages share the app's origin (docs/HOSTING.md), and a
 * service worker of theirs may delete every cache but its own, which is a common snippet. Our
 * worker then asks the network for everything, for ever: the app no longer opens offline.
 */
export function createUpdates(
  container: ServiceWorkerContainer | undefined,
  { url, scope, isStored, reload, isOnline }: UpdateOptions,
): Updates {
  const listeners = new Set<() => void>();
  const watched = new WeakSet<ServiceWorker>();
  let registration: ServiceWorkerRegistration | null = null;
  let controller = container?.controller ?? null;
  /** What the last check said, for the time when the registration has nothing new. */
  let checked: Exclude<UpdateState, 'downloading' | 'ready'> = 'unknown';
  /** Another window installed an update: this page is an old version under a new worker. */
  let outdated = false;
  /** The app is installed, but its files are gone. */
  let filesLost = false;
  let applying = false;
  let reloaded = false;
  let snapshot = read();

  function isInstalled(): boolean {
    return Boolean(registration?.active) || controller !== null;
  }

  function read(): UpdateSnapshot {
    const active = registration?.active ?? null;
    // Without an active worker this is the first version, no update. One from the other address
    // is the running version, stored again (or a newer one, which then waits for the next launch).
    const isUpdate = (worker: ServiceWorker | null | undefined) =>
      active !== null && Boolean(worker) && isAgain(worker) === isAgain(active);
    let update: UpdateState = checked;
    if (outdated || isUpdate(registration?.waiting)) update = 'ready';
    else if (isUpdate(registration?.installing)) update = 'downloading';
    return { offlineReady: isInstalled() && !filesLost, update };
  }

  function refresh(): void {
    const next = read();
    if (next.update === snapshot.update && next.offlineReady === snapshot.offlineReady) return;
    snapshot = next;
    for (const listener of listeners) listener();
  }

  function watch(worker: ServiceWorker | null): void {
    if (worker === null || watched.has(worker)) return;
    watched.add(worker);
    let stored = worker.state !== 'installing';
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') {
        stored = true;
        filesLost = false;
      }
      if (worker.state === 'redundant' && !stored) checked = 'failed';
      refresh();
    });
  }

  async function register(sw: ServiceWorkerContainer): Promise<ServiceWorkerRegistration> {
    // The browser forgets a registration whose first download broke off, and the object the page
    // still has is dead. Registering again starts the download, or joins the one that is running.
    if (registration?.active) return registration;
    // the address this tablet has: the browser would install the app once more from the other one
    const found = await sw.register(isAgain(sw.controller) ? url + AGAIN : url, { scope });
    if (found !== registration) {
      registration = found;
      found.addEventListener('updatefound', () => {
        watch(found.installing);
        refresh();
      });
    }
    watch(found.installing);
    return found;
  }

  async function lookForFiles(): Promise<void> {
    if (!isInstalled()) return;
    // a cache that cannot be asked is not an empty one
    filesLost = !(await isStored().catch(() => true));
    refresh();
  }

  /**
   * Stores what is missing, in the cache that the running worker reads too: nothing has to be
   * reloaded, and the child can go on playing. The new worker takes over at the next launch.
   */
  async function storeAgain(
    sw: ServiceWorkerContainer,
    { active, waiting }: ServiceWorkerRegistration,
  ): Promise<void> {
    await sw.register(isAgain(waiting ?? active) ? url : url + AGAIN, { scope });
  }

  async function check(): Promise<void> {
    if (!container) return;
    const looked = lookForFiles();
    if (!isOnline()) {
      checked = 'offline';
      refresh();
      return looked;
    }
    checked = 'checking';
    refresh();
    try {
      const found = await register(container);
      await found.update();
      // unless a download has already broken off meanwhile
      if (checked === 'checking') checked = 'upToDate';
      refresh();
      await looked;
      // a new version brings all files itself
      if (filesLost && !found.installing) await storeAgain(container, found);
    } catch {
      checked = 'failed';
    }
    refresh();
    return looked;
  }

  function reloadOnce(): void {
    if (reloaded) return;
    reloaded = true;
    reload();
  }

  container?.addEventListener('controllerchange', () => {
    // the first worker takes over the page it was installed from: the same version
    if (controller !== null) outdated = true;
    controller = container.controller;
    if (applying) reloadOnce();
    refresh();
  });

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async start() {
      if (!container) return;
      // at once: during a download the browser answers a registration only when it is over
      const looked = lookForFiles();
      try {
        await register(container);
      } catch {
        checked = 'failed';
      }
      refresh();
      await looked;
      if (filesLost) await check();
    },
    check,
    apply() {
      const waiting = registration?.waiting;
      if (!waiting) {
        // installed in another window: a reload brings the newest stored version
        reloadOnce();
        return;
      }
      applying = true;
      // An uncontrolled page (opened with a forced reload) may get no `controllerchange`.
      waiting.addEventListener('statechange', () => {
        if (waiting.state === 'activated') reloadOnce();
      });
      waiting.postMessage({ type: 'SKIP_WAITING' });
      // The page may still see a worker that is gone (iPadOS ended WebKit's network process while
      // the app was in the background): no event comes, but the reload opens the new version.
      setTimeout(reloadOnce, TAKEOVER_LIMIT_MS);
    },
  };
}
