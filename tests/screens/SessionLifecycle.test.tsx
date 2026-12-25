import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../src/audio/audioContext', () => ({
  isAudioPrepared: vi.fn(() => true),
  prepareAudio: vi.fn(),
  unlockAudio: vi.fn(() => Promise.resolve('running')),
  useAudioState: vi.fn(() => 'running'),
  getAudioContext: vi.fn(() => null),
}));
vi.mock('../../src/platform/display', async (original) => ({
  ...(await original<typeof import('../../src/platform/display')>()),
  enterFullscreen: vi.fn(() => Promise.resolve(false)),
}));
vi.mock('../../src/platform/storage', async (original) => ({
  ...(await original<typeof import('../../src/platform/storage')>()),
  requestPersistentStorage: vi.fn(() => Promise.resolve('granted')),
}));

import { App } from '../../src/app/App';
import { AudioServicesContext, type AudioServices } from '../../src/audio/audioServices';
import { createRecordingStore } from '../../src/audio/recordingStore';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { openSession, type RunnerDeps } from '../../src/session/runner';
import { RunnerDepsContext } from '../../src/session/runnerDeps';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { DEFAULT_SETTINGS } from '../../src/storage/types';
import { RepositoryContext } from '../../src/storage/repositoryContext';
import { answerLikeScreen } from '../session/answerTask.helper';
import { passGate } from '../gate.helper';
import { createTimedPlayer } from '../session/timedPlayer';
import { writeLetter } from './writeLetter.helper';

const PLAY = { name: 'Zaczynamy!' };
const DONE_PHRASE = 'phr:dzis_juz_cwiczylismy';
const index = indexContent(curriculum);

let visibility: DocumentVisibilityState = 'visible';

