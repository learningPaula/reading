import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AudioServicesContext, type AudioServices } from '../../src/audio/audioServices';
import type { AudioPlayer } from '../../src/audio/player';
import type { TakeResult } from '../../src/audio/recorder';
import { isRecordingBlocked } from '../../src/audio/recordingPolicy';
import { createRecordingStore } from '../../src/audio/recordingStore';
import { curriculum } from '../../src/content/curriculum';
import { levelIndex } from '../../src/content/index';
import type { ItemProgress, LevelId } from '../../src/engine/types';
import { RecordingsPanel } from '../../src/screens/parent/RecordingsPanel';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { RepositoryContext } from '../../src/storage/repositoryContext';
import { normalizeSettings, type Settings } from '../../src/storage/types';
import { DB_LIMIT_MS } from '../../src/storage/withLimit';
import { passingItem } from '../engine/fixtures';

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

function setup(
  result: TakeResult = { kind: 'saved', audio: WAV },
  answers = true,
  known: readonly ItemProgress[] = [],
  settings: Partial<Settings> = {},
) {
  const repository = createMemoryRepository();
  void repository.commit({ progress: known, settings: { ...normalizeSettings({}), ...settings } });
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

/**
 * A take that goes on until it is cancelled; `finish` ends it with a sound. With `tooLate` it is
 * already being processed: it ends only with `finish`, also after it was cancelled.
 */
function endlessTake({ tooLate = false, open = Promise.resolve() } = {}) {
  let finish: (result: TakeResult) => void = () => undefined;
  let signal: AbortSignal | undefined;
  const record: AudioServices['record'] = async (hooks) => {
    signal = hooks.signal;
    const ended = new Promise<TakeResult>((resolve) => {
      finish = resolve;
      if (tooLate) return;
      hooks.signal.addEventListener('abort', () => resolve({ kind: 'cancelled' }));
    });
    await open; // the microphone
    await hooks.beforeStart();
    return ended;
  };
  return {
    record,
    finish: (result: TakeResult) => finish(result),
    aborted: () => signal?.aborted,
  };
}

/** The parent leaves the app or comes back. */
function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
}

const rowOf = (key: string) => within(screen.getByTestId(`rec-${key}`));

/** The panel renders 127 rows: generous waits for a busy machine (the suite runs in parallel). */
const SLOW = { timeout: 5000 };

