import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../src/platform/share', () => ({
  shareOrDownload: vi.fn(() => Promise.resolve('shared')),
}));

import { AudioServicesContext, createAudioServices } from '../../src/audio/audioServices';
import { shareOrDownload } from '../../src/platform/share';
import { BackupPanel } from '../../src/screens/parent/BackupPanel';
import { createBackupJson } from '../../src/storage/backup';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { RepositoryContext } from '../../src/storage/repositoryContext';
import {
  progressRecord,
  recordingRecord,
  sessionRecord,
  settingsRecord,
} from '../storage/fixtures';

function setup() {
  const repository = createMemoryRepository();
  const services = createAudioServices(repository);
  render(
    <RepositoryContext.Provider value={repository}>
      <AudioServicesContext.Provider value={services}>
        <BackupPanel />
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>,
  );
  return { repository, services };
}

describe('BackupPanel', () => {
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
    const json = createBackupJson(
      {
        progress: [progressRecord('syl:ma')],
        attempts: [],
        sessions: [sessionRecord('s1', '2026-12-01')],
        settings: settingsRecord,
        sessionState: null,
        recordings: [recordingRecord([7])],
      },
      { appVersion: '0.1.0', exportedAt: '2026-12-02T10:00:00.000Z', schemaVersion: 1 },
    );
    fireEvent.change(screen.getByTestId('import-file'), {
      target: { files: [new File([json], 'kopia.json', { type: 'application/json' })] },
    });
    const review = await screen.findByTestId('import-review');
    expect(review).toHaveTextContent('Kopia z 2026-12-02, wersja aplikacji 0.1.0.');
    expect(await t.repository.listRecordingKeys()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Zastąp postęp i dołącz nagrania' }));
    expect(await screen.findByText('Kopia wczytana.')).toBeInTheDocument();
    expect((await t.repository.exportAll()).progress.map((p) => p.id)).toEqual(['syl:ma']);
    expect([...t.services.recordings.getKeys()]).toEqual(['ph:m']);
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