function setVisible(state: DocumentVisibilityState) {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

async function run(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

interface SetupOptions {
  playedToday?: boolean;
  /** The parent has set one session a day. */
  oneADay?: boolean;
  /** Which sounds exist: all, none, or decided per key at each question. */
  audio?: boolean | ((key: string) => boolean);
  map?: boolean;
}

async function setup({
  playedToday = false,
  oneADay = false,
  audio = true,
  map = false,
}: SetupOptions = {}) {
  const exists = typeof audio === 'function' ? audio : () => audio;
  const repository = createMemoryRepository();
  await repository.open();
  await repository.commit({
    settings: { ...DEFAULT_SETTINGS, showMap: map, oneSessionADay: oneADay },
  });
  let today = '2026-12-21';
  const deps: RunnerDeps = {
    repository,
    ctx: {
      index,
      params: DEFAULT_ENGINE_PARAMS,
      audio: { has: exists, isRecorded: exists },
    },
    now: () => Date.now(),
    today: () => today,
    seed: () => 7,
  };
  if (playedToday) {
    const handle = await openSession(deps);
    if (!handle) throw new Error('no session');
    for (let step = await handle.next(0); step.kind === 'task'; step = await handle.next(0)) {
      await handle.answer(answerLikeScreen(step.task, handle.id, today, Date.now()));
    }
    await handle.finish();
  }
  const timed = createTimedPlayer(500);
  const services: AudioServices = {
    player: timed.player,
    recordings: createRecordingStore(repository, () => undefined),
    record: vi.fn(),
  };
  const app = (
    <RepositoryContext.Provider value={repository}>
      <AudioServicesContext.Provider value={services}>
        <RunnerDepsContext.Provider value={deps}>
          <App />
        </RunnerDepsContext.Provider>
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>
  );
  const renderApp = async () => {
    render(app);
    await run(50);
  };
  await renderApp();
  return {
    ...timed,
    repository,
    renderAgain: renderApp,
    nextDay: () => {
      today = '2026-12-22';
    },
  };
}

/** Holds the padlock and passes the gate. */
const openPanel = async () => {
  fireEvent.pointerDown(screen.getByTestId('parent-lock'), { pointerId: 1, button: 0 });
  await run(3100);
  passGate();
  await run(50);
};
const play = () => fireEvent.click(screen.getByRole('button', PLAY));
const sessions = async (repository: ReturnType<typeof createMemoryRepository>) =>
  (await repository.loadSnapshot('2026-01-01')).sessions.map((s) => s.id);

describe('the session while the app is hidden, left or open overnight', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.UTC(2026, 11, 21, 9));
    visibility = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('▶ starts the next session of the same day, and nothing says that it is over', async () => {
    const { keys, repository } = await setup({ playedToday: true });
    expect(screen.queryByTestId('start-notice')).toBeNull();
    play();
    await run(1500);
    expect(screen.getByTestId('exercise')).toBeInTheDocument();
    expect(keys()[0]).toBe('phr:czesc phr:poczytamy');
    expect(await sessions(repository)).toEqual(['2026-12-21#1', '2026-12-21#2']);
  });

  it('the album opens from Start without a word; a double tap neither closes nor reopens it', async () => {
    const { keys, repository } = await setup({ playedToday: true });
    fireEvent.click(screen.getByTestId('open-album'));
    await run(100);
    fireEvent.click(screen.getByTestId('album-close'));
    await run(300);
    expect(screen.getByTestId('album-screen')).toBeInTheDocument();
    expect(screen.getByTestId('sticker-0')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('album-close'));
    // the second tap falls on what stands on Start in that place
    fireEvent.click(screen.getByTestId('open-album'));
    play();
    await run(50);
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
    expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'idle');
    expect(keys()).toEqual([]);
    expect(await sessions(repository)).toEqual(['2026-12-21#1']);
    await run(350);
    play();
    expect(screen.getByTestId('session-screen')).toBeInTheDocument();
  });

  it('an app left open overnight on Start plays the new day’s session', async () => {
    const { nextDay, keys, repository } = await setup({ playedToday: true, oneADay: true });
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'doneForToday');
    play();
    expect(screen.getByTestId('album-screen')).toBeInTheDocument();
    expect(keys()).toEqual([DONE_PHRASE]);
    await run(1000);
    fireEvent.click(screen.getByTestId('album-close'));
    await run(500);
    nextDay(); // the screen stayed on: no visibilitychange
    play();
    await run(50);
    expect(screen.getByTestId('session-screen')).toBeInTheDocument();
    await run(1500);
    expect(await sessions(repository)).toEqual(['2026-12-21#1', '2026-12-22#1']);
  });

  it('coming back on a new day removes the "done for today" notice', async () => {
    const { nextDay } = await setup({ playedToday: true, oneADay: true });
    setVisible('hidden');
    nextDay();
    setVisible('visible');
    await run(50);
    expect(screen.queryByTestId('start-notice')).toBeNull();
  });

  it('▶ tapped before today’s state is known still says that the day is done', async () => {
    const { keys, repository, renderAgain } = await setup({ playedToday: true, oneADay: true });
    // Start read the day while the database was slow: the first tap comes before the answer
    const load = vi.spyOn(repository, 'loadSnapshot');
    load.mockRejectedValueOnce(new Error('busy'));
    cleanup();
    await renderAgain();
    play();
    await run(50);
    expect(screen.getByTestId('album-screen')).toBeInTheDocument();
    expect(keys()).toEqual([DONE_PHRASE]);
    // the second tap of a double tap does not close it at once
    fireEvent.click(screen.getByTestId('album-close'));
    await run(400);
    fireEvent.click(screen.getByTestId('album-close'));
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'doneForToday');
  });

  it('the album closes when the app is hidden: the next day starts from Start', async () => {
    const { nextDay } = await setup({ playedToday: true, oneADay: true });
    play();
    await run(1000);
    setVisible('hidden');
    nextDay();
    setVisible('visible');
    await run(50);
    expect(screen.queryByTestId('album-screen')).toBeNull();
    expect(screen.queryByTestId('start-notice')).toBeNull();
  });

  it('the map is shown with the greeting, then the first task comes by itself', async () => {
    const { keys } = await setup({ map: true });
    play();
    await run(100);
    expect(screen.getByTestId('adventure-map')).toBeInTheDocument();
    expect(screen.getByTestId('map-mascot')).toHaveAttribute('data-mood', 'waving');
    expect(keys()).toEqual(['phr:czesc phr:poczytamy']);
    await run(3200); // the greeting (1 s here), then time to look
    expect(screen.queryByTestId('exercise')).toBeNull();
    await run(400);
    expect(screen.queryByTestId('adventure-map')).toBeNull();
    expect(screen.getByTestId('exercise')).toBeInTheDocument();
  });

  it.each(['map-play', 'island-step:a'])(
    '%s goes on at once, a double tap does not',
    async (id) => {
      const { keys } = await setup({ map: true });
      play();
      await run(100);
      fireEvent.click(screen.getByTestId(id));
      await run(300);
      expect(screen.getByTestId('adventure-map')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId(id));
      await run(50);
      expect(screen.getByTestId('exercise')).toBeInTheDocument();
      await run(4000); // the skipped timer opens nothing twice
      expect(keys().filter((k) => k.startsWith('phr:to_jest_literka'))).toHaveLength(1);
    },
  );

  it('hidden on the map: the first task waits for the tap', async () => {
    await setup({ map: true });
    play();
    await run(500);
    setVisible('hidden');
    await run(20_000);
    expect(screen.queryByTestId('exercise')).toBeNull();
    setVisible('visible');
    fireEvent.click(screen.getByTestId('resume-session'));
    await run(100);
    expect(screen.getByTestId('exercise')).toBeInTheDocument();
  });

  it('an interrupted session comes back without the map', async () => {
    const { renderAgain } = await setup({ map: true });
    play();
    await run(3700);
    expect(screen.getByTestId('exercise')).toBeInTheDocument();
    cleanup();
    await renderAgain();
    play();
    await run(100);
    expect(screen.queryByTestId('adventure-map')).toBeNull();
    await run(1200);
    expect(screen.getByTestId('exercise')).toBeInTheDocument();
  });

  it('without recordings the child is not shown an adventure that does not come', async () => {
    const { keys } = await setup({ map: true, audio: false });
    play();
    await run(100);
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'needsParent');
    expect(keys()).toEqual(['phr:popros_rodzica']);
  });

  it('hidden during a prompt: silent and without hints until the tap on the pause screen', async () => {
    const { keys } = await setup();
    play();
    await run(1200); // greeting (2 keys), then the first prompt starts
    const before = keys().length;
    setVisible('hidden');
    await run(60_000);
    expect(keys()).toHaveLength(before);
    expect(screen.getByTestId('session-paused')).toBeInTheDocument();
    setVisible('visible');
    await run(60_000);
    expect(keys().slice(before)).toEqual(['phr:czekam_na_ciebie']);
    fireEvent.click(screen.getByTestId('resume-session'));
    await run(1000);
    expect(screen.queryByTestId('session-paused')).toBeNull();
    expect(keys().at(-1)).toMatch(/^phr:to_jest_literka/);
    expect(keys()).toHaveLength(before + 2);
  });

  it('hidden during the greeting: the first task waits for the tap', async () => {
    const { keys } = await setup();
    play();
    await run(300);
    setVisible('hidden');
    await run(20_000);
    expect(screen.queryByTestId('exercise')).toBeNull();
    setVisible('visible');
    fireEvent.click(screen.getByTestId('resume-session'));
    await run(100);
    expect(screen.getByTestId('exercise')).toBeInTheDocument();
    expect(keys().at(-1)).toMatch(/^phr:to_jest_literka/);
  });

  it('hidden during the feedback: the answer is stored, the next task waits', async () => {
    const { repository } = await setup();
    play();
    await run(1200);
    await run(450); // taps in the first 400 ms do not count
    const letter = screen.getByTestId('intro-letter');
    const { exercise, target } = screen.getByTestId('exercise').dataset;
    for (let i = 0; i < 3; i++) fireEvent.click(letter);
    setVisible('hidden');
    await run(10_000);
    const { progress } = await repository.loadSnapshot('2026-01-01');
    expect(progress.map((p) => p.id)).toContain(target);
    expect(screen.getByTestId('exercise').dataset).toMatchObject({ exercise, target });
    setVisible('visible');
    fireEvent.click(screen.getByTestId('resume-session'));
    await run(100);
    expect(screen.getByTestId('exercise').dataset.exercise).not.toBe(exercise);
  });

  it('hidden between two sounds of the feedback: the phrase of the pause is not cut', async () => {
    const { keys, cut } = await setup();
    play();
    await run(1200);
    await run(450);
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByTestId('intro-letter'));
    await run(550); // the letter's sound ended, the last 300 ms run
    setVisible('hidden');
    await run(20);
    setVisible('visible');
    await run(600);
    expect(keys().at(-1)).toBe('phr:czekam_na_ciebie');
    expect(cut.flat()).not.toContain('phr:czekam_na_ciebie');
  });

  it('left alone on a visible screen it rests, and the next day starts a new session', async () => {
    const { nextDay, repository, keys } = await setup();
    play();
    await run(1200);
    await run(12 * 60 * 1000);
    expect(screen.getByTestId('session-paused')).toBeInTheDocument();
    const spoken = keys().length;
    await run(60 * 60 * 1000);
    expect(keys()).toHaveLength(spoken);
    nextDay();
    fireEvent.click(screen.getByTestId('resume-session'));
    await run(1500);
    await run(50);
    expect(await sessions(repository)).toEqual(['2026-12-21#1', '2026-12-22#1']);
  });

  it('a database that never answers sends the child to the parent, not to an empty screen', async () => {
    const { repository, keys } = await setup();
    const load = vi.spyOn(repository, 'loadSnapshot').mockReturnValue(new Promise(() => undefined));
    play();
    await run(7900);
    expect(screen.getByTestId('session-screen')).toBeInTheDocument();
    await run(200);
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'failed');
    expect(keys()).toEqual(['phr:popros_rodzica']);
    // the panel opens where the database is described; the other tabs say so instead of nothing
    await openPanel();
    expect(screen.getByRole('button', { name: 'O aplikacji', pressed: true })).toBeInTheDocument();
    for (const tab of ['Postęp', 'Ustawienia']) {
      fireEvent.click(screen.getByRole('button', { name: tab }));
      await run(8100);
      expect(screen.getByRole('alert')).toHaveTextContent('Baza danych');
    }
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    // it answers again: the next ▶ works
    load.mockRestore();
    play();
    await run(1500);
    expect(screen.getByTestId('session-screen')).toBeInTheDocument();
    expect(screen.queryByTestId('start-notice')).toBeNull();
  });

  it('a database that stops answering during a task ends on Start, not on a dead screen', async () => {
    const { repository, keys } = await setup();
    play();
    await run(1200);
    await run(450);
    vi.spyOn(repository, 'commit').mockReturnValue(new Promise(() => undefined));
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByTestId('intro-letter'));
    await run(7900);
    expect(screen.getByTestId('session-screen')).toBeInTheDocument();
    await run(200);
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'failed');
    expect(keys().at(-1)).toBe('phr:popros_rodzica');
  });

  it('a gate left without an answer keeps the problem that ▶ met', async () => {
    await setup({ audio: false });
    play();
    await run(1600);
    fireEvent.pointerDown(screen.getByTestId('parent-lock'), { pointerId: 1, button: 0 });
    await run(3100);
    fireEvent.click(screen.getByTestId('gate-close'));
    await run(50);
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'needsParent');
    await openPanel();
    expect(screen.getByTestId('recordings-counter')).toBeInTheDocument();
  });

  it('the notice about missing recordings goes away once the parent opened the panel', async () => {
    await setup({ audio: false });
    play();
    await run(1500);
    await run(50);
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'needsParent');
    fireEvent.pointerDown(screen.getByTestId('parent-lock'), { pointerId: 1, button: 0 });
    await run(3100);
    passGate();
    // the panel opens where the missing recordings are
    expect(screen.getByTestId('recordings-counter')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    await run(50);
    expect(screen.queryByTestId('start-notice')).toBeNull();
    // but nothing was recorded, and Start still says so
    expect(screen.getByTestId('start-recordings')).toBeInTheDocument();
  });

  it('Start tells the parent that the next step waits for recordings, until they exist', async () => {
    let recorded = false;
    const { nextDay } = await setup({
      playedToday: true,
      oneADay: true,
      audio: (key) => key !== 'ph:u' || recorded,
    });
    // today's session ran with A; the next step, U, has no sound yet
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'doneForToday');
    expect(screen.getByTestId('start-recordings')).toHaveTextContent('Nagrania');
    await openPanel();
    expect(screen.getByTestId('recordings-counter')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Postęp' }));
    await run(50);
    expect(screen.getByTestId('progress-waiting')).toBeInTheDocument();
    recorded = true;
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    await run(50);
    expect(screen.queryByTestId('start-recordings')).toBeNull();
    nextDay();
    setVisible('hidden');
    setVisible('visible');
    await run(50);
    expect(screen.queryByTestId('start-notice')).toBeNull();
    // with the sound there the panel opens on the progress again, without the note
    await openPanel();
    expect(screen.getByTestId('progress-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('progress-waiting')).toBeNull();
  });

  it('does not ask for recordings before the recorded keys are loaded', async () => {
    const { repository, renderAgain } = await setup();
    let answer: ((keys: []) => void) | undefined;
    vi.spyOn(repository, 'listRecordingKeys').mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const load = vi.spyOn(repository, 'loadSnapshot');
    cleanup();
    await renderAgain();
    expect(load).not.toHaveBeenCalled();
    answer?.([]);
    await run(50);
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('start-recordings')).toBeNull();
  });

  it('resumed on another day: today’s session starts, yesterday’s does not go on', async () => {
    const { nextDay, repository } = await setup();
    play();
    await run(1200);
    setVisible('hidden');
    nextDay();
    await run(1000);
    setVisible('visible');
    fireEvent.click(screen.getByTestId('resume-session'));
    await run(1500);
    expect(screen.queryByTestId('session-paused')).toBeNull();
    expect(screen.getByTestId('exercise')).toBeInTheDocument();
    expect(await sessions(repository)).toEqual(['2026-12-21#1', '2026-12-22#1']);
  });

  it('without recordings the phrase for the parent is heard to its end', async () => {
    const { keys, cut } = await setup({ audio: false });
    play();
    await run(3000);
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'needsParent');
    expect(keys().at(-1)).toBe('phr:popros_rodzica');
    expect(cut).toEqual([]);
  });

  /** The first session is short: answers everything right. */
  const playToReward = async () => {
    play();
    await run(1200);
    for (let i = 0; i < 30 && screen.queryByTestId('reward-screen') === null; i++) {
      const exercise = screen.queryByTestId('exercise');
      if (exercise?.dataset.exercise === 'E1_INTRO_LETTER') {
        for (let t = 0; t < 3; t++) fireEvent.click(screen.getByTestId('intro-letter'));
      } else if (exercise?.dataset.exercise === 'E9_TRACE_LETTER') {
        await writeLetter(exercise);
      } else if (exercise?.dataset.ready === 'true') {
        const right = exercise.querySelector(`[data-item="${exercise.dataset.target ?? ''}"]`);
        if (right) fireEvent.click(right);
      }
      await run(1500);
    }
    expect(screen.getByTestId('reward-screen')).toBeInTheDocument();
  };

  it('a double tap that closes the reward does not start the next session', async () => {
    const { keys, repository } = await setup();
    await playToReward();
    await run(3000);
    expect(keys().at(-1)).toBe('phr:do_zobaczenia');
    fireEvent.click(screen.getByTestId('reward-screen'));
    play();
    await run(50);
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
    expect(screen.getByTestId('open-album')).toContainElement(screen.getByTestId('sticker-0'));
    expect(await sessions(repository)).toEqual(['2026-12-21#1']);
    await run(350);
    play();
    expect(screen.getByTestId('session-screen')).toBeInTheDocument();
  });

  it('the reward waits for the child when the app is hidden', async () => {
    const { keys } = await setup({ oneADay: true });
    await playToReward();
    setVisible('hidden');
    const before = keys().length;
    await run(60_000);
    expect(screen.getByTestId('reward-screen')).toBeInTheDocument();
    expect(keys()).toHaveLength(before);
    setVisible('visible');
    await run(100);
    // from the beginning, with the same sticker
    expect(keys().at(-1)).toBe('phr:dostajesz_naklejke');
    expect(screen.getByTestId('sticker-0')).toBeInTheDocument();
    await run(3000);
    expect(keys().at(-1)).toBe('phr:do_jutra');
    await run(3000);
    expect(screen.getByTestId('start-notice')).toHaveAttribute('data-notice', 'doneForToday');
  });
});
