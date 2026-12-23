import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Stored } from '../../src/pwa/stored';
import { createUpdates, TAKEOVER_LIMIT_MS } from '../../src/pwa/updates';
import { FakeContainer } from './fakeServiceWorker';

/** Lets every answer of the browser arrive. No timers: some tests have fake ones. */
async function settled() {
  for (let turn = 0; turn < 60; turn++) await Promise.resolve();
}

/** The app is opened; the page runs the version that opens now. */
async function launch(
  container: FakeContainer | undefined,
  { online = true, whatIsStored }: { online?: boolean; whatIsStored?: () => Promise<Stored> } = {},
) {
  const version = container?.opens ?? 'v1';
  const reload = vi.fn();
  /** After how many registrations the page forgot what is left of its files. */
  const forgot: (number | undefined)[] = [];
  const updates = createUpdates(container as unknown as ServiceWorkerContainer | undefined, {
    url: '/reading/sw.js',
    scope: '/reading/',
    whatIsStored:
      whatIsStored ?? (() => container?.whatIsStored(version) ?? Promise.resolve('none')),
    forgetVersions: () => {
      forgot.push(container?.registrations.length);
      return Promise.reject(new Error('a cache that cannot be asked')); // changes nothing
    },
    reload,
    isOnline: () => online,
  });
  const seen: string[] = [];
  updates.subscribe(() => seen.push(updates.getSnapshot().update));
  const started = updates.start();
  // a cache or a browser that never answers would hold the test up
  await Promise.race([started, settled()]);
  return {
    updates,
    reload,
    seen,
    forgot,
    snapshot: () => updates.getSnapshot(),
    state: () => updates.getSnapshot().update,
    offlineReady: () => updates.getSnapshot().offlineReady,
    goOffline: () => (online = false),
    goOnline: () => (online = true),
  };
}

/** Starts a check. During a download the browser answers it only when that is over. */
async function ask(app: Awaited<ReturnType<typeof launch>>) {
  void app.updates.check();
  await settled();
}

/** The running download ends. */
async function download(container: FakeContainer, ok = true) {
  container.registration.finishDownload(ok);
  await settled();
}

const addresses = (container: FakeContainer) => container.registrations.map(({ url }) => url);
const FIRST = /\/sw\.js$/;
const AGAIN = /\/sw\.js\?again$/;

describe('the first visit', () => {
  it('stores the app and puts the open page under it: no reopening is needed', async () => {
    const container = new FakeContainer();
    const app = await launch(container);
    expect(container.registrations).toEqual([{ url: '/reading/sw.js', scope: '/reading/' }]);
    // the first version is no update: nothing to announce, nothing to install, nothing reloads
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'unknown' });
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });
    expect(new Set(app.seen)).toEqual(new Set(['unknown']));
    await app.updates.check();
    expect(app.state()).toBe('upToDate');
    expect(app.reload).not.toHaveBeenCalled();
  });

  it('a version released while that page is still open waits for the parent', async () => {
    const container = new FakeContainer();
    const app = await launch(container);
    await download(container);
    container.registration.server = 'v2';
    await app.updates.check();
    await download(container);
    expect(app.state()).toBe('ready');
    expect(container.controller?.version).toBe('v1');
    app.updates.apply();
    expect(container.controller?.version).toBe('v2');
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  it('a page opened during the download hears of its end, and has nothing to repair', async () => {
    const container = new FakeContainer();
    await launch(container); // this page is closed again, and the download goes on
    const { register } = container;
    container.register = async (...request) => {
      await settled(); // the browser answers when the download is over
      container.registration.finishDownload();
      return register(...request);
    };
    const app = await launch(container);
    expect(app.offlineReady()).toBe(false);
    await settled();
    await settled();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });
    expect(container.registration.updates).toBe(0);
  });

  it('files of an old version without its worker are no "new version"', async () => {
    const container = new FakeContainer(); // another page unregistered it while the app was closed
    container.files.add('v1');
    container.registration.server = 'v2';
    const app = await launch(container);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'unknown' });
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });
    expect(app.seen).not.toContain('ready');
  });

  /** This page came from the browser's HTTP cache. Without a network a reload would find nothing. */
  it('nor are the files of a newer one, as long as there is no worker', async () => {
    const container = new FakeContainer();
    container.files.add('v2');
    const app = await launch(container);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'unknown' });
  });

  it('without a network: the next check registers the app', async () => {
    const container = new FakeContainer();
    container.registration.server = null;
    const app = await launch(container);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'failed' });
    container.registration.server = 'v1';
    await ask(app);
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
  });

  it('a download that broke off is started again by the next check, however often', async () => {
    const container = new FakeContainer();
    const app = await launch(container);
    for (let attempt = 0; attempt < 2; attempt++) {
      await download(container, false);
      expect(app.snapshot()).toEqual({ offlineReady: false, update: 'failed' });
      await ask(app);
    }
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    // and from then on it is an app like any other
    container.registration.server = 'v2';
    await app.updates.check();
    await download(container);
    expect(app.state()).toBe('ready');
    expect(app.reload).not.toHaveBeenCalled();
  });
});

