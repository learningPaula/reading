import { expect, it, vi } from 'vitest';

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

import { allAudio, playToReward, setup } from './sessionFlow.helper';

// One file per day count: Vitest runs files in parallel and a whole session takes a while.
it('after 20 days the other exercise screens run too', async () => {
  await setup(allAudio, 20);
  const kinds = await playToReward();
  expect([...kinds]).toEqual(expect.arrayContaining(['E7_READ_MATCH']));
}, 60_000);
