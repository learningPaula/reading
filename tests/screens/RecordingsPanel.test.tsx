import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AudioServicesContext, type AudioServices } from '../../src/audio/audioServices';
import type { AudioPlayer } from '../../src/audio/player';
import type { TakeResult } from '../../src/audio/recorder';
import { isRecordingBlocked } from '../../src/audio/recordingPolicy';
import { createRecordingStore } from '../../src/audio/recordingStore';
import { RecordingsPanel } from '../../src/screens/parent/RecordingsPanel';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { RepositoryContext } from '../../src/storage/repositoryContext';
import { DB_LIMIT_MS } from '../../src/storage/withLimit';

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

function setup(result: TakeResult = { kind: 'saved', audio: WAV }, answers = true) {
  const repository = createMemoryRepository();
  if (!answers) repository.loadSnapshot = () => new Promise(() => undefined);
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
  const view = render(
    <RepositoryContext.Provider value={repository}>
      <AudioServicesContext.Provider value={services}>
        <RecordingsPanel countdownMs={0} />
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>,
  );
  return { repository, player, record, recordings, unmount: view.unmount };
}

/** A take that goes on until it is cancelled; `finish` ends it with a sound, too late or not. */
function endlessTake() {
  let finish: (result: TakeResult) => void = () => undefined;
  let signal: AbortSignal | undefined;
  const record: AudioServices['record'] = async (hooks) => {
    signal = hooks.signal;
    const ended = new Promise<TakeResult>((resolve) => {
      finish = resolve;
      hooks.signal.addEventListener('abort', () => resolve({ kind: 'cancelled' }));
    });
    await hooks.beforeStart();
    return ended;
  };
  return {
    record,
    finish: (result: TakeResult) => finish(result),
    aborted: () => signal?.aborted,
  };
}

const rowOf = (key: string) => within(screen.getByTestId(`rec-${key}`));

/** The panel renders 127 rows: generous waits for a busy machine (the suite runs in parallel). */
const SLOW = { timeout: 5000 };

describe('RecordingsPanel', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts the 127 recordings of the list', () => {
    setup();
    expect(screen.getByTestId('recordings-counter')).toHaveTextContent('Nagrano 0 z 127');
  });

  it('lists what the next steps need first (G9)', async () => {
    setup();
    const needed = within(screen.getByTestId('recordings-needed'));
    expect(await needed.findByText('A', undefined, SLOW)).toBeInTheDocument();
    // four steps ahead: about a week of practice
    for (const letter of ['U', 'I', 'O']) expect(needed.getByText(letter)).toBeInTheDocument();
    expect(needed.queryByText('E')).toBeNull();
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

  it('does not call a take saved that the tablet cannot play', async () => {
    const t = setup({ kind: 'undecodable' });
    fireEvent.click(rowOf('ph:m').getByRole('button', { name: /Nagraj/ }));
    expect(await rowOf('ph:m').findByText(/iPadOS 26\.7\.3/, undefined, SLOW)).toBeInTheDocument();
    expect(await t.repository.listRecordingKeys()).toEqual([]);
    expect(screen.getByTestId('recordings-counter')).toHaveTextContent('Nagrano 0 z 127');
  });

  it('cancels a take started by mistake: the good recording stays', async () => {
    const t = setup();
    await act(() => t.recordings.save('ph:a', WAV, 1));
    const take = endlessTake();
    t.record.mockImplementation(take.record);
    fireEvent.click(rowOf('ph:a').getByRole('button', { name: /Nagraj ponownie/ }));
    expect(await rowOf('ph:a').findByText('Mów teraz', undefined, SLOW)).toBeInTheDocument();
    // the microphone is open: nothing else may record or play
    expect(rowOf('ph:a').getByRole('button', { name: /Odsłuchaj/ })).toBeDisabled();
    expect(rowOf('ph:u').getByRole('button', { name: /Nagraj/ })).toBeDisabled();
    fireEvent.click(rowOf('ph:a').getByRole('button', { name: 'Anuluj' }));
    expect(
      await rowOf('ph:a').findByRole('button', { name: /Nagraj ponownie/ }, SLOW),
    ).toBeEnabled();
    expect(take.aborted()).toBe(true);
    expect(await t.repository.getRecording('ph:a')).toMatchObject({ recordedAt: 1 });
    expect(t.player.play).not.toHaveBeenCalled();
  });

  it('leaving the panel ends the take, and nothing heard later is saved or played', async () => {
    const t = setup();
    await act(() => t.recordings.save('ph:a', WAV, 1));
    const take = endlessTake();
    t.record.mockImplementation(take.record);
    fireEvent.click(rowOf('ph:a').getByRole('button', { name: /Nagraj ponownie/ }));
    await rowOf('ph:a').findByText('Mów teraz', undefined, SLOW);
    t.unmount();
    expect(take.aborted()).toBe(true);
    take.finish({ kind: 'saved', audio: WAV });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(await t.repository.getRecording('ph:a')).toMatchObject({ recordedAt: 1 });
    expect(t.player.play).not.toHaveBeenCalled();
  });

  it('says that the database does not answer instead of „Nagrano 0 z 127”', async () => {
    vi.useFakeTimers();
    setup(undefined, false);
    await act(() => vi.advanceTimersByTimeAsync(DB_LIMIT_MS));
    expect(screen.getByRole('alert')).toHaveTextContent('Baza danych');
    expect(screen.queryByTestId('recordings-counter')).toBeNull();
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
