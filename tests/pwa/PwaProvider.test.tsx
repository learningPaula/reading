import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PwaProvider } from '../../src/pwa/PwaProvider';
import { createUpdates, type Updates } from '../../src/pwa/updates';
import { ParentScreen } from '../../src/screens/parent/ParentScreen';
import { FakeContainer } from './fakeServiceWorker';

const HOUR_MS = 60 * 60 * 1000;
const RETRY_MS = 30 * 1000;

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
}

describe('PwaProvider: when it checks', () => {
  const check = vi.fn(() => Promise.resolve());
  const start = vi.fn(() => Promise.resolve());
  const snapshot = { offlineReady: true, update: 'unknown' } as const;
  const updates: Updates = {
    getSnapshot: () => snapshot,
    subscribe: () => () => undefined,
    start,
    check,
    apply: () => undefined,
  };

  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('registers at the start, then checks when the app becomes visible and every hour', () => {
    render(<PwaProvider updates={updates}>{null}</PwaProvider>);
    expect(start).toHaveBeenCalledTimes(1);
    expect(check).not.toHaveBeenCalled();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(check).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(HOUR_MS);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('checks as soon as the network is back', () => {
    render(<PwaProvider updates={updates}>{null}</PwaProvider>);
    window.dispatchEvent(new Event('online'));
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('does not check when the app is hidden', () => {
    render(<PwaProvider updates={updates}>{null}</PwaProvider>);
    setVisibility('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(check).not.toHaveBeenCalled();
  });

  it('stops checking after unmount', () => {
    const view = render(<PwaProvider updates={updates}>{null}</PwaProvider>);
    view.unmount();
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('online'));
    vi.advanceTimersByTime(HOUR_MS);
    expect(check).not.toHaveBeenCalled();
  });
});

/** The panel asks the parent to leave the app open until everything is stored. */
describe('while the app stays open', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  async function open(container: FakeContainer) {
    const updates = createUpdates(container as unknown as ServiceWorkerContainer, {
      url: '/reading/sw.js',
      scope: '/reading/',
      whatIsStored: () => container.whatIsStored('v1'),
      forgetVersions: () => Promise.resolve(),
      reload: () => undefined,
      isOnline: () => true,
    });
    const view = render(<PwaProvider updates={updates}>{null}</PwaProvider>);
    await pass(0);
    return { view, snapshot: () => updates.getSnapshot() };
  }

  it('a first download that broke off goes on by itself, as often as it takes', async () => {
    const container = new FakeContainer();
    const { snapshot } = await open(container);
    for (let attempt = 0; attempt < 3; attempt++) {
      act(() => container.registration.finishDownload(false));
      expect(snapshot()).toEqual({ offlineReady: false, update: 'failed' });
      await pass(RETRY_MS - 1);
      expect(container.registration.installing).toBeNull();
      await pass(1);
      expect(container.registration.installing).not.toBeNull();
    }
    act(() => container.registration.finishDownload());
    await pass(0);
    expect(snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    const { updates } = container.registration;
    await pass(HOUR_MS / 2); // the server is not asked every half a minute for ever
    expect(container.registration.updates).toBe(updates);
  });

  it('so does one that died with its page, without a word', async () => {
    const container = new FakeContainer();
    (await open(container)).view.unmount();
    container.registration.orphan();
    const { snapshot } = await open(container);
    expect(snapshot()).toEqual({ offlineReady: false, update: 'unknown' });
    await pass(RETRY_MS);
    expect(container.registration.installing?.scriptURL).toMatch(/\/sw\.js\?again$/);
    act(() => container.registration.finishDownload());
    await pass(0);
    expect(snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
  });

  it('a slow first download is asked about once and left alone', async () => {
    const container = new FakeContainer();
    const { snapshot } = await open(container);
    const { installing } = container.registration;
    await pass(10 * RETRY_MS);
    expect(container.registration.updates).toBe(1);
    act(() => container.registration.finishDownload());
    await pass(0);
    expect(snapshot()).toEqual({ offlineReady: true, update: 'upToDate' });
    expect(container.registration.active).toBe(installing);
    expect(container.registration.installing).toBeNull();
  });

  it('a server that does not answer is asked again until it does', async () => {
    const container = FakeContainer.installed('v1');
    const { view, snapshot } = await open(container);
    container.registration.server = null;
    document.dispatchEvent(new Event('visibilitychange'));
    await pass(0);
    for (let asked = 1; asked < 4; asked++) {
      expect(snapshot().update).toBe('failed');
      expect(container.registration.updates).toBe(asked);
      await pass(RETRY_MS);
    }
    container.registration.server = 'v2';
    await pass(RETRY_MS);
    expect(snapshot().update).toBe('downloading');
    act(() => container.registration.finishDownload(false));
    view.unmount();
    const { updates } = container.registration;
    await pass(HOUR_MS);
    expect(container.registration.updates).toBe(updates);
  });
});

describe('the parent panel with a real update', () => {
  async function openPanel() {
    const container = FakeContainer.installed('v1');
    const reload = vi.fn();
    const updates = createUpdates(container as unknown as ServiceWorkerContainer, {
      url: '/reading/sw.js',
      scope: '/reading/',
      whatIsStored: () => container.whatIsStored('v1'),
      forgetVersions: () => Promise.resolve(),
      reload,
      isOnline: () => navigator.onLine,
    });
    render(
      <PwaProvider updates={updates}>
        <ParentScreen onClose={() => undefined} initialTab="about" />
      </PwaProvider>,
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    const row = () => screen.getByTestId('update-status');
    const tapCheck = () =>
      act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sprawdź aktualizacje' }));
        await Promise.resolve();
      });
    return { container, reload, row, tapCheck };
  }

  it('checks once when it opens, not again with every change of the state', async () => {
    const { container, row } = await openPanel();
    expect(row()).toHaveTextContent('brak nowej wersji');
    expect(container.registration.updates).toBe(1);
  });

  it('a broken download is said, and the next tap brings the update', async () => {
    const { container, reload, row, tapCheck } = await openPanel();
    container.registration.server = 'v2';
    await tapCheck();
    expect(row()).toHaveTextContent('pobieranie nowej wersji…');
    act(() => container.registration.finishDownload(false));
    expect(row()).toHaveTextContent('nie udało się – sprawdź internet i spróbuj ponownie');
    await tapCheck();
    act(() => container.registration.finishDownload());
    await waitFor(() => expect(row()).toHaveTextContent('dostępna nowa wersja'));
    fireEvent.click(screen.getByRole('button', { name: 'Zainstaluj aktualizację' }));
    expect(container.controller?.version).toBe('v2');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('without a network a tap has an answer too', async () => {
    const { row, tapCheck } = await openPanel();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await tapCheck();
    expect(row()).toHaveTextContent('nie sprawdzono – tablet jest bez internetu');
  });
});
