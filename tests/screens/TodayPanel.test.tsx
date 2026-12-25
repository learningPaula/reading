import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { TodayPanel } from '../../src/screens/parent/TodayPanel';
import { openSession, type RunnerDeps } from '../../src/session/runner';
import { RunnerDepsContext } from '../../src/session/runnerDeps';
import { updateSettings } from '../../src/session/settings';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import type { Repository, Settings } from '../../src/storage/types';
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

/** The child has finished `sessions` today, and left the next one when `left`. */
async function setup(settings: Partial<Settings>, sessions: number, left = false) {
  const repository = createMemoryRepository();
  await repository.open();
  await updateSettings(repository, settings);
  const deps = depsFor(repository);
  for (let played = 0; played < sessions; played++) {
    const handle = await openSession(deps);
    if (!handle) throw new Error('no session');
    for (let step = await handle.next(0); step.kind === 'task'; step = await handle.next(0)) {
      await handle.answer(answerLikeScreen(step.task, handle.id, '2026-12-21', deps.now()));
    }
    await handle.finish();
  }
  if (left) await (await openSession(deps))?.next(0);
  render(
    <RunnerDepsContext.Provider value={deps}>
      <TodayPanel version={0} />
    </RunnerDepsContext.Provider>,
  );
  return repository;
}

describe('TodayPanel without a limit', () => {
  it.each([
    [0, false, 'regular', 'Dziś jeszcze żadnej – dziecko zaczyna ją przyciskiem ▶.'],
    [0, true, 'resume', 'Przerwana – ▶ wznowi ją od miejsca przerwania.'],
    [1, false, 'regular', 'Ukończone: 1. ▶ zaczyna następną.'],
    [3, false, 'regular', 'Ukończone: 3. ▶ zaczyna następną.'],
    [2, true, 'resume', 'Ukończone: 2. Następna przerwana – ▶ wznowi ją od miejsca przerwania.'],
  ])('%i finished, one left: %s', async (sessions, left, today, text) => {
    await setup({}, sessions, left);
    const status = await screen.findByTestId('today-status');
    expect(status).toHaveAttribute('data-today', today);
    expect(status).toHaveTextContent(text);
    expect(screen.queryByTestId('allow-extra')).toBeNull();
  });
});

describe('TodayPanel with one session a day', () => {
  const ONE = { oneSessionADay: true };

  it('shows that today’s session has not run yet, without the extra-session button', async () => {
    await setup(ONE, 0);
    expect(await screen.findByTestId('today-status')).toHaveAttribute('data-today', 'regular');
    expect(screen.queryByTestId('allow-extra')).toBeNull();
  });

  it('after today’s session the parent can allow an extra one', async () => {
    await setup(ONE, 1);
    expect(await screen.findByTestId('today-status')).toHaveAttribute('data-today', 'doneForToday');
    fireEvent.click(screen.getByTestId('allow-extra'));
    await waitFor(() =>
      expect(screen.getByTestId('today-status')).toHaveAttribute('data-today', 'extra'),
    );
  });

  it('says when the extra session could not be stored, and the button works again', async () => {
    const repository = await setup(ONE, 1);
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
        <TodayPanel version={0} />
      </RunnerDepsContext.Provider>,
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('after the extra session there is no button that would do nothing', async () => {
    await setup({ ...ONE, extraSessionDate: '2026-12-21' }, 2);
    expect(await screen.findByTestId('today-status')).toHaveTextContent('dodatkowa też już była');
    expect(screen.queryByTestId('allow-extra')).toBeNull();
  });
});
