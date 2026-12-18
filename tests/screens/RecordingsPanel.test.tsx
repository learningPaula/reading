import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AudioServicesContext, type AudioServices } from '../../src/audio/audioServices';
import type { AudioPlayer } from '../../src/audio/player';
import type { TakeResult } from '../../src/audio/recorder';
import { isRecordingBlocked } from '../../src/audio/recordingPolicy';
import { createRecordingStore } from '../../src/audio/recordingStore';
import { RecordingsPanel } from '../../src/screens/parent/RecordingsPanel';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { RepositoryContext } from '../../src/storage/repositoryContext';

const WAV = { bytes: new ArrayBuffer(48), mimeType: 'audio/wav', durationMs: 400 };

function fakePlayer(): AudioPlayer {
  return {
    play: vi.fn(() => Promise.resolve('ended' as const)),
    playSequence: vi.fn(() => Promise.resolve('ended' as const)),
    stopAll: vi.fn(),
    preload: vi.fn(() => Promise.resolve()),
    forget: vi.fn(),
    setVolume: vi.fn(),
    missingKeys: () => new Set(),
    subscribeMissing: () => () => undefined,
  };
}

function setup(result: TakeResult = { kind: 'saved', audio: WAV }) {
  const repository = createMemoryRepository();
  const player = fakePlayer();
  const recordings = createRecordingStore(repository, (key) => {
    player.forget(key);
  });
  const record = vi.fn(async (hooks: Parameters<AudioServices['record']>[0]) => {
    await hooks.beforeStart();
    hooks.onLevel(-20);
    return result;
  });
  const services: AudioServices = { player, recordings, record };
  render(
    <RepositoryContext.Provider value={repository}>
      <AudioServicesContext.Provider value={services}>
        <RecordingsPanel countdownMs={0} />
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>,
  );
  return { repository, player, record, recordings };
}

const rowOf = (key: string) => within(screen.getByTestId(`rec-${key}`));

/** The panel renders 127 rows: generous waits for a busy machine (the suite runs in parallel). */
const SLOW = { timeout: 5000 };

describe('RecordingsPanel', () => {
  it('counts the 127 recordings of the list', () => {
    setup();
    expect(screen.getByTestId('recordings-counter')).toHaveTextContent('Nagrano 0 z 127');
  });

  it('lists what the next steps need first (G9)', async () => {
    setup();
    const needed = within(screen.getByTestId('recordings-needed'));
    expect(await needed.findByText('A', undefined, SLOW)).toBeInTheDocument();
    expect(needed.getByText('U')).toBeInTheDocument();
  });

  it('records a take, saves it, plays it back and counts it', async () => {
    const t = setup();
    fireEvent.click(rowOf('ph:a').getByRole('button', { name: /Nagraj/ }));
    expect(await rowOf('ph:a').findByText('Zapisano.', undefined, SLOW)).toBeInTheDocument();
    expect(t.record).toHaveBeenCalledTimes(1);
    expect(await t.repository.getRecording('ph:a')).toMatchObject({ mimeType: 'audio/wav' });
    expect(t.player.play).toHaveBeenCalledWith('ph:a');
    expect(t.player.forget).toHaveBeenCalledWith('ph:a');
    expect(screen.getByTestId('recordings-counter')).toHaveTextContent('Nagrano 1 z 127');
    expect(rowOf('ph:a').getByText('nagrane')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(screen.getByTestId('recordings-needed')).queryByText('A')).toBeNull();
    }, SLOW);
  });

  it('says so when nothing was heard, and saves nothing', async () => {
    const t = setup({ kind: 'nothing' });
    fireEvent.click(rowOf('syl:ma').getByRole('button', { name: /Nagraj/ }));
    expect(
      await rowOf('syl:ma').findByText(/Nic nie usłyszałem/, undefined, SLOW),
    ).toBeInTheDocument();
    expect(await t.repository.listRecordingKeys()).toEqual([]);
  });

  it('explains a refused microphone', async () => {
    setup({ kind: 'denied' });
    fireEvent.click(rowOf('ph:m').getByRole('button', { name: /Nagraj/ }));
    expect(
      await rowOf('ph:m').findByText(/Brak dostępu do mikrofonu/, undefined, SLOW),
    ).toBeInTheDocument();
  });

  it('plays only what exists, and deletes after a confirmation', async () => {
    const t = setup();
    await t.recordings.save('ph:a', WAV, 1);
    const play = rowOf('ph:a').getByRole('button', { name: /Odsłuchaj/ });
    // The button is always there; it turns on once the store has told the panel.
    await waitFor(() => {
      expect(play).toBeEnabled();
    }, SLOW);
    expect(rowOf('ph:u').getByRole('button', { name: /Odsłuchaj/ })).toBeDisabled();
    fireEvent.click(play);
    expect(t.player.play).toHaveBeenCalledWith('ph:a');

    fireEvent.click(rowOf('ph:a').getByRole('button', { name: /Usuń/ }));
    expect(await t.repository.getRecording('ph:a')).toBeDefined();
    fireEvent.click(rowOf('ph:a').getByRole('button', { name: 'Na pewno usunąć?' }));
    await waitFor(async () => {
      expect(await t.repository.getRecording('ph:a')).toBeUndefined();
    }, SLOW);
    expect(await rowOf('ph:a').findByText('brak', undefined, SLOW)).toBeInTheDocument();
  });

  it("records the child's name in its own slot", async () => {
    const t = setup();
    fireEvent.click(rowOf('rec:child_name').getByRole('button', { name: /Nagraj/ }));
    expect(
      await rowOf('rec:child_name').findByText('Zapisano.', undefined, SLOW),
    ).toBeInTheDocument();
    expect(await t.repository.listRecordingKeys()).toEqual(['rec:child_name']);
  });
});

describe('isRecordingBlocked (G22)', () => {
  it('blocks only a Safari tab on iOS, and never in development', () => {
    expect(isRecordingBlocked('ios', 'browser', false)).toBe(true);
    expect(isRecordingBlocked('ios', 'browser', true)).toBe(false);
    expect(isRecordingBlocked('ios', 'standalone', false)).toBe(false);
    expect(isRecordingBlocked('android', 'browser', false)).toBe(false);
  });
});
