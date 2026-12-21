import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../src/audio/audioContext', () => ({
  isAudioPrepared: vi.fn(() => true),
  prepareAudio: vi.fn(),
  unlockAudio: vi.fn(() => Promise.resolve('running')),
  useAudioState: vi.fn(() => 'running'),
  getAudioContext: vi.fn(() => null),
}));
vi.mock('../../src/platform/display', () => ({
  enterFullscreen: vi.fn(() => Promise.resolve(false)),
}));
vi.mock('../../src/platform/storage', () => ({
  requestPersistentStorage: vi.fn(() => Promise.resolve('granted')),
}));

import { App } from '../../src/app/App';
import { AudioServicesContext, type AudioServices } from '../../src/audio/audioServices';
import type { AudioPlayer } from '../../src/audio/player';
import { createRecordingStore } from '../../src/audio/recordingStore';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type { AudioAvailability } from '../../src/engine/types';
import { openSession, type RunnerDeps } from '../../src/session/runner';
import { addDays } from '../../src/engine/dates';
import { answerLikeScreen } from '../session/answerTask.helper';
import { RunnerDepsContext } from '../../src/session/runnerDeps';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { RepositoryContext } from '../../src/storage/repositoryContext';

const SLOW = { timeout: 8000 };
const allAudio: AudioAvailability = { has: () => true, isRecorded: () => true };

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

/** Plays `days` whole sessions through the runner (all answers right), from 2026-12-01 on. */
async function primeDays(repository: ReturnType<typeof createMemoryRepository>, days: number) {
  let now = Date.UTC(2026, 11, 1, 9);
  for (let d = 0; d < days; d++) {
    const today = addDays('2026-12-01', d);
    const deps: RunnerDeps = {
      repository,
      ctx: { index: indexContent(curriculum), params: DEFAULT_ENGINE_PARAMS, audio: allAudio },
      now: () => (now += 1000),
      today: () => today,
      seed: () => d + 1,
    };
    const handle = await openSession(deps);
    if (!handle) throw new Error('no session');
    for (let step = await handle.next(0); step.kind === 'task'; step = await handle.next(0)) {
      await handle.answer(answerLikeScreen(step.task, handle.id, today, now));
    }
    await handle.finish();
  }
}

async function setup(audio: AudioAvailability, primedDays = 0) {
  const repository = createMemoryRepository();
  await repository.open();
  await primeDays(repository, primedDays);
  const player = fakePlayer();
  const recordings = createRecordingStore(repository, () => undefined);
  const services: AudioServices = { player, recordings, record: vi.fn() };
  let now = Date.UTC(2026, 11, 21, 9);
  const deps: RunnerDeps = {
    repository,
    ctx: { index: indexContent(curriculum), params: DEFAULT_ENGINE_PARAMS, audio },
    now: () => (now += 500),
    today: () => '2026-12-21',
    seed: () => 7,
  };
  render(
    <RepositoryContext.Provider value={repository}>
      <AudioServicesContext.Provider value={services}>
        <RunnerDepsContext.Provider value={deps}>
          <App />
        </RunnerDepsContext.Provider>
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>,
  );
  return { repository, player };
}

/** Answers the task on screen right, the way a child would tap. */
async function answerShownTask(): Promise<string> {
  const exercise = await screen.findByTestId('exercise', {}, SLOW);
  const kind = exercise.dataset.exercise ?? '';
  let last = exercise;
  const target = exercise.dataset.target ?? '';
  switch (kind) {
    case 'E1_INTRO_LETTER': {
      const touches = Number(exercise.dataset.touches);
      for (let i = 0; i < touches; i++) {
        fireEvent.click(screen.getByTestId('intro-letter'));
        await act(() => Promise.resolve());
      }
      break;
    }
    case 'E6_BUILD_WORD': {
      const used = new Set<Element>();
      for (const part of (exercise.dataset.parts ?? '').split(' ')) {
        const tile = [...exercise.querySelectorAll(`[data-item="${part}"]`)].find(
          (t) => !used.has(t),
        );
        if (!tile) throw new Error(`no tile ${part}`);
        used.add(tile);
        fireEvent.click(tile);
        await act(() => Promise.resolve());
      }
      break;
    }
    default: {
      if (kind === 'E4_BLEND') {
        fireEvent.click(screen.getByTestId('blend-arrow'));
        await waitFor(() => expect(screen.queryByTestId('blend-arrow')).toBeNull(), SLOW);
      }
      const current = await screen.findByTestId('exercise');
      last = current;
      await waitFor(() => expect(current.dataset.ready).toBe('true'), SLOW);
      const right = current.querySelector(`[data-item="${target}"]`);
      if (!right) throw new Error(`no option ${target} in ${kind}`);
      fireEvent.click(right);
    }
  }
  // the screen of the next task (or the reward) replaces this one
  await waitFor(() => expect(last.isConnected).toBe(false), SLOW);
  return kind;
}

