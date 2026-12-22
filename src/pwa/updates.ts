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
  reload: () => void;
  isOnline: () => boolean;
}

/**
 * The app's service worker in "prompt" mode: a new version is downloaded in the background and
 * waits. It takes over when the parent installs it, or on its own at the next launch once every
 * window of the app has been closed – never while the app is running.
 *
 * The state is read from the registration itself. workbox-window remembers events instead and stops
 * listening after the first update it saw in a long-open page, so a download that broke off was
 * followed by "no new version" for ever.
 */
export function createUpdates(
  container: ServiceWorkerContainer | undefined,
  { url, scope, reload, isOnline }: UpdateOptions,
): Updates {
  const listeners = new Set<() => void>();
  const watched = new WeakSet<ServiceWorker>();
  let registration: ServiceWorkerRegistration | null = null;
  let controller = container?.controller ?? null;
  /** What the last check said, for the time when the registration has nothing new. */
  let checked: Exclude<UpdateState, 'downloading' | 'ready'> = 'unknown';
  /** Another window installed an update: this page is an old version under a new worker. */
  let outdated = false;
  let applying = false;
  let reloaded = false;
  let snapshot = read();

  function read(): UpdateSnapshot {
    const active = registration?.active ?? null;
    let update: UpdateState = checked;
    // without an active worker this is the first version, no update
    if (outdated || (active && registration?.waiting)) update = 'ready';
    else if (active && registration?.installing) update = 'downloading';
    return { offlineReady: active !== null || controller !== null, update };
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
      if (worker.state === 'installed') stored = true;
      if (worker.state === 'redundant' && !stored) checked = 'failed';
      refresh();
    });
  }

  async function register(sw: ServiceWorkerContainer): Promise<ServiceWorkerRegistration> {
    if (registration) return registration;
    const found = await sw.register(url, { scope });
    registration = found;
    found.addEventListener('updatefound', () => {
      watch(found.installing);
      refresh();
    });
    watch(found.installing);
    return found;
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
      try {
        await register(container);
      } catch {
        checked = 'failed';
      }
      refresh();
    },
    async check() {
      if (!container) return;
      if (!isOnline()) {
        checked = 'offline';
        refresh();
        return;
      }
      checked = 'checking';
      refresh();
      try {
        await (await register(container)).update();
        // unless a download has already broken off meanwhile
        if (checked === 'checking') checked = 'upToDate';
      } catch {
        checked = 'failed';
      }
      refresh();
    },
    apply() {
      const waiting = registration?.waiting;
      if (!waiting) {
        // installed in another window, or gone: a reload brings the newest stored version
        reloadOnce();
        return;
      }
      applying = true;
      // An uncontrolled page (opened with a forced reload) may get no `controllerchange`.
      waiting.addEventListener('statechange', () => {
        if (waiting.state === 'activated') reloadOnce();
      });
      waiting.postMessage({ type: 'SKIP_WAITING' });
    },
  };
}