describe('an update', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is found, downloaded and installed when the parent asks, with one reload', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });
    container.registration.server = 'v2';
    const checked = app.updates.check();
    expect(app.state()).toBe('checking');
    await checked;
    expect(app.state()).toBe('downloading');
    app.seen.length = 0;
    await download(container);
    expect(app.seen).toEqual(['ready']); // no "brak nowej wersji" in between
    expect(container.controller?.version).toBe('v1');
    expect(app.reload).not.toHaveBeenCalled();
    app.updates.apply();
    app.updates.apply(); // a second tap before the page is gone
    expect(container.controller?.version).toBe('v2');
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  it('whose download broke off is found again by the next check, however late', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.registration.server = 'v2';
    for (let attempt = 0; attempt < 2; attempt++) {
      await app.updates.check();
      await download(container, false);
      expect(app.snapshot()).toEqual({ offlineReady: true, update: 'failed' });
    }
    await app.updates.check();
    await download(container);
    expect(app.state()).toBe('ready');
    app.updates.apply();
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  /** version.txt is stored, so it looks complete, but there is no worker that could serve it. */
  it('whose very last file did not come is downloaded to its end by the next check', async () => {
    const container = FakeContainer.installed('v1');
    container.files.add('v2');
    container.registration.server = 'v2';
    const app = await launch(container);
    await app.updates.check();
    expect(app.state()).toBe('downloading');
    await download(container);
    expect(app.state()).toBe('ready');
    app.updates.apply();
    expect(container.controller?.version).toBe('v2');
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  it('that waits since the last launch is offered at once', async () => {
    const container = FakeContainer.installed('v1');
    container.registration.server = 'v2';
    await container.registration.update();
    await download(container);
    const app = await launch(container);
    expect(app.state()).toBe('ready');
    expect(container.controller?.version).toBe('v1');
  });

  /** When a worker takes over, it deletes the files that a newer version has stored so far. */
  describe('that waits when a newer one comes out', () => {
    async function waiting() {
      const container = FakeContainer.installed('v1');
      const app = await launch(container);
      container.registration.server = 'v2';
      await app.updates.check();
      await download(container);
      expect(app.state()).toBe('ready');
      container.registration.server = 'v3';
      return { container, app };
    }

    it('is installed first, and only then the newer one is looked for', async () => {
      const { container, app } = await waiting();
      const { updates } = container.registration;
      await app.updates.check();
      expect(container.registration.updates).toBe(updates);
      expect(app.state()).toBe('ready');
      app.updates.apply();
      expect(container.controller?.version).toBe('v2');

      const reloaded = await launch(container);
      await reloaded.updates.check();
      expect(reloaded.state()).toBe('downloading');
      await download(container);
      expect(reloaded.state()).toBe('ready');
    });

    it('nor is it looked for between the tap and the reload', async () => {
      const { container, app } = await waiting();
      const { updates } = container.registration;
      app.updates.apply();
      await app.updates.check(); // the network is back, or the app is shown again
      expect(container.registration.updates).toBe(updates);
      expect(container.registration.installing).toBeNull();
    });

    it('is not offered while the browser itself downloads the newer one', async () => {
      const { container, app } = await waiting();
      for (const ok of [false, true]) {
        await container.registration.update(); // another window was opened, or a day went by
        expect(app.state()).toBe('downloading');
        await download(container, ok);
        expect(app.state()).toBe('ready'); // v2 still waits, or it is v3
        expect(container.controller?.version).toBe('v1'); // the child goes on playing
      }
      app.updates.apply();
      expect(container.controller?.version).toBe('v3');
      expect(app.reload).toHaveBeenCalledTimes(1);
    });
  });

  /** It would be installed without its files, and at the next launch the app needed a network. */
  it('is not looked for while the worker that has just taken over deletes files', async () => {
    const container = new FakeContainer();
    container.isChromium = true;
    const app = await launch(container);
    await download(container);
    expect(container.registration.active?.state).toBe('activating');
    container.registration.server = 'v2';
    await ask(app);
    expect(app.state()).toBe('checking');
    expect(container.registration.installing).toBeNull();
    container.registration.finishActivation();
    await settled();
    expect(app.state()).toBe('downloading');
    await download(container);
    expect(app.state()).toBe('ready');
    expect(container.files).toContain('v2');
  });

  it('is looked for all the same when the page hears nothing more of that worker', async () => {
    vi.useFakeTimers();
    const container = FakeContainer.installed('v1');
    container.registration.active!.state = 'activating';
    container.registration.server = 'v2';
    const app = await launch(container);
    await ask(app);
    expect(app.state()).toBe('checking');
    await vi.advanceTimersByTimeAsync(TAKEOVER_LIMIT_MS);
    expect(app.state()).toBe('downloading');
  });

  /** A page that was opened with a forced reload may get no `controllerchange`. */
  it.each(['controllerchange', 'statechange'])(
    'is installed with one reload when the page gets no `%s`',
    async (missing) => {
      const container = FakeContainer.installed('v1');
      container.registration.server = 'v2';
      await container.registration.update();
      await download(container);
      const app = await launch(container);
      const deaf = missing === 'statechange' ? container.registration.waiting : container;
      const dispatch = EventTarget.prototype.dispatchEvent;
      deaf!.dispatchEvent = (event) => event.type !== missing && dispatch.call(deaf, event);
      app.updates.apply();
      expect(app.reload).toHaveBeenCalledTimes(1);
    },
  );

  /** iPadOS ended WebKit's network process: the page still sees a waiting worker, but it is gone. */
  it('that no longer answers is installed by the reload, once', async () => {
    vi.useFakeTimers();
    for (const answers of [false, true]) {
      const container = FakeContainer.installed('v1');
      const app = await launch(container);
      container.registration.server = 'v2';
      await app.updates.check();
      await download(container);
      const { waiting } = container.registration;
      if (waiting && !answers) waiting.postMessage = () => undefined;
      app.updates.apply();
      expect(app.reload).toHaveBeenCalledTimes(answers ? 1 : 0);
      vi.advanceTimersByTime(TAKEOVER_LIMIT_MS);
      app.updates.apply();
      vi.advanceTimersByTime(10 * TAKEOVER_LIMIT_MS);
      expect(app.reload).toHaveBeenCalledTimes(1);
    }
  });

  it('that waited is still offered when the app comes back without its worker', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.registration.server = 'v2';
    await app.updates.check();
    await download(container);
    container.restarted();
    app.seen.length = 0;
    for (let hour = 0; hour < 2; hour++) await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'ready' });
    expect(app.seen).not.toContain('upToDate');
    app.updates.apply();
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  it('stored while the app was in the background is offered when it comes back', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.registration.server = 'v2';
    await app.updates.check();
    expect(app.state()).toBe('downloading');
    // the page sleeps: it sees neither the end of the download nor the end of the process
    const { registration } = container;
    registration.installing!.dispatchEvent = () => true;
    registration.finishDownload();
    container.restarted();
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'ready' });
  });

  /**
   * WebKit's network process was ended with the page open. From then on the page may get no answer
   * from Cache Storage, and a new version does not wait for it.
   */
  it('that takes over a page which can ask for no files is offered too', async () => {
    const container = FakeContainer.installed('v1');
    let deaf = false;
    const app = await launch(container, {
      whatIsStored: () =>
        deaf ? Promise.reject(new TypeError('Internal error')) : container.whatIsStored('v1'),
    });
    container.restarted();
    deaf = true;
    container.registration.server = 'v2';
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'downloading' });
    container.registration.finishDownload();
    container.registration.activate();
    await settled();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'ready' });
    await app.updates.check();
    expect(app.state()).toBe('ready');
    expect(app.reload).not.toHaveBeenCalled();
    app.updates.apply();
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  it.each([{ waitedBefore: false }, { waitedBefore: true }])(
    'installed in another window never reloads this one: the child may be playing (%o)',
    async ({ waitedBefore }) => {
      const container = FakeContainer.installed('v1');
      container.registration.server = 'v2';
      if (waitedBefore) {
        await container.registration.update();
        await download(container);
      }
      const app = await launch(container);
      if (!waitedBefore) {
        await app.updates.check();
        await download(container);
      }
      app.seen.length = 0;
      container.registration.activate();
      await settled();
      expect(app.reload).not.toHaveBeenCalled();
      expect(app.snapshot()).toEqual({ offlineReady: true, update: 'ready' }); // it still runs v1
      expect(app.seen).toEqual([]); // and the dot on the lock does not blink
      app.updates.apply();
      expect(app.reload).toHaveBeenCalledTimes(1);
    },
  );
});

