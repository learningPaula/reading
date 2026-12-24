import { vi } from 'vitest';
import type { AudioServices } from '../../src/audio/audioServices';
import type { AudioPlayer } from '../../src/audio/player';
import type { TakeResult } from '../../src/audio/recorder';
import { createRecordingStore } from '../../src/audio/recordingStore';
import type { Repository } from '../../src/storage/types';

export const WAV = { bytes: new ArrayBuffer(48), mimeType: 'audio/wav', durationMs: 400 };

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

/** The audio services of the panel; every take of the microphone gives `result`. */
export function recordingServices(
  repository: Repository,
  result: TakeResult = { kind: 'saved', audio: WAV },
) {
  const player = fakePlayer();
  const recordings = createRecordingStore(repository, (key) => {
    player.forget(key);
  });
  const record = vi.fn(async (hooks: Parameters<AudioServices['record']>[0]) => {
    await hooks.beforeStart();
    hooks.onLevel(-20);
    return result;
  });
  return { player, recordings, record };
}
