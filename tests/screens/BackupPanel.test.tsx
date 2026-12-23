import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../src/platform/share', () => ({
  shareOrDownload: vi.fn(() => Promise.resolve('shared')),
}));

import { AudioServicesContext, createAudioServices } from '../../src/audio/audioServices';
import { shareOrDownload } from '../../src/platform/share';
import { BackupPanel, EXPORT_LIMIT_MS } from '../../src/screens/parent/BackupPanel';
import type { PersonalWord } from '../../src/content/personalWords';
import { CONTENT_INDEX } from '../../src/session/runnerDeps';
import { createWordStore, WordStoreContext } from '../../src/session/wordStore';
import { createBackupJson } from '../../src/storage/backup';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { SCHEMA_VERSION } from '../../src/storage/migrations';
import { RepositoryContext } from '../../src/storage/repositoryContext';
import { DRAWING, own } from '../personalWords.helper';
import {
  progressRecord,
  recordingRecord,
  sessionRecord,
  settingsRecord,
} from '../storage/fixtures';

function setup() {
  const repository = createMemoryRepository();
  const services = createAudioServices(repository);
  const words = createWordStore(repository, CONTENT_INDEX, services.recordings);
  render(
    <RepositoryContext.Provider value={repository}>
      <AudioServicesContext.Provider value={services}>
        <WordStoreContext.Provider value={words}>
          <BackupPanel />
        </WordStoreContext.Provider>
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>,
  );
  return { repository, services, words };
}

/** Chooses a copy with these recordings, made at `exportedAt`. */
function chooseCopy(
  recordings = [recordingRecord([7])],
  exportedAt = '2026-12-02T10:00:00.000Z',
  personalWords: PersonalWord[] = [],
) {
  const json = createBackupJson(
    {
      progress: [progressRecord('syl:ma')],
      attempts: [],
      sessions: [sessionRecord('s1', '2026-12-01')],
      settings: settingsRecord,
      sessionState: null,
      recordings,
      personalWords,
    },
    { appVersion: '0.1.0', exportedAt, schemaVersion: SCHEMA_VERSION },
  );
  fireEvent.change(screen.getByTestId('import-file'), {
    target: { files: [new File([json], 'kopia.json', { type: 'application/json' })] },
  });
}

describe('BackupPanel', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('prepares a backup file, then shares it on a second tap', async () => {
    const t = setup();
    await t.repository.commit({
      progress: [progressRecord('letter:a')],
      session: sessionRecord('s1', '2026-12-01'),
    });
    await t.repository.putRecording(recordingRecord([1, 2]));
    fireEvent.click(screen.getByRole('button', { name: 'Przygotuj kopię' }));
    expect(await screen.findByTestId('export-summary')).toHaveTextContent(
      'Sesje: 1 (od 2026-12-01 do 2026-12-01); poznane elementy: 1; nagrania: 1.',
    );
    expect(shareOrDownload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Udostępnij lub zapisz plik' }));
    expect(await screen.findByText('Gotowe.')).toBeInTheDocument();
    const file = vi.mocked(shareOrDownload).mock.calls[0]?.[0];
    expect(file?.name).toMatch(/^czytam-z-kotkiem-kopia-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(await file!.text())).toMatchObject({ format: 'czytam-z-sowka-backup' });
  });

  it('reads a backup, shows what is in it and imports it after confirmation', async () => {
    const t = setup();
    chooseCopy();
    const review = await screen.findByTestId('import-review');
    expect(review).toHaveTextContent('Kopia z 2026-12-02, wersja aplikacji 0.1.0.');
    expect(await t.repository.listRecordingKeys()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Zastąp postęp, dołącz nagrania i słowa' }));
    expect(await screen.findByText('Kopia wczytana.')).toBeInTheDocument();
    expect((await t.repository.exportAll()).progress.map((p) => p.id)).toEqual(['syl:ma']);
    expect([...t.services.recordings.getKeys()]).toEqual(['ph:m']);
  });

  it('the words of the copy are there at once, without a restart', async () => {
    const { words } = setup();
    await words.load();
    const ZOSIA = own('ZOSIA', { picture: DRAWING });
    chooseCopy([], undefined, [ZOSIA]);
    expect(await screen.findByTestId('import-review')).toHaveTextContent('dodane słowa: 1');
    fireEvent.click(screen.getByRole('button', { name: 'Zastąp postęp, dołącz nagrania i słowa' }));
    expect(await screen.findByText('Kopia wczytana.')).toBeInTheDocument();
    expect(words.getWords()).toEqual([ZOSIA]);
    expect(words.getIndex().words.has(ZOSIA.id)).toBe(true);
  });

  it('keeps the file at hand when it could not be handed over', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Przygotuj kopię' }));
    const share = await screen.findByRole('button', { name: 'Udostępnij lub zapisz plik' });
    vi.mocked(shareOrDownload).mockRejectedValueOnce(new DOMException('x', 'DataError'));
    fireEvent.click(share);
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się (DataError).');
    vi.mocked(shareOrDownload).mockResolvedValueOnce('downloaded');
    fireEvent.click(screen.getByRole('button', { name: 'Udostępnij lub zapisz plik' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/pobranych plikach/);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a second tap while the share sheet is open does nothing', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Przygotuj kopię' }));
    const share = await screen.findByRole('button', { name: 'Udostępnij lub zapisz plik' });
    vi.mocked(shareOrDownload).mockClear();
    let close: (outcome: 'cancelled') => void = () => undefined;
    vi.mocked(shareOrDownload).mockReturnValueOnce(new Promise((resolve) => (close = resolve)));
    fireEvent.click(share);
    fireEvent.click(share);
    expect(shareOrDownload).toHaveBeenCalledTimes(1);
    close('cancelled');
    expect(await screen.findByRole('status')).toHaveTextContent(/Anulowano/);
    expect(share).toBeEnabled();
  });

  it('ends with a message when the database never answers', async () => {
    vi.useFakeTimers();
    const t = setup();
    vi.spyOn(t.repository, 'exportAll').mockReturnValue(new Promise(() => undefined));
    fireEvent.click(screen.getByRole('button', { name: 'Przygotuj kopię' }));
    expect(screen.getByRole('button', { name: 'Przygotowuję…' })).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(EXPORT_LIMIT_MS));
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się (TimeoutError).');
    expect(screen.getByRole('button', { name: 'Przygotuj kopię' })).toBeEnabled();
  });

  it('plays the imported takes from now on, not the sounds decoded before', async () => {
    const t = setup();
    const forget = vi.spyOn(t.services.player, 'forget');
    chooseCopy([recordingRecord([7]), { ...recordingRecord([8]), key: 'syl:ma' }]);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Zastąp postęp, dołącz nagrania i słowa' }),
    );
    expect(await screen.findByText('Kopia wczytana.')).toBeInTheDocument();
    expect(forget.mock.calls.flat().sort()).toEqual(['ph:m', 'syl:ma']);
  });

  it('names the local day of the copy, as its file does', async () => {
    vi.stubEnv('TZ', 'Europe/Warsaw');
    setup();
    chooseCopy([], '2026-12-22T23:30:00.000Z');
    expect(await screen.findByTestId('import-review')).toHaveTextContent('Kopia z 2026-12-23');
  });

  it('explains a file that is not a backup', async () => {
    setup();
    fireEvent.change(screen.getByTestId('import-file'), {
      target: { files: [new File(['{"a":1}'], 'x.json')] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'To nie jest plik kopii tej aplikacji.',
    );
  });
});
