import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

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

import { allAudio, answerShownTask, setup, SLOW } from './sessionFlow.helper';

describe('a whole session through the screens', () => {
  it('greets, runs the tasks, shows the reward, and then ▶ has another session', async () => {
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
    expect(player.playSequence).toHaveBeenCalledWith(['phr:dostajesz_naklejke'], 200);
    expect(player.play).toHaveBeenCalledWith('phr:do_zobaczenia');
    fireEvent.click(reward);

    // the sticker is on the cover of the album now
    expect(await screen.findByTestId('open-album', {}, SLOW)).toContainElement(
      screen.getByTestId('sticker-0'),
    );
    expect(screen.queryByTestId('start-notice')).toBeNull();
    const snapshot = await repository.loadSnapshot('2026-01-01');
    expect(snapshot.sessions).toHaveLength(1);
    expect(snapshot.sessions[0]?.endedAt).not.toBeNull();
    expect(snapshot.sessions[0]?.tasks).toBe(done.length);

    await waitFor(() => {
      // a tap right after the reward was closed does not count
      fireEvent.click(screen.getByRole('button', { name: 'Zaczynamy!' }));
      expect(screen.getByTestId('session-screen')).toBeInTheDocument();
    }, SLOW);
    expect(await screen.findByTestId('exercise', {}, SLOW)).toBeInTheDocument();
    const { sessions } = await repository.loadSnapshot('2026-01-01');
    expect(sessions.map((s) => [s.id, s.endedAt === null])).toEqual([
      ['2026-12-21#1', false],
      ['2026-12-21#2', true],
    ]);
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
});
