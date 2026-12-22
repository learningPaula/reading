import { createContext, useContext, useSyncExternalStore } from 'react';
import type { AudioKey } from '../content/types';
import type { RecordingKey, Repository } from '../storage/types';
import { withLimit } from '../storage/withLimit';
import { getAudioContext, setAudioSessionType } from './audioContext';
import { BUNDLED_AUDIO } from './bundled';
import { createAudioPlayer, type AudioPlayer } from './player';
import { recordTake, type TakeResult } from './recorder';
import { createRecordingStore, type RecordingStore } from './recordingStore';

/** Hooks of one take for the recordings panel: the countdown, the level meter, "cancel". */
export interface TakeHooks {
  beforeStart: () => Promise<void>;
  onLevel: (levelDb: number) => void;
  signal: AbortSignal;
}

export interface AudioServices {
  player: AudioPlayer;
  recordings: RecordingStore;
  /** Records one take with the device microphone. Call it from a tap. */
  record: (hooks: TakeHooks) => Promise<TakeResult>;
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
    isBundled: (key) => BUNDLED_AUDIO.has(key as AudioKey),
    fetchFile: fetchAppFile,
    getRecording: (key: RecordingKey) => withLimit(repository.getRecording(key)),
  });
  const recordings = createRecordingStore(repository, (key) => {
    player.forget(key);
  });
  const record = (hooks: TakeHooks) =>
    recordTake({
      mediaDevices: typeof navigator === 'undefined' ? undefined : navigator.mediaDevices,
      MediaRecorder: typeof MediaRecorder === 'undefined' ? undefined : MediaRecorder,
      getContext: () => getAudioContext(),
      createOfflineContext:
        typeof OfflineAudioContext === 'undefined'
          ? undefined
          : (length, sampleRate) => new OfflineAudioContext(1, length, sampleRate),
      setSessionType: (type) => {
        setAudioSessionType(type);
      },
      stopPlayback: () => {
        player.stopAll();
      },
      ...hooks,
    });
  return { player, recordings, record };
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