/**
 * The address is shared with other pages of the account, and all of them share Cache Storage. A
 * common snippet deletes "all other caches": the worker stays, but it has no files any more.
 */
describe('files that another page of the address deleted', () => {
  it('are stored again at the launch, without a reload and without a "new version"', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    const app = await launch(container);
    // the browser installs nothing from the address it already has
    expect(addresses(container)).toEqual(['/reading/sw.js', '/reading/sw.js?again']);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'upToDate' });
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(app.seen).not.toContain('downloading');
    expect(app.seen).not.toContain('ready');
    expect(app.reload).not.toHaveBeenCalled();
    // the worker without files is gone: the one that stored them serves the open page
    expect(container.controller?.scriptURL).toMatch(AGAIN);
    expect(container.registration.waiting).toBeNull();
    // and nothing is left to do
    await app.updates.check();
    expect(container.registrations).toHaveLength(2);
  });

  /** With the first files of the new download, the last old one would pass for all of them. */
  it('are stored again after what is left of them was forgotten', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    await app.updates.check();
    expect(app.forgot).toEqual([]); // nothing is lost
    container.files.clear();
    await app.updates.check();
    expect(app.forgot).toEqual([1]);
    expect(container.registrations).toHaveLength(2);
  });

  /** The launch, the panel and the return of the network ask at the same time. */
  it('are stored again once, however many checks notice it at the same time', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.files.clear();
    await Promise.all([app.updates.check(), app.updates.check(), app.updates.check()]);
    await settled();
    // a worker from the first address would store them over again, and it could be a newer version
    expect(new Set(addresses(container).slice(1))).toEqual(new Set(['/reading/sw.js?again']));
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(container.registration.installing).toBeNull();
  });

  it('are stored again by a check: the app may stay open for days', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.files.clear();
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'upToDate' });
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
  });

  it('are stored again for a page that no worker serves (opened with a forced reload)', async () => {
    const healthy = await launch(FakeContainer.installed('v1', false));
    expect(healthy.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });

    const container = FakeContainer.installed('v1', false);
    container.files.clear();
    const app = await launch(container);
    expect(app.offlineReady()).toBe(false);
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
  });

  it('the next launch keeps the new address, and a second loss goes back to the first one', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    await launch(container);
    await download(container);

    const second = container.reopened();
    const app = await launch(second);
    expect(addresses(second)).toEqual(['/reading/sw.js?again']);
    expect(second.registration.installing).toBeNull();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });
    // an update comes from there like from anywhere else
    second.registration.server = 'v2';
    await app.updates.check();
    expect(app.state()).toBe('downloading');
    await download(second);
    expect(app.state()).toBe('ready');

    const third = second.reopened();
    third.files.clear();
    const last = await launch(third);
    expect(addresses(third)).toEqual(['/reading/sw.js?again', '/reading/sw.js']);
    await download(third);
    expect(last.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(third.controller?.scriptURL).toMatch(FIRST);
  });

  it('come back as often as they are deleted, also before the next launch', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    for (const address of [AGAIN, FIRST, AGAIN]) {
      container.files.clear();
      await app.updates.check();
      expect(app.offlineReady()).toBe(false);
      await download(container);
      expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
      expect(container.controller?.scriptURL).toMatch(address);
    }
    expect(app.seen).not.toContain('ready');
    expect(app.reload).not.toHaveBeenCalled();
  });

  it('stored again by another window are no news for this one', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    await container.register('/reading/sw.js?again');
    await download(container);
    expect(container.controller?.scriptURL).toMatch(AGAIN);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });
    expect(app.seen).not.toContain('ready');
    expect(app.reload).not.toHaveBeenCalled();
  });

  it('a version released after that is offered to the page that is still open', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    const app = await launch(container);
    await download(container);
    container.registration.server = 'v2';
    await app.updates.check();
    expect(app.state()).toBe('downloading');
    await download(container);
    expect(app.state()).toBe('ready');
    expect(container.controller?.version).toBe('v1');
    app.updates.apply();
    expect(container.controller?.version).toBe('v2');
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  it('an update that was waiting is offered again as soon as its files are back too', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.registration.server = 'v2';
    await app.updates.check();
    await download(container);
    expect(app.state()).toBe('ready');

    container.files.clear();
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'upToDate' });
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'ready' });
    await app.updates.check();
    expect(app.state()).toBe('ready'); // this page still runs v1
    expect(app.reload).not.toHaveBeenCalled();
    app.updates.apply();
    expect(app.reload).toHaveBeenCalledTimes(1);
    expect(container.controller?.version).toBe('v2');
  });

  it('come with a new version when there is one: it does not wait, but nothing is reloaded', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.registration.server = 'v2';
    container.files.clear();
    await app.updates.check();
    expect(addresses(container)).toEqual(['/reading/sw.js']);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'downloading' });
    app.seen.length = 0;
    await download(container);
    expect(container.controller?.version).toBe('v2');
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'ready' }); // it still runs v1
    expect(app.seen).toEqual(['ready']);
    expect(app.reload).not.toHaveBeenCalled();
    app.updates.apply();
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  /**
   * v2 took over while v3 was being stored, and its worker deleted the files that v3 had. Then the
   * browser was ended (Android does that), and v3 became active without its `activate` step.
   */
  it('are stored again although an older version is still complete', async () => {
    const container = FakeContainer.installed('v3');
    container.files = new Set(['v2']);
    const app = await launch(container);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'upToDate' });
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(app.seen).not.toContain('ready');
    expect([...container.files]).toEqual(['v3']);
  });

  it('no "new version" when the page has already come from the server in that version', async () => {
    const container = FakeContainer.installed('v1');
    container.registration.server = 'v2';
    container.files.clear();
    const app = await launch(container); // v2, under the worker of v1
    await download(container);
    expect(container.controller?.version).toBe('v2');
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(app.seen).not.toContain('ready');
    expect(app.reload).not.toHaveBeenCalled();
  });

  it('nor when that version was stored before the page could miss its files', async () => {
    const container = FakeContainer.installed('v1');
    container.registration.server = 'v2';
    container.files.clear();
    await container.registration.update(); // at a launch the browser looks for a new version itself
    await download(container);
    expect(container.registration.waiting?.version).toBe('v2');
    const app = await launch(container); // v2, under the worker of v1
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(app.seen).not.toContain('ready');
    // The version that waits is the one of this page, so it does not keep a newer one away.
    container.registration.server = 'v3';
    await app.updates.check();
    expect(app.state()).toBe('downloading');
  });

  /** The download takes a minute, and it goes on without a page. */
  describe.each(['v1', 'v2'])(
    'when the app is closed meanwhile and opened again (%s)',
    (server) => {
      async function closedWhileStoring() {
        const container = FakeContainer.installed('v1');
        container.registration.server = server;
        container.files.clear();
        await launch(container);
        return container.reopened();
      }

      it('the worker serves the new page, and there is no "new version"', async () => {
        const container = await closedWhileStoring();
        const running = container.registration.installing;
        const app = await launch(container);
        expect(app.offlineReady()).toBe(false);
        expect(container.registration.installing).toBe(running); // it joins the download
        await download(container);
        expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
        expect(app.seen).not.toContain('ready');
        expect(app.reload).not.toHaveBeenCalled();
        expect(container.registration.waiting).toBeNull();
      });

      it('also when the browser answers the new page only at the end of the download', async () => {
        const container = await closedWhileStoring();
        const { register } = container;
        container.register = async (...request) => {
          await settled();
          container.registration.finishDownload();
          return register(...request);
        };
        const app = await launch(container);
        expect(app.offlineReady()).toBe(false);
        await settled();
        await settled();
        expect(app.offlineReady()).toBe(true);
        expect(app.seen).not.toContain('ready');
        expect(app.reload).not.toHaveBeenCalled();
        expect(container.registration.waiting).toBeNull();
      });
    },
  );

  it('stored while no page was there, and another window is still open: no "new version"', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    await launch(container);
    const closed = container.reopened();
    await download(closed);
    const next = closed.reopened({ windowLeft: true });
    const app = await launch(next);
    expect(addresses(next)).toEqual(['/reading/sw.js?again']);
    expect(next.registration.installing).toBeNull();
    expect(next.controller?.scriptURL).toMatch(AGAIN);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });
    expect(app.seen).not.toContain('ready');
  });

  it('without a network: the panel does not claim them, and they come back with it', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    const app = await launch(container, { online: false });
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'offline' });
    expect(addresses(container)).toEqual(['/reading/sw.js']);
    app.goOnline();
    await app.updates.check();
    await download(container);
    expect(app.offlineReady()).toBe(true);
  });

  it('are noticed by a check that gets no answer', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.files.clear();
    container.registration.server = null;
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'failed' });
    app.goOffline();
    container.files.add('v1');
    await app.updates.check();
    expect(app.offlineReady()).toBe(true);
  });

  it('cannot be stored again when the network goes at that very moment: the panel says so', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.files.clear();
    container.register = () => Promise.reject(new TypeError('Failed to fetch'));
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'failed' });
  });

  it('a download that broke off is started again by the next check, however often', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    const app = await launch(container);
    for (let attempt = 0; attempt < 2; attempt++) {
      await download(container, false);
      expect(app.snapshot()).toEqual({ offlineReady: false, update: 'failed' });
      await app.updates.check();
      expect(app.state()).toBe('upToDate');
    }
    expect(app.offlineReady()).toBe(false);
    await download(container);
    expect(app.offlineReady()).toBe(true);
  });

  /** The answer comes only when that download is over: a minute on a tablet. */
  it('the panel does not claim them while the answer to a check is awaited', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.registration.server = 'v2';
    await app.updates.check();
    container.files.clear();
    await ask(app);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'downloading' });
  });

  it('a check during the download does not store them once more after it', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    const app = await launch(container);
    await ask(app);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'checking' });
    await download(container);
    expect(addresses(container)).toEqual(['/reading/sw.js', '/reading/sw.js?again']);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
  });

  /** WebKit refuses this question: it was asked about a worker that is not the newest one any more. */
  it('a check that asks a moment before the page knows of that download is no failure', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.files.clear();
    await app.updates.check();
    const { registration } = container;
    const { installing } = registration;
    registration.installing = null;
    await ask(app);
    registration.installing = installing;
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(app.seen).not.toContain('failed');
    expect(addresses(container)).toEqual(['/reading/sw.js', '/reading/sw.js?again']);
  });

  /** Chromium answers this check at once, and the download seemed to be a dead one. */
  it.each([true, false])(
    'a check during an update does not store them once more either (Chromium: %o)',
    async (isChromium) => {
      const container = FakeContainer.installed('v1');
      container.isChromium = isChromium;
      container.files.clear();
      container.registration.server = 'v2';
      const app = await launch(container);
      await ask(app);
      expect(app.snapshot()).toEqual({ offlineReady: false, update: 'downloading' });
      await download(container);
      expect(new Set(addresses(container))).toEqual(new Set(['/reading/sw.js']));
      expect(container.registration.installing).toBeNull();
      expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    },
  );

  /** Chromium answers that check only after the failure, without asking the server again. */
  it.each([true, false])(
    'a check during an update that breaks off starts it again too (Chromium: %o)',
    async (isChromium) => {
      const container = FakeContainer.installed('v1');
      container.isChromium = isChromium;
      const app = await launch(container);
      container.registration.server = 'v2';
      await app.updates.check();
      await ask(app);
      expect(app.state()).toBe('downloading');
      await download(container, false);
      expect(app.state()).toBe('downloading');
      expect(app.seen).not.toContain('upToDate');
      await download(container);
      expect(app.state()).toBe('ready');
    },
  );

  it('a check during a download that breaks off starts it again and forgets the failure', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    const app = await launch(container);
    await ask(app);
    await download(container, false);
    expect(app.seen.slice(-2)).toEqual(['failed', 'upToDate']);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'upToDate' });
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
  });

  /** Another common snippet: "remove all service workers and caches", while the app is open. */
  it.each([{ comesBack: true }, { comesBack: false }])(
    'come back although the worker was unregistered too (%o)',
    async (browser) => {
      const container = FakeContainer.installed('v1');
      const app = await launch(container);
      container.files.clear();
      container.unregister(browser);
      await ask(app);
      expect(app.offlineReady()).toBe(false);
      await download(container);
      expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
      expect(await container.getRegistration()).toBeDefined();
      expect(app.seen).not.toContain('ready');
      expect(app.seen).not.toContain('failed');
      expect(app.reload).not.toHaveBeenCalled();

      // and from then on it is an app like any other
      container.registration.server = 'v2';
      await app.updates.check();
      await download(container);
      expect(app.state()).toBe('ready');
    },
  );

  it('a worker that was only unregistered comes back without a download', async () => {
    const container = FakeContainer.installed('v1', true, '/reading/sw.js?again');
    const app = await launch(container);
    container.unregister({ comesBack: true });
    await app.updates.check();
    expect(addresses(container)).toEqual(['/reading/sw.js?again', '/reading/sw.js?again']);
    expect(container.registration.installing).toBeNull();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
  });

  /** Chromium needs no network for that, as long as a page of the app is open. WebKit does. */
  it.each([
    { comesBack: true, registered: true },
    { comesBack: false, registered: false },
  ])('nor does it need a network where the browser can do without (%o)', async (browser) => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.unregister(browser);
    container.registration.server = null;
    app.goOffline();
    await app.updates.check();
    expect(Boolean(await container.getRegistration())).toBe(browser.registered);
    expect(app.state()).toBe('offline');
  });

  it('are missed at once, though the browser answers a registration only after a download', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    container.register = () => new Promise(() => undefined);
    expect((await launch(container)).offlineReady()).toBe(false);
  });

  it('a cache that never answers does not hold up what a check has to say', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container, { whatIsStored: () => new Promise(() => undefined) });
    const ask = async () => {
      void app.updates.check();
      await settled();
      return app.snapshot();
    };
    expect(await ask()).toEqual({ offlineReady: true, update: 'upToDate' });
    container.registration.server = null;
    expect(await ask()).toEqual({ offlineReady: true, update: 'failed' });
    app.goOffline();
    expect(await ask()).toEqual({ offlineReady: true, update: 'offline' });
  });

  it('a cache that cannot be asked is not an empty one', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container, {
      whatIsStored: () => Promise.reject(new DOMException('storage error', 'UnknownError')),
    });
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(addresses(container)).toEqual(['/reading/sw.js']);
    // and a copy that another window stored is no news, also before it has taken over
    await container.register('/reading/sw.js?again');
    container.registration.installing!.postMessage = () => undefined;
    await download(container);
    expect(container.registration.waiting).not.toBeNull();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
  });

  it('nor is the first version news when the cache cannot be asked', async () => {
    const container = new FakeContainer();
    const app = await launch(container, {
      whatIsStored: () => Promise.reject(new DOMException('storage error', 'UnknownError')),
    });
    container.registration.installing!.postMessage = () => undefined;
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'unknown' });
  });
});

