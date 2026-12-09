import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('../../src/platform/storage', () => ({
  getStorageInfo: vi.fn(() =>
    Promise.resolve({ persisted: true, usageBytes: 524288, quotaBytes: 10737942528 }),
  ),
}));

import { ParentScreen } from '../../src/screens/parent/ParentScreen';
import { PwaStatusContext, type PwaStatus } from '../../src/pwa/pwaStatus';

/** Renders the panel and waits for the storage rows, which arrive asynchronously. */
async function renderWith(status: Partial<PwaStatus>, onClose = vi.fn()) {
  const value: PwaStatus = {
    offlineReady: false,
    needRefresh: false,
    applyUpdate: vi.fn(() => Promise.resolve()),
    checkForUpdate: vi.fn(() => Promise.resolve()),
    ...status,
  };
  render(
    <PwaStatusContext.Provider value={value}>
      <ParentScreen onClose={onClose} />
    </PwaStatusContext.Provider>,
  );
  await screen.findByText('tak');
  return { value, onClose };
}

/** The diagnostics row (<dt> + <dd>) with this label. */
function rowOf(label: string): HTMLElement {
  const row = screen.getByText(label, { selector: 'dt' }).parentElement;
  if (!row) throw new Error(`No row labelled ${label}`);
  return row;
}

describe('ParentScreen', () => {
  it('shows the build version and closes with "Wróć"', async () => {
    const { onClose } = await renderWith({});
    expect(screen.getByText(/0\.0\.0-test/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers to install a waiting update only when there is one', async () => {
    await renderWith({});
    expect(screen.queryByRole('button', { name: 'Zainstaluj aktualizację' })).toBeNull();
  });

  it('installs the waiting update on request', async () => {
    const { value } = await renderWith({ needRefresh: true });
    fireEvent.click(screen.getByRole('button', { name: 'Zainstaluj aktualizację' }));
    expect(value.applyUpdate).toHaveBeenCalledTimes(1);
  });

  it('checks for an update as soon as it opens (iOS resumes apps without navigating)', async () => {
    const { value } = await renderWith({});
    expect(value.checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it('shows how the app is running (jsdom = plain browser tab on an unknown device)', async () => {
    await renderWith({});
    expect(screen.getByText('karta przeglądarki')).toBeInTheDocument();
    expect(screen.getByText('inne')).toBeInTheDocument();
  });

  it('shows whether storage is persistent and how much space is used', async () => {
    await renderWith({});
    expect(within(rowOf('Trwała pamięć')).getByText('tak')).toBeInTheDocument();
    expect(within(rowOf('Zajęte miejsce')).getByText('0,5 MB / 10 240,5 MB')).toBeInTheDocument();
  });

  describe('offline row', () => {
    afterEach(() => {
      Reflect.deleteProperty(navigator, 'serviceWorker');
      vi.unstubAllGlobals();
    });

    function supportOffline() {
      Object.defineProperty(navigator, 'serviceWorker', {
        value: { controller: null },
        configurable: true,
      });
      vi.stubGlobal('caches', {});
    }

    it('says offline cannot work without service workers and Cache Storage (http://, Lockdown Mode)', async () => {
      // jsdom has neither navigator.serviceWorker nor caches.
      await renderWith({});
      expect(
        within(rowOf('Działanie offline')).getByText(
          'niedostępne – otwórz aplikację przez https:// i wyłącz dla niej Tryb blokady (Lockdown Mode)',
        ),
      ).toBeInTheDocument();
    });

    it('asks to reopen the app until the app shell is cached', async () => {
      supportOffline();
      await renderWith({ offlineReady: false });
      expect(
        within(rowOf('Działanie offline')).getByText('jeszcze nie – otwórz aplikację ponownie'),
      ).toBeInTheDocument();
    });

    it('says "gotowe" once the app shell is cached', async () => {
      supportOffline();
      await renderWith({ offlineReady: true });
      expect(within(rowOf('Działanie offline')).getByText('gotowe')).toBeInTheDocument();
    });
  });
});
