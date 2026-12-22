import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('../../src/platform/storage', () => ({
  getStorageInfo: vi.fn(() =>
    Promise.resolve({ persisted: true, usageBytes: 524288, quotaBytes: 10737942528 }),
  ),
}));

import { AudioServicesContext, createAudioServices } from '../../src/audio/audioServices';
import { ParentScreen } from '../../src/screens/parent/ParentScreen';
import { PwaStatusContext, type PwaStatus } from '../../src/pwa/pwaStatus';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { RepositoryContext } from '../../src/storage/repositoryContext';
import type { DbStatus, Repository } from '../../src/storage/types';

/** Renders the panel and waits for the storage rows, which arrive asynchronously. */
async function renderWith(
  status: Partial<PwaStatus>,
  onClose = vi.fn(),
  repository: Repository | null = null,
) {
  const value: PwaStatus = {
    offlineReady: false,
    update: 'upToDate',
    applyUpdate: vi.fn(),
    checkForUpdate: vi.fn(),
    ...status,
  };
  render(
    <RepositoryContext.Provider value={repository}>
      <PwaStatusContext.Provider value={value}>
        <ParentScreen onClose={onClose} initialTab="about" />
      </PwaStatusContext.Provider>
    </RepositoryContext.Provider>,
  );
  await screen.findByText('tak');
  return { value, onClose };
}

/** A memory repository whose status the test sets. */
function repositoryWithStatus(initial: DbStatus) {
  let status = initial;
  const listeners = new Set<() => void>();
  const repository: Repository = {
    ...createMemoryRepository(),
    getStatus: () => status,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  function setStatus(next: DbStatus) {
    act(() => {
      status = next;
      for (const listener of listeners) listener();
    });
  }
  return { repository, setStatus };
}

/** The diagnostics row (<dt> + <dd>) with this label. */
function rowOf(label: string): HTMLElement {
  const row = screen.getByText(label, { selector: 'dt' }).parentElement;
  if (!row) throw new Error(`No row labelled ${label}`);
  return row;
}

describe('ParentScreen', () => {
  it('switches between the device check and the recordings', async () => {
    const repository = createMemoryRepository();
    const services = createAudioServices(repository);
    render(
      <RepositoryContext.Provider value={repository}>
        <AudioServicesContext.Provider value={services}>
          <PwaStatusContext.Provider
            value={{
              offlineReady: false,
              update: 'upToDate',
              applyUpdate: vi.fn(),
              checkForUpdate: vi.fn(),
            }}
          >
            <ParentScreen onClose={vi.fn()} initialTab="about" />
          </PwaStatusContext.Provider>
        </AudioServicesContext.Provider>
      </RepositoryContext.Provider>,
    );
    await screen.findByText('tak');
    expect(screen.getByRole('button', { name: 'O aplikacji' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Nagrania' }));
    expect(screen.getByTestId('recordings-counter')).toHaveTextContent('Nagrano 0 z 127');
    expect(screen.queryByText('Sprawdzenie urządzenia')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'O aplikacji' }));
    expect(await screen.findByText('Sprawdzenie urządzenia')).toBeInTheDocument();
  });

  it('shows the build version and closes with "Wróć"', async () => {
    const { onClose } = await renderWith({});
    expect(screen.getByText(/0\.0\.0-test/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('names the works of others with their licences, as text: the app has no links (CC BY)', async () => {
    await renderWith({});
    for (const address of [
      'openmoji.org',
      'creativecommons.org/licenses/by-sa/4.0',
      'openslr.org/109',
      'creativecommons.org/licenses/by/4.0',
      'licencje.txt',
    ]) {
      expect(screen.getByTestId('credits')).toHaveTextContent(address);
    }
    expect(document.querySelectorAll('a')).toHaveLength(0);
  });

  it('offers to install a waiting update only when there is one', async () => {
    await renderWith({});
    expect(screen.queryByRole('button', { name: 'Zainstaluj aktualizację' })).toBeNull();
  });

  it('installs the waiting update on request', async () => {
    const { value } = await renderWith({ update: 'ready' });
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

  describe('database row', () => {
    it('says "otwieranie…" while no repository is provided', async () => {
      await renderWith({});
      expect(within(rowOf('Baza danych')).getByTestId('db-status')).toHaveTextContent(
        'otwieranie…',
      );
    });

    it('shows the open database with its schema version', async () => {
      await renderWith({}, vi.fn(), createMemoryRepository());
      expect(screen.getByTestId('db-status')).toHaveTextContent('działa (wersja 1)');
    });

    it('follows the status: blocked by another window, then open', async () => {
      const { repository, setStatus } = repositoryWithStatus({ kind: 'blocked' });
      await renderWith({}, vi.fn(), repository);
      expect(screen.getByTestId('db-status')).toHaveTextContent(
        'czeka – zamknij inne okna aplikacji',
      );
      setStatus({ kind: 'open', version: 2 });
      expect(screen.getByTestId('db-status')).toHaveTextContent('działa (wersja 2)');
    });

    it('names the error when the database is unavailable', async () => {
      const { repository } = repositoryWithStatus({
        kind: 'unavailable',
        error: 'QuotaExceededError',
      });
      await renderWith({}, vi.fn(), repository);
      expect(screen.getByTestId('db-status')).toHaveTextContent(
        'niedostępna (QuotaExceededError) – postęp nie jest zapisywany',
      );
    });

    it('asks to restart when a newer version took over the database', async () => {
      const { repository } = repositoryWithStatus({ kind: 'outdated' });
      await renderWith({}, vi.fn(), repository);
      expect(screen.getByTestId('db-status')).toHaveTextContent(
        'nowsza wersja w innym oknie – zamknij aplikację i uruchom ją ponownie',
      );
    });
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

    it('asks to wait until the app is stored', async () => {
      supportOffline();
      await renderWith({ offlineReady: false });
      expect(
        within(rowOf('Działanie offline')).getByText(
          'jeszcze nie – zostaw aplikację otwartą z internetem (za pierwszym razem ok. minuty)',
        ),
      ).toBeInTheDocument();
    });

    it('says "gotowe" once the app is stored', async () => {
      supportOffline();
      await renderWith({ offlineReady: true });
      expect(within(rowOf('Działanie offline')).getByText('gotowe')).toBeInTheDocument();
    });
  });
});
