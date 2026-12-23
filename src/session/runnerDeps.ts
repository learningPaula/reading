import { createContext, useContext } from 'react';
import { BUNDLED_AUDIO } from '../audio/bundled';
import type { RecordingStore } from '../audio/recordingStore';
import { curriculum } from '../content/curriculum';
import { indexContent } from '../content/index';
import { DEFAULT_ENGINE_PARAMS } from '../engine/params';
import type { AudioAvailability } from '../engine/types';
import { localToday } from '../platform/clock';
import type { Repository } from '../storage/types';
import type { RunnerDeps } from './runner';
import type { WordStore } from './wordStore';

/** The index of the program, built once (pure data); WordStore adds the words of the parent. */
export const CONTENT_INDEX = indexContent(curriculum);

/** What can be played now: the parent's recordings as they are at each call, plus the files. */
function liveAvailability(recordings: Pick<RecordingStore, 'getKeys'>): AudioAvailability {
  return {
    isRecorded: (key) => recordings.getKeys().has(key),
    has: (key) => recordings.getKeys().has(key) || BUNDLED_AUDIO.has(key),
  };
}

/** The app's runner dependencies: real time, the local day and a random seed (main.tsx). */
export function createAppRunnerDeps(
  repository: Repository,
  recordings: Pick<RecordingStore, 'getKeys'>,
  words: Pick<WordStore, 'getIndex' | 'load'>,
): RunnerDeps {
  return {
    repository,
    ready: () => words.load(),
    ctx: {
      get index() {
        return words.getIndex();
      },
      params: DEFAULT_ENGINE_PARAMS,
      audio: liveAvailability(recordings),
    },
    now: () => Date.now(),
    today: () => localToday(),
    seed: () => Math.floor(Math.random() * 2 ** 31),
  };
}

export const RunnerDepsContext = createContext<RunnerDeps | null>(null);

export function useRunnerDeps(): RunnerDeps {
  const deps = useContext(RunnerDepsContext);
  if (!deps) throw new Error('RunnerDepsContext is missing');
  return deps;
}