describe('a whole session through the screens', () => {
  it('greets, runs the tasks, shows the reward and then the day is done', async () => {
    const { repository, player } = await setup(allAudio);
    fireEvent.click(await screen.findByRole('button', { name: 'Zaczynamy!' }));
    expect(await screen.findByTestId('session-screen')).toBeInTheDocument();
    await waitFor(
      () => expect(player.playSequence).toHaveBeenCalledWith(['phr:czesc', 'phr:poczytamy']),
      SLOW,
    );

    const done: string[] = [];
    while (!screen.queryByTestId('reward-screen')) {
      done.push(await answerShownTask());
      await waitFor(
        () =>
          expect(
            screen.queryByTestId('exercise') ?? screen.queryByTestId('reward-screen'),
          ).not.toBeNull(),
        SLOW,
      );
    }
    expect(done[0]).toBe('E1_INTRO_LETTER');

    const reward = screen.getByTestId('reward-screen');
    await waitFor(() => expect(reward.dataset.canClose).toBe('true'), SLOW);
    expect(player.playSequence).toHaveBeenCalledWith(['phr:do_jutra'], 400);
    fireEvent.click(reward);

    expect(await screen.findByTestId('start-notice', {}, SLOW)).toHaveAttribute(
      'data-notice',
      'doneForToday',
    );
    const snapshot = await repository.loadSnapshot('2026-01-01');
    expect(snapshot.sessions).toHaveLength(1);
    expect(snapshot.sessions[0]?.endedAt).not.toBeNull();
    expect(snapshot.sessions[0]?.tasks).toBe(done.length);

    fireEvent.click(screen.getByRole('button', { name: 'Zaczynamy!' }));
    expect(player.play).toHaveBeenCalledWith('phr:dzis_juz_cwiczylismy');
    expect(screen.queryByTestId('session-screen')).toBeNull();
  }, 30_000);

  it('without any recording the child is sent to the parent and nothing is stored', async () => {
    const { repository, player } = await setup({ has: () => false, isRecorded: () => false });
    fireEvent.click(await screen.findByRole('button', { name: 'Zaczynamy!' }));
    expect(await screen.findByTestId('start-notice', {}, SLOW)).toHaveAttribute(
      'data-notice',
      'needsParent',
    );
    expect(player.play).toHaveBeenCalledWith('phr:popros_rodzica');
    expect((await repository.loadSnapshot('2026-01-01')).sessions).toEqual([]);
  });

  it.each([
    [12, ['E2_FIND_LETTER', 'E3_FIRST_LETTER', 'E4_BLEND', 'E5_FIND_SYLLABLE', 'E6_BUILD_WORD']],
    [20, ['E7_READ_MATCH']],
  ])(
    'after %i days the other exercise screens run too: %j',
    async (days, expected) => {
      await setup(allAudio, days);
      fireEvent.click(await screen.findByRole('button', { name: 'Zaczynamy!' }));
      const kinds = new Set<string>();
      while (!screen.queryByTestId('reward-screen')) {
        kinds.add(await answerShownTask());
        await waitFor(
          () =>
            expect(
              screen.queryByTestId('exercise') ?? screen.queryByTestId('reward-screen'),
            ).not.toBeNull(),
          SLOW,
        );
      }
      expect([...kinds]).toEqual(expect.arrayContaining(expected));
    },
    60_000,
  );
});
