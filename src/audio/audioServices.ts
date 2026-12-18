import { createContext, useContext, useSyncExternalStore } from 'react';
import type { AudioKey } from '../content/types';
import type { RecordingKey, Repository } from '../storage/types';
import { getAudioContext } from './audioContext';
import { BUNDLED_AUDIO } from './bundled';
import { createAudioPlayer, type AudioPlayer } from './player';
import { createRecordingStore, type RecordingStore } from './recordingStore';

export interface AudioServices {
  player: AudioPlayer;
  recordings: RecordingStore;
}

/** Fetches a generated file from the app's own origin (precached by the service worker). */
async function fetchAppFile(path: string): Promise<ArrayBuffer> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
  if (!response.ok) throw new Error(`HTTP ${String(response.status)} for ${path}`);
  return response.arrayBuffer();
}

/** The app's player and recording store over the repository (created once in main.tsx). */
export function createAudioServices(repository: Repository): AudioServices {
  const player = createAudioPlayer({
    // Never the first construction in practice: the Start screen prepares the context.
    getContext: () => getAudioContext(),
    isBundled: (key: AudioKey) => BUNDLED_AUDIO.has(key),
    fetchFile: fetchAppFile,
    getRecording: (key: RecordingKey) => repository.getRecording(key),
  });
  const recordings = createRecordingStore(repository, (key) => {
    if (!key.startsWith('rec:')) player.forget(key as AudioKey);
  });
  return { player, recordings };
}

export const AudioServicesContext = createContext<AudioServices | null>(null);

export function useAudioServices(): AudioServices {
  const services = useContext(AudioServicesContext);
  if (!services) throw new Error('AudioServicesContext is missing');
  return services;
}

/** The parent's recorded keys; re-renders when they change. */
export function useRecordedKeys(): ReadonlySet<RecordingKey> {
  const { recordings } = useAudioServices();
  return useSyncExternalStore(recordings.subscribe, recordings.getKeys);
}
