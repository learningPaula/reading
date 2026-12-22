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

/** Whose files Cache Storage has: this page's version, only another one, or no complete version. */
export type Stored = 'own' | 'other' | 'none';

export interface UpdateOptions {
  /** sw.js under the base path: a name that never changes (CLAUDE.md). */
  url: string;
  scope: string;
  whatIsStored: () => Promise<Stored>;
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

/** The browser installs nothing when it is asked to register the address of this worker. */
const newestOf = (registration: ServiceWorkerRegistration | undefined) =>
  registration?.installing ?? registration?.waiting ?? registration?.active;

/** Tells a stored worker not to wait. The open pages stay as they are, only their worker changes. */
const takeOver = (worker: ServiceWorker) => worker.postMessage({ type: 'SKIP_WAITING' });

/**
 * The app's service worker in "prompt" mode: a new version is downloaded in the background and
 * waits. It takes over when the parent installs it, or on its own at the next launch once every
 * window of the app has been closed – never while the app is running.
 *
 * The state is read from the registration and from Cache Storage. workbox-window remembers events
 * instead and stops listening after the first update it saw in a long-open page, so a download
 * that broke off was followed by "no new version" for ever.
 *
 * The worker can outlive its files. Other pages share the app's origin (docs/HOSTING.md), and a
 * service worker of theirs may delete every cache but its own, which is a common snippet. Our
 * worker then asks the network for everything, for ever: the app no longer opens offline. So the
 * files are stored once more by a worker from the other address, and that one does not wait: the
 * running worker has nothing left to serve.
 */
export function createUpdates(
  container: ServiceWorkerContainer | undefined,
  { url, scope, whatIsStored, reload, isOnline }: UpdateOptions,
): Updates {
  const listeners = new Set<() => void>();
  const watched = new WeakSet<ServiceWorker>();
  let registration: ServiceWorkerRegistration | null = null;
  /** What the last check said, for the time when no new version is there. */
  let checked: Exclude<UpdateState, 'downloading' | 'ready'> = 'unknown';
  /** `other`: a new version already has the worker, and this page is an old one. */
  let stored: Stored = 'own';
  let applying = false;
  let reloaded = false;
  let snapshot = read();

  const address = (again: boolean) => (again ? url + AGAIN : url);

  function isInstalled(): boolean {
    return Boolean(registration?.active ?? container?.controller);
  }

  function filesLost(): boolean {
    return isInstalled() && stored === 'none';
  }

  /** From the address of the active worker. Without an active one it is the first version. */
  function isUpdate(worker: ServiceWorker | null | undefined): boolean {
    const active = registration?.active;
    return Boolean(active && worker) && isAgain(worker) === isAgain(active);
  }

  /** From the other address: stored to bring lost files back, not to bring a new version. */
  function isCopy(worker: ServiceWorker): boolean {
    const active = registration?.active;
    return Boolean(active) && isAgain(worker) !== isAgain(active);
  }

  function read(): UpdateSnapshot {
    const offlineReady = isInstalled() && stored !== 'none';
    let update: UpdateState = checked;
    // a version whose files are gone is not there any more
    if (offlineReady && (stored === 'other' || isUpdate(registration?.waiting))) update = 'ready';
    else if (isUpdate(registration?.installing)) update = 'downloading';
    return { offlineReady, update };
  }

  function refresh(): void {
    const next = read();
    if (next.update === snapshot.update && next.offlineReady === snapshot.offlineReady) return;
    snapshot = next;
    for (const listener of listeners) listener();
  }

  async function lookForFiles(): Promise<void> {
    // a cache that cannot be asked is not an empty one
    stored = await whatIsStored().catch(() => stored);
    refresh();
  }

  /** A stored worker waits for the parent, unless the files of the running one are gone. */
  function admit(worker: ServiceWorker): void {
    if (filesLost() || isCopy(worker)) takeOver(worker);
  }

  function watch(worker: ServiceWorker | null): void {
    if (worker === null || watched.has(worker)) return;
    watched.add(worker);
    let complete = worker.state !== 'installing';
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') {
        complete = true;
        admit(worker);
      }
      // only now are the files of older versions gone (at `controllerchange` they are still there)
      if (worker.state === 'activated') void lookForFiles();
      if (worker.state === 'redundant' && !complete) checked = 'failed';
      refresh();
    });
  }

  async function register(sw: ServiceWorkerContainer): Promise<ServiceWorkerRegistration> {
    // The object the page has can be dead: the browser forgets a registration whose first download
    // broke off, and another page may unregister "all service workers". Registering again starts
    // the download, joins the one that is running, or brings the old registration back.
    const known = await sw.getRegistration(scope);
    if (registration?.active && known === registration) return registration;
    const found = await sw.register(address(isAgain(newestOf(known) ?? sw.controller)), { scope });
    if (found !== registration) {
      registration = found;
      found.addEventListener('updatefound', () => {
        watch(found.installing);
        refresh();
      });
    }
    watch(found.installing);
    // stored while no page was there to admit it
    if (found.waiting) admit(found.waiting);
    return found;
  }

  async function check(): Promise<void> {
    if (!container) return;
    // at once, for the panel: the server's answer may have to wait for a running download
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
      // The answer comes when the running download is over, and before the one that it starts can
      // break off: it is always the newest news.
      await found.update();
      checked = 'upToDate';
      refresh();
      // again, because that download may have brought the files
      await lookForFiles();
      // From the other address, so that only what is missing is downloaded. No page is reloaded, and
      // the child can go on playing. A new version brings all files itself.
      if (filesLost() && !found.installing) {
        await container.register(address(!isAgain(newestOf(found))), { scope });
      }
    } catch {
      checked = 'failed';
      refresh();
      return looked;
    }
  }

  function reloadOnce(): void {
    if (reloaded) return;
    reloaded = true;
    reload();
  }

  container?.addEventListener('controllerchange', () => {
    if (applying) reloadOnce();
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
      if (filesLost()) await check();
    },
    check,
    apply() {
      const waiting = registration?.waiting;
      if (!waiting) {
        // it already has the worker: a reload brings the newest stored version
        reloadOnce();
        return;
      }
      applying = true;
      // An uncontrolled page (opened with a forced reload) may get no `controllerchange`.
      waiting.addEventListener('statechange', () => {
        if (waiting.state === 'activated') reloadOnce();
      });
      takeOver(waiting);
      // The page may still see a worker that is gone (iPadOS ended WebKit's network process while
      // the app was in the background): no event comes, but the reload opens the new version.
      setTimeout(reloadOnce, TAKEOVER_LIMIT_MS);
    },
  };
}