/**
 * WebKit ends a download together with the process of a page (little memory, a closed tab). The
 * worker stays "installing" until the app is ended too, and a check is answered at once.
 */
describe('a download that died with a page', () => {
  it('on the first visit: a check starts it again from the other address', async () => {
    const container = new FakeContainer();
    await launch(container);
    container.registration.orphan();
    const app = await launch(container);
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'unknown' });
    await app.updates.check();
    const alive = container.registration.installing;
    expect(alive?.scriptURL).toMatch(AGAIN);
    await ask(app); // the next check waits for that one
    expect(container.registration.installing).toBe(alive);
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(container.registration.installing).toBeNull();
  });

  it('while lost files were stored again: the next launch starts it again', async () => {
    const container = FakeContainer.installed('v1');
    container.files.clear();
    await launch(container);
    expect(container.registration.installing?.scriptURL).toMatch(AGAIN);
    container.registration.orphan();
    const app = await launch(container);
    expect(container.registration.installing?.scriptURL).toMatch(FIRST);
    await download(container);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(app.seen).not.toContain('ready');
    expect(app.reload).not.toHaveBeenCalled();
  });

  it('with an update: from the other address it would not wait for the parent', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.registration.server = 'v2';
    await app.updates.check();
    container.registration.orphan();
    await app.updates.check();
    expect(container.registration.installing?.scriptURL).toMatch(FIRST);
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'downloading' });
  });
});

describe('a check', () => {
  it('of a healthy app registers nothing, however often it is made', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    for (let hour = 0; hour < 3; hour++) await app.updates.check();
    expect(addresses(container)).toEqual(['/reading/sw.js']);
    expect(container.registration.updates).toBe(3);
  });

  it('says that the tablet is offline instead of "no new version"', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    app.goOffline();
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: true, update: 'offline' });
    expect(container.registration.updates).toBe(0);
  });

  it('says when the server did not answer, and tries again', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.registration.server = null;
    await app.updates.check();
    expect(app.state()).toBe('failed');
    container.registration.server = 'v1';
    await app.updates.check();
    expect(app.state()).toBe('upToDate');
    expect(app.seen).toEqual(['checking', 'failed', 'checking', 'upToDate']);
  });

  it('without service workers (http://, Lockdown Mode) nothing is claimed', async () => {
    const app = await launch(undefined);
    await app.updates.check();
    expect(app.snapshot()).toEqual({ offlineReady: false, update: 'unknown' });
  });

  it('gives the same snapshot until something changes (useSyncExternalStore)', async () => {
    const app = await launch(FakeContainer.installed('v1'));
    expect(app.updates.getSnapshot()).toBe(app.updates.getSnapshot());
  });
});