describe('RecordingsPanel', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('counts the 127 recordings to start with; those of levels 6 and 7 are folded away', () => {
    setup();
    expect(screen.getByTestId('recordings-counter')).toHaveTextContent('Nagrano 0 z 127');
    const later = screen.getAllByTestId('recordings-later');
    expect(later.map((part) => part.textContent)).toEqual([
      'Na później: Ł, Ż, Ę, SZ, Ń, Ą, CZ Nagrano 0 z 35',
      'Na później: Ś, Ć, DŻ, Ź, DZ, DŹ Nagrano 0 z 26',
    ]);
    expect(screen.queryByTestId('rec-ph:ł')).toBeNull();
  });

  it('opens a later part on demand, with hints for its sounds', () => {
    setup();
    const [levelSix] = screen.getAllByTestId<HTMLDetailsElement>('recordings-later');
    if (levelSix === undefined) throw new Error('no later part');
    levelSix.open = true;
    fireEvent(levelSix, new Event('toggle'));
    expect(rowOf('ph:ń').getByText(/nie „ni”, jak na końcu słowa KOŃ/)).toBeInTheDocument();
    expect(rowOf('syl:zę').getByText('jak w słowie ZĘBY')).toBeInTheDocument();
    expect(screen.queryByTestId('rec-ph:ś')).toBeNull();
  });

  const before = (level: LevelId) =>
    [...curriculum.letters, ...curriculum.smallLetters, ...curriculum.syllables]
      .filter((def) => levelIndex(def.level) < levelIndex(level))
      .map(({ id }) => passingItem(id));

  it('opens it after level 5 for a parent who wants capitals only: small letters never come', async () => {
    setup(undefined, true, before('5b'), { letterCase: 'upper' });
    expect(await screen.findByTestId('rec-ph:ł', undefined, SLOW)).toBeInTheDocument();
    const needed = within(screen.getByTestId('recordings-needed'));
    expect(needed.getByText('Ł')).toBeInTheDocument();
  });

  it('lists the sound of a small letter that the parent marked as known', async () => {
    setup(undefined, true, [], { knownLetters: ['small:f'] });
    const needed = within(screen.getByTestId('recordings-needed'));
    expect(await needed.findByText('F', undefined, SLOW)).toBeInTheDocument();
  });

  it('opens the later part whose time has come, and counts it apart', async () => {
    const t = setup(undefined, true, before('6'));
    expect(await screen.findByTestId('rec-ph:ł', undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByTestId('rec-ph:ś')).toBeNull();
    const [levelSix] = screen.getAllByTestId('recordings-later');
    await act(() => t.recordings.save('ph:ł', WAV, 1));
    await waitFor(() => expect(levelSix).toHaveTextContent('Nagrano 1 z 35'), SLOW);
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

  it('a double tap neither cancels the take it started nor starts one after „Anuluj”', async () => {
    const t = setup();
    await act(() => t.recordings.save('ph:a', WAV, 1));
    const take = endlessTake();
    t.record.mockImplementation(take.record);
    /** Two taps on one place: the second one hits whatever is there by then. */
    const doubleTap = async (name: RegExp | string) => {
      const button = rowOf('ph:a').getByRole('button', { name });
      const around = button.parentElement;
      const index = [...(around?.children ?? [])].indexOf(button);
      fireEvent.click(button);
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      const second = around?.children[index];
      if (second !== undefined) fireEvent.click(second);
    };
    await doubleTap(/Nagraj ponownie/);
    await rowOf('ph:a').findByText('Mów teraz', undefined, SLOW);
    expect(take.aborted()).toBe(false);
    await doubleTap('Anuluj');
    expect(
      await rowOf('ph:a').findByRole('button', { name: /Nagraj ponownie/ }, SLOW),
    ).toBeEnabled();
    expect(take.aborted()).toBe(true);
    expect(t.record).toHaveBeenCalledTimes(1);
  });

  it('folding the part away ends its take: nobody could see or cancel it any more', async () => {
    const t = setup();
    await act(() => t.recordings.save('ph:ł', WAV, 1));
    const take = endlessTake();
    t.record.mockImplementation(take.record);
    const [levelSix, levelSeven] = screen.getAllByTestId<HTMLDetailsElement>('recordings-later');
    const toggle = (part: HTMLDetailsElement | undefined, open: boolean) => {
      if (part === undefined) throw new Error('no later part');
      part.open = open;
      fireEvent(part, new Event('toggle'));
    };
    toggle(levelSix, true);
    toggle(levelSeven, true);
    fireEvent.click(rowOf('ph:ł').getByRole('button', { name: /Nagraj ponownie/ }));
    await rowOf('ph:ł').findByText('Mów teraz', undefined, SLOW);
    toggle(levelSeven, false); // the other part has nothing to do with it
    expect(take.aborted()).toBe(false);
    toggle(levelSix, false);
    expect(take.aborted()).toBe(true);
    await waitFor(
      () => expect(rowOf('ph:a').getByRole('button', { name: /Nagraj/ })).toBeEnabled(),
      SLOW,
    );
    expect(await t.repository.getRecording('ph:ł')).toMatchObject({ recordedAt: 1 });
    expect(t.player.play).not.toHaveBeenCalled();
  });

  it('leaving the app ends the take too, but not the question about the microphone', async () => {
    const t = setup();
    await act(() => t.recordings.save('ph:a', WAV, 1));
    let allow: () => void = () => undefined;
    const take = endlessTake({ open: new Promise((resolve) => (allow = resolve)) });
    t.record.mockImplementation(take.record);
    fireEvent.click(rowOf('ph:a').getByRole('button', { name: /Nagraj ponownie/ }));
    act(() => setVisibility('hidden')); // the system asks in a window of its own
    act(() => setVisibility('visible'));
    allow();
    await rowOf('ph:a').findByText('Mów teraz', undefined, SLOW);
    expect(take.aborted()).toBe(false);
    act(() => setVisibility('hidden'));
    expect(take.aborted()).toBe(true);
    expect(
      await rowOf('ph:a').findByRole('button', { name: /Nagraj ponownie/ }, SLOW),
    ).toBeEnabled();
    expect(await t.repository.getRecording('ph:a')).toMatchObject({ recordedAt: 1 });
  });

  it('a take allowed only after the parent left the app does not start', async () => {
    const t = setup();
    const take = endlessTake();
    t.record.mockImplementation(take.record);
    fireEvent.click(rowOf('ph:a').getByRole('button', { name: /Nagraj/ }));
    act(() => setVisibility('hidden'));
    await waitFor(() => expect(take.aborted()).toBe(true), SLOW);
  });

  it('ends with a message when the database does not answer a save or a delete', async () => {
    const t = setup();
    await act(() => t.recordings.save('ph:a', WAV, 1));
    vi.useFakeTimers();
    t.repository.putRecording = () => new Promise(() => undefined);
    t.repository.deleteRecording = () => new Promise(() => undefined);
    fireEvent.click(rowOf('ph:u').getByRole('button', { name: /Nagraj/ }));
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(rowOf('ph:u').getByText('Zapisuję…')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(DB_LIMIT_MS));
    expect(rowOf('ph:u').getByText('Nie udało się nagrać (TimeoutError).')).toBeInTheDocument();
    expect(rowOf('ph:u').getByRole('button', { name: /Nagraj/ })).toBeEnabled();

    fireEvent.click(rowOf('ph:a').getByRole('button', { name: /Usuń/ }));
    fireEvent.click(rowOf('ph:a').getByRole('button', { name: 'Na pewno usunąć?' }));
    await act(() => vi.advanceTimersByTimeAsync(DB_LIMIT_MS));
    expect(rowOf('ph:a').getByText('Nie udało się usunąć (TimeoutError).')).toBeInTheDocument();
  });

  it('leaving the panel ends the take, and nothing heard later is saved or played', async () => {
    const t = setup();
    await act(() => t.recordings.save('ph:a', WAV, 1));
    const take = endlessTake({ tooLate: true });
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

  it('leaving the panel while a take is being saved keeps it, without a sound', async () => {
    const t = setup();
    const put = t.repository.putRecording.bind(t.repository);
    let answer: () => void = () => undefined;
    t.repository.putRecording = async (record) => {
      await new Promise<void>((resolve) => (answer = resolve));
      return put(record);
    };
    fireEvent.click(rowOf('ph:u').getByRole('button', { name: /Nagraj/ }));
    await rowOf('ph:u').findByText('Zapisuję…', undefined, SLOW);
    t.unmount();
    answer();
    await waitFor(async () => {
      expect(await t.repository.getRecording('ph:u')).toBeDefined();
    }, SLOW);
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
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
