import { expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
// The test files mock audioContext, display and storage (vi.mock is hoisted per test file).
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
import { writeLetter } from './writeLetter.helper';

export const SLOW = { timeout: 8000 };
export const allAudio: AudioAvailability = { has: () => true, isRecorded: () => true };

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

export async function setup(audio: AudioAvailability, primedDays = 0) {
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
export async function answerShownTask(): Promise<string> {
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
    case 'E9_TRACE_LETTER':
      await writeLetter(exercise);
      break;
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
        await waitFor(() => expect(screen.queryByTestId('blend')).toBeNull(), SLOW);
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

/** Starts today's session and answers every task right; returns the exercises that were shown. */
export async function playToReward(): Promise<Set<string>> {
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
  return kinds;
}
