import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AudioServicesContext, type AudioServices } from '../../src/audio/audioServices';
import { AlbumScreen, PAGE_SIZE } from '../../src/screens/album/AlbumScreen';
import { RunnerDepsContext, CONTENT_INDEX } from '../../src/session/runnerDeps';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { addDays } from '../../src/engine/dates';
import type { ItemId } from '../../src/engine/types';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { masteredItem, sessionRecord } from '../engine/fixtures';
import { createTimedPlayer } from '../session/timedPlayer';

async function open(
  sessions: number,
  mastered: readonly ItemId[] = ['letter:a', 'syl:ma'],
  dayDone = false,
) {
  const repository = createMemoryRepository();
  await repository.open();
  for (let d = 0; d < sessions; d++) {
    const date = addDays('2026-10-01', d);
    await repository.commit({
      session: sessionRecord({ id: `${date}#1`, date, kind: 'regular', endedAt: d + 1 }),
      progress: d === 0 ? mastered.map((id) => masteredItem(id)) : [],
    });
  }
  const { player, keys } = createTimedPlayer(500);
  const onClose = vi.fn();
  render(
    <AudioServicesContext.Provider value={{ player } as unknown as AudioServices}>
      <RunnerDepsContext.Provider
        value={{
          repository,
          ctx: {
            index: CONTENT_INDEX,
            params: DEFAULT_ENGINE_PARAMS,
            audio: { has: () => true, isRecorded: () => true },
          },
          now: () => 0,
          today: () => '2026-12-21',
          seed: () => 1,
        }}
      >
        <AlbumScreen dayDone={dayDone} onClose={onClose} />
      </RunnerDepsContext.Provider>
    </AudioServicesContext.Provider>,
  );
  await vi.waitFor(() =>
    expect(screen.getByTestId('album-screen')).toHaveAttribute('data-ready', 'true'),
  );
  return { keys, onClose };
}

const stickers = () =>
  within(screen.getByRole('list', { name: 'Naklejki za sesje' })).queryAllByRole('img');

describe('AlbumScreen', () => {
  it('opened by ▶ on a day that is done it says so; by its own button it is silent', async () => {
    const { keys } = await open(3, [], true);
    expect(keys()).toEqual(['phr:dzis_juz_cwiczylismy']);
    cleanup();
    expect((await open(3)).keys()).toEqual([]);
  });

  it('shows letters and stickers, without the words of the pictures', async () => {
    await open(3);
    expect(stickers()).toHaveLength(3);
    const letters = screen.getByRole('list', { name: 'Naklejki z literkami' });
    expect(within(letters).getAllByRole('img')).toHaveLength(1);
    expect(letters).toHaveTextContent(/^A$/);
    expect(within(letters).getAllByRole('listitem')).toHaveLength(39);
    expect(stickers().every((s) => s.getAttribute('aria-label') === 'Naklejka')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Następna strona' })).toBeNull();
  });

  it('a letter whose small shape is mastered too shows both (Z5)', async () => {
    await open(1, ['letter:a', 'small:a', 'letter:o', 'letter:ł', 'small:l']);
    const { getAllByRole } = within(screen.getByRole('list', { name: 'Naklejki z literkami' }));
    expect(getAllByRole('img').map((sticker) => sticker.textContent)).toEqual(['Aa', 'O', 'Łł']);
  });

  it('opens at the newest page; the arrows turn the pages', async () => {
    await open(PAGE_SIZE + 2);
    expect(stickers()).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Następna strona' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Poprzednia strona' }));
    expect(stickers()).toHaveLength(PAGE_SIZE);
    expect(screen.getByTestId('sticker-0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Poprzednia strona' })).toBeDisabled();
  });
});
