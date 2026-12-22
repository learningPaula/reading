import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUpdates, TAKEOVER_LIMIT_MS } from '../../src/pwa/updates';
import { FakeContainer } from './fakeServiceWorker';

async function launch(container: FakeContainer | undefined, { online = true } = {}) {
  const reload = vi.fn();
  const updates = createUpdates(container as unknown as ServiceWorkerContainer | undefined, {
    url: '/reading/sw.js',
    scope: '/reading/',
    isStored: () => Promise.resolve(container?.stored ?? false),
    reload,
    isOnline: () => online,
  });
  const seen: string[] = [];
  updates.subscribe(() => seen.push(updates.getSnapshot().update));
  await updates.start();
  return {
    updates,
    reload,
    seen,
    state: () => updates.getSnapshot().update,
    offlineReady: () => updates.getSnapshot().offlineReady,
    goOffline: () => (online = false),
    goOnline: () => (online = true),
  };
}

describe('the first visit', () => {
  it('stores the app and puts the open page under it: no reopening is needed', async () => {
    const container = new FakeContainer();
    const app = await launch(container);
    expect(container.registrations).toEqual([{ url: '/reading/sw.js', scope: '/reading/' }]);
    expect(app.offlineReady()).toBe(false);
    container.registration.finishDownload();
    expect(app.offlineReady()).toBe(true);
    // the first version is no update: nothing to install, nothing reloads
    expect(app.state()).toBe('unknown');
    await app.updates.check();
    expect(app.state()).toBe('upToDate');
    expect(app.reload).not.toHaveBeenCalled();
  });

  it('a version released while that page is still open waits for the parent', async () => {
    const container = new FakeContainer();
    const app = await launch(container);
    container.registration.finishDownload();
    container.registration.server = 'v2';
    await app.updates.check();
    container.registration.finishDownload();
    expect(app.state()).toBe('ready');
    expect(container.controller?.version).toBe('v1');
    app.updates.apply();
    expect(container.controller?.version).toBe('v2');
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  it('without a network: the next check registers the app', async () => {
    const container = new FakeContainer();
    container.registration.server = null;
    const app = await launch(container);
    expect(app.state()).toBe('failed');
    expect(app.offlineReady()).toBe(false);
    container.registration.server = 'v1';
    await app.updates.check();
    container.registration.finishDownload();
    expect(app.offlineReady()).toBe(true);
    expect(app.state()).toBe('upToDate');
  });

  it('a download that broke off is started again by the next check, however often', async () => {
    const container = new FakeContainer();
    const app = await launch(container);
    for (let attempt = 0; attempt < 2; attempt++) {
      container.registration.finishDownload(false);
      expect(app.state()).toBe('failed');
      expect(app.offlineReady()).toBe(false);
      await app.updates.check();
    }
    container.registration.finishDownload();
    expect(app.offlineReady()).toBe(true);
    expect(app.state()).toBe('upToDate');
    // and from then on it is an app like any other
    container.registration.server = 'v2';
    await app.updates.check();
    container.registration.finishDownload();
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
    expect(app.offlineReady()).toBe(true);
    container.registration.server = 'v2';
    const checked = app.updates.check();
    expect(app.state()).toBe('checking');
    await checked;
    expect(app.state()).toBe('downloading');
    container.registration.finishDownload();
    expect(app.state()).toBe('ready');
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
      container.registration.finishDownload(false);
      expect(app.state()).toBe('failed');
    }
    await app.updates.check();
    container.registration.finishDownload();
    expect(app.state()).toBe('ready');
    app.updates.apply();
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  it('that waits since the last launch is offered at once', async () => {
    const container = FakeContainer.installed('v1');
    container.registration.server = 'v2';
    await container.registration.update();
    container.registration.finishDownload();
    expect((await launch(container)).state()).toBe('ready');
  });

  it('that a newer one replaces while it waits is still one update', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    for (const version of ['v2', 'v3']) {
      container.registration.server = version;
      await app.updates.check();
      container.registration.finishDownload();
      expect(app.state()).toBe('ready');
    }
    app.updates.apply();
    expect(container.controller?.version).toBe('v3');
    expect(app.reload).toHaveBeenCalledTimes(1);
  });

  /** iPadOS ended WebKit's network process: the page still sees a waiting worker, but it is gone. */
  it('that no longer answers is installed by the reload, once', async () => {
    vi.useFakeTimers();
    for (const answers of [false, true]) {
      const container = FakeContainer.installed('v1');
      const app = await launch(container);
      container.registration.server = 'v2';
      await app.updates.check();
      container.registration.finishDownload();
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

  it('installed in another window never reloads this one: the child may be playing', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.registration.server = 'v2';
    await app.updates.check();
    container.registration.finishDownload();
    container.registration.activate();
    expect(app.reload).not.toHaveBeenCalled();
    expect(app.state()).toBe('ready'); // this page still runs v1
    app.updates.apply();
    expect(app.reload).toHaveBeenCalledTimes(1);
  });
});

/**
 * The address is shared with other pages of the account, and all of them share Cache Storage. A
 * common snippet deletes "all other caches": the worker stays, but it has no files any more.
 */
describe('files that another page of the address deleted', () => {
  const addresses = (container: FakeContainer) => container.registrations.map(({ url }) => url);

  it('are stored again at the launch, without a reload and without a "new version"', async () => {
    const container = FakeContainer.installed('v1');
    const running = container.controller;
    container.stored = false;
    const app = await launch(container);
    expect(app.offlineReady()).toBe(false);
    // the browser installs nothing from the address it already has
    expect(addresses(container)).toEqual(['/reading/sw.js', '/reading/sw.js?again']);
    expect(app.state()).toBe('upToDate');
    container.registration.finishDownload();
    expect(app.offlineReady()).toBe(true);
    expect(app.state()).toBe('upToDate');
    expect(app.seen).not.toContain('ready');
    expect(container.controller).toBe(running);
    expect(app.reload).not.toHaveBeenCalled();
    // and nothing is left to do
    await app.updates.check();
    expect(container.registrations).toHaveLength(2);
  });

  it('are stored again by a check: the app may stay open for days', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    expect(app.offlineReady()).toBe(true);
    container.stored = false;
    await app.updates.check();
    expect(app.offlineReady()).toBe(false);
    container.registration.finishDownload();
    expect(app.offlineReady()).toBe(true);
    expect(app.state()).toBe('upToDate');
  });

  it('the next launch keeps the new address, and a second loss goes back to the first one', async () => {
    const container = FakeContainer.installed('v1');
    container.stored = false;
    await launch(container);
    container.registration.finishDownload();

    const second = container.reopened();
    const app = await launch(second);
    expect(addresses(second)).toEqual(['/reading/sw.js?again']);
    expect(second.registration.installing).toBeNull();
    expect(app.offlineReady()).toBe(true);
    // an update comes from there like from anywhere else
    second.registration.server = 'v2';
    await app.updates.check();
    expect(app.state()).toBe('downloading');
    second.registration.finishDownload();
    expect(app.state()).toBe('ready');

    const third = second.reopened();
    third.stored = false;
    const last = await launch(third);
    expect(addresses(third)).toEqual(['/reading/sw.js?again', '/reading/sw.js']);
    third.registration.finishDownload();
    expect(last.offlineReady()).toBe(true);
    expect(last.state()).toBe('upToDate');
  });

  it('come back as often as they are deleted, also before the next launch', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    for (let loss = 0; loss < 3; loss++) {
      container.stored = false;
      await app.updates.check();
      expect(app.offlineReady()).toBe(false);
      container.registration.finishDownload();
      expect(app.offlineReady()).toBe(true);
    }
    expect(app.reload).not.toHaveBeenCalled();
    expect(container.controller?.scriptURL).toMatch(/sw\.js$/); // still the worker it started with
  });

  it('without a network: the panel does not claim them, and they come back with it', async () => {
    const container = FakeContainer.installed('v1');
    container.stored = false;
    const app = await launch(container, { online: false });
    expect(app.offlineReady()).toBe(false);
    expect(app.state()).toBe('offline');
    expect(addresses(container)).toEqual(['/reading/sw.js']);
    app.goOnline();
    await app.updates.check();
    container.registration.finishDownload();
    expect(app.offlineReady()).toBe(true);
  });

  it('are noticed by a check that gets no answer', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    container.stored = false;
    container.registration.server = null;
    await app.updates.check();
    expect(app.state()).toBe('failed');
    expect(app.offlineReady()).toBe(false);
    app.goOffline();
    container.stored = true;
    await app.updates.check();
    expect(app.offlineReady()).toBe(true);
  });

  it('a download that broke off is started again by the next check, however often', async () => {
    const container = FakeContainer.installed('v1');
    container.stored = false;
    const app = await launch(container);
    for (let attempt = 0; attempt < 2; attempt++) {
      container.registration.finishDownload(false);
      expect(app.state()).toBe('failed');
      expect(app.offlineReady()).toBe(false);
      await app.updates.check();
      expect(app.state()).toBe('upToDate');
    }
    // while it runs another check starts nothing new
    const { length } = container.registrations;
    await app.updates.check();
    expect(container.registrations).toHaveLength(length);
    container.registration.finishDownload();
    expect(app.offlineReady()).toBe(true);
  });

  it('come with a new version when there is one', async () => {
    const container = FakeContainer.installed('v1');
    container.registration.server = 'v2';
    container.stored = false;
    const app = await launch(container);
    expect(addresses(container)).toEqual(['/reading/sw.js']);
    expect(app.state()).toBe('downloading');
    expect(app.offlineReady()).toBe(false);
    container.registration.finishDownload();
    expect(app.state()).toBe('ready');
    expect(app.offlineReady()).toBe(true);
  });

  it('are missed at once, though the browser answers a registration only after a download', () => {
    const container = FakeContainer.installed('v1');
    container.stored = false;
    container.register = () => new Promise(() => undefined);
    const updates = createUpdates(container as unknown as ServiceWorkerContainer, {
      url: '/reading/sw.js',
      scope: '/reading/',
      isStored: () => Promise.resolve(container.stored),
      reload: () => undefined,
      isOnline: () => true,
    });
    void updates.start();
    return vi.waitFor(() => {
      expect(updates.getSnapshot().offlineReady).toBe(false);
    });
  });

  it('a cache that never answers does not hold up the search for a new version', async () => {
    const container = FakeContainer.installed('v1');
    const updates = createUpdates(container as unknown as ServiceWorkerContainer, {
      url: '/reading/sw.js',
      scope: '/reading/',
      isStored: () => new Promise(() => undefined),
      reload: () => undefined,
      isOnline: () => true,
    });
    void updates.start();
    void updates.check();
    await vi.waitFor(() => {
      expect(updates.getSnapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    });
  });

  it('a cache that cannot be asked is not an empty one', async () => {
    const container = FakeContainer.installed('v1');
    const updates = createUpdates(container as unknown as ServiceWorkerContainer, {
      url: '/reading/sw.js',
      scope: '/reading/',
      isStored: () => Promise.reject(new DOMException('storage error', 'UnknownError')),
      reload: () => undefined,
      isOnline: () => true,
    });
    await updates.start();
    await updates.check();
    expect(updates.getSnapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(addresses(container)).toEqual(['/reading/sw.js']);
  });
});

describe('a check', () => {
  it('says that the tablet is offline instead of "no new version"', async () => {
    const container = FakeContainer.installed('v1');
    const app = await launch(container);
    app.goOffline();
    await app.updates.check();
    expect(app.state()).toBe('offline');
    expect(container.registration.updates).toBe(0);
    expect(app.offlineReady()).toBe(true);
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
    expect(app.updates.getSnapshot()).toEqual({ offlineReady: false, update: 'unknown' });
  });

  it('gives the same snapshot until something changes (useSyncExternalStore)', async () => {
    const app = await launch(FakeContainer.installed('v1'));
    expect(app.updates.getSnapshot()).toBe(app.updates.getSnapshot());
  });
});
