import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { TodayPanel } from '../../src/screens/parent/TodayPanel';
import { openSession, type RunnerDeps } from '../../src/session/runner';
import { RunnerDepsContext } from '../../src/session/runnerDeps';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import type { Repository } from '../../src/storage/types';
import { answerLikeScreen } from '../session/answerTask.helper';

function depsFor(repository: Repository): RunnerDeps {
  let now = Date.UTC(2026, 11, 21, 9);
  return {
    repository,
    ctx: {
      index: indexContent(curriculum),
      params: DEFAULT_ENGINE_PARAMS,
      audio: { has: () => true, isRecorded: () => true },
    },
    now: () => (now += 1000),
    today: () => '2026-12-21',
    seed: () => 1,
  };
}

async function setup(playToday: boolean, extraPlayed = false) {
  const repository = createMemoryRepository();
  await repository.open();
  const deps = depsFor(repository);
  for (let played = 0; played < (extraPlayed ? 2 : playToday ? 1 : 0); played++) {
    if (played === 1) {
      const { settings } = await repository.loadSnapshot('2026-12-21');
      await repository.commit({ settings: { ...settings, extraSessionDate: '2026-12-21' } });
    }
    const handle = await openSession(deps);
    if (!handle) throw new Error('no session');
    for (let step = await handle.next(0); step.kind === 'task'; step = await handle.next(0)) {
      await handle.answer(answerLikeScreen(step.task, handle.id, '2026-12-21', deps.now()));
    }
    await handle.finish();
  }
  render(
    <RunnerDepsContext.Provider value={deps}>
      <TodayPanel />
    </RunnerDepsContext.Provider>,
  );
  return repository;
}

describe('TodayPanel', () => {
  it('shows that today’s session has not run yet, without the extra-session button', async () => {
    await setup(false);
    expect(await screen.findByTestId('today-status')).toHaveAttribute('data-today', 'regular');
    expect(screen.queryByTestId('allow-extra')).toBeNull();
  });

  it('after today’s session the parent can allow an extra one', async () => {
    await setup(true);
    expect(await screen.findByTestId('today-status')).toHaveAttribute('data-today', 'doneForToday');
    fireEvent.click(screen.getByTestId('allow-extra'));
    await waitFor(() =>
      expect(screen.getByTestId('today-status')).toHaveAttribute('data-today', 'extra'),
    );
  });

  it('says when the extra session could not be stored, and the button works again', async () => {
    const repository = await setup(true);
    vi.spyOn(repository, 'commit').mockRejectedValueOnce(
      new DOMException('full', 'QuotaExceededError'),
    );
    fireEvent.click(await screen.findByTestId('allow-extra'));
    expect(await screen.findByRole('alert')).toHaveTextContent('QuotaExceededError');
    expect(screen.getByTestId('today-status')).toHaveAttribute('data-today', 'doneForToday');
    fireEvent.click(screen.getByTestId('allow-extra'));
    await waitFor(() =>
      expect(screen.getByTestId('today-status')).toHaveAttribute('data-today', 'extra'),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says when the data cannot be read, instead of showing nothing', async () => {
    const repository = createMemoryRepository();
    vi.spyOn(repository, 'loadSnapshot').mockRejectedValue(new DOMException('x', 'UnknownError'));
    render(
      <RunnerDepsContext.Provider value={depsFor(repository)}>
        <TodayPanel />
      </RunnerDepsContext.Provider>,
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('after the extra session there is no button that would do nothing', async () => {
    await setup(true, true);
    expect(await screen.findByTestId('today-status')).toHaveTextContent('dodatkowa też już była');
    expect(screen.queryByTestId('allow-extra')).toBeNull();
  });
});
