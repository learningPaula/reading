import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FakeContext } from './fakeAudio';

const context = new FakeContext();
vi.mock('../../src/audio/audioContext', () => ({
  getAudioContext: () => context.asContext(),
  setAudioSessionType: () => undefined,
}));

import { createAudioServices } from '../../src/audio/audioServices';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { DB_LIMIT_MS } from '../../src/storage/withLimit';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('a sound that waits for a database without an answer ends as missing', async () => {
  const repository = createMemoryRepository();
  repository.getRecording = () => new Promise(() => undefined);
  const { player } = createAudioServices(repository);
  const played = player.play('ph:m');
  const ended = vi.fn();
  void played.then(ended);
  await vi.advanceTimersByTimeAsync(DB_LIMIT_MS - 100);
  expect(ended).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200);
  await expect(played).resolves.toBe('missing');
});
