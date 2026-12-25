import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/audio/audioContext', () => ({ getAudioContext: vi.fn(() => null) }));

import { AudioServicesContext, type AudioServices } from '../../src/audio/audioServices';
import { RewardScreen } from '../../src/screens/reward/RewardScreen';
import type { SessionHandle } from '../../src/session/runner';
import { CONTENT_INDEX } from '../../src/session/runnerDeps';
import { DB_LIMIT_MS } from '../../src/storage/withLimit';
import { createTimedPlayer } from '../session/timedPlayer';

const run = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('RewardScreen', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('gives the sticker, then a letter sticker with its sound, then says goodbye', async () => {
    // one session a day, and this was the last one
    const { player, keys } = createTimedPlayer(500);
    const letter = CONTENT_INDEX.letters.get('letter:m');
    if (letter === undefined) throw new Error('content');
    const finish = vi.fn(() => Promise.reject(new Error('full')));
    const onClose = vi.fn();
    const prompt = ['phr:znasz_juz_literke', 'ph:m'];
    const handle = {
      sticker: () => 4,
      newLetters: () => [{ letter, prompt }],
      finish,
      lastToday: true,
    };
    render(
      <AudioServicesContext.Provider value={{ player } as unknown as AudioServices}>
        <RewardScreen handle={handle as unknown as SessionHandle} onClose={onClose} />
      </AudioServicesContext.Provider>,
    );
    await run(100);
    // even when the session could not be stored
    expect(screen.getByTestId('sticker-4')).toBeInTheDocument();
    expect(screen.queryByTestId('mastered-letter:m')).toBeNull();
    await run(2400);
    const album = screen.getByTestId('reward-album');
    expect(album).toContainElement(screen.getByTestId('sticker-4'));
    expect(screen.getByTestId('mastered-letter:m')).toHaveTextContent('M');
    expect(screen.queryByRole('img', { name: 'Do jutra' })).toBeNull();
    await run(2400);
    expect(album).toContainElement(screen.getByTestId('mastered-letter:m'));
    expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'waving');
    expect(screen.getByRole('img', { name: 'Do jutra' })).toBeInTheDocument();
    expect(keys()).toEqual([
      'phr:dostajesz_naklejke',
      'phr:znasz_juz_literke ph:m',
      'phr:do_jutra',
    ]);
    expect(onClose).not.toHaveBeenCalled();
    await run(3000);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('a mastered small letter completes the sticker of its capital (Z5)', async () => {
    const { player, keys } = createTimedPlayer(500);
    const letter = CONTENT_INDEX.letters.get('letter:m');
    const prompt = ['phr:znasz_juz_mala_literke', 'ph:m'];
    const handle = {
      sticker: () => 4,
      newLetters: () => [{ letter, small: 'm', prompt }],
      finish: () => Promise.resolve(),
    };
    render(
      <AudioServicesContext.Provider value={{ player } as unknown as AudioServices}>
        <RewardScreen handle={handle as unknown as SessionHandle} onClose={vi.fn()} />
      </AudioServicesContext.Provider>,
    );
    await run(2600);
    const sticker = screen.getByTestId('mastered-letter:m');
    expect(sticker).toHaveTextContent('Mm');
    expect(sticker).toHaveAccessibleName('Znasz już literkę M m');
    expect(keys()).toEqual(['phr:dostajesz_naklejke', 'phr:znasz_juz_mala_literke ph:m']);
  });

  it('does not send the child away until tomorrow when ▶ has another session', async () => {
    const { player, keys } = createTimedPlayer(500);
    const onClose = vi.fn();
    const handle = {
      sticker: () => 4,
      newLetters: () => [],
      finish: () => Promise.resolve(),
      lastToday: false,
    };
    render(
      <AudioServicesContext.Provider value={{ player } as unknown as AudioServices}>
        <RewardScreen handle={handle as unknown as SessionHandle} onClose={onClose} />
      </AudioServicesContext.Provider>,
    );
    await run(3100);
    expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'waving');
    expect(screen.queryByRole('img', { name: 'Do jutra' })).toBeNull();
    expect(keys()).toEqual(['phr:dostajesz_naklejke', 'phr:do_zobaczenia']);
    await run(2600);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('is shown and closes also when the database never answers', async () => {
    const { player, keys } = createTimedPlayer(500);
    const onClose = vi.fn();
    const finish = () => new Promise<void>(() => undefined);
    const handle = { sticker: () => 4, newLetters: () => [], finish, lastToday: true };
    render(
      <AudioServicesContext.Provider value={{ player } as unknown as AudioServices}>
        <RewardScreen handle={handle as unknown as SessionHandle} onClose={onClose} />
      </AudioServicesContext.Provider>,
    );
    await run(DB_LIMIT_MS + 100);
    expect(screen.getByTestId('sticker-4')).toBeInTheDocument();
    await run(6000);
    expect(keys()).toEqual(['phr:dostajesz_naklejke', 'phr:do_jutra']);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
