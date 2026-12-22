import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUpdates, TAKEOVER_LIMIT_MS } from '../../src/pwa/updates';
import { FakeContainer } from './fakeServiceWorker';

async function launch(container: FakeContainer | undefined) {
  const reload = vi.fn();
  let online = true;
  const updates = createUpdates(container as unknown as ServiceWorkerContainer | undefined, {
    url: '/reading/sw.js',
    scope: '/reading/',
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
