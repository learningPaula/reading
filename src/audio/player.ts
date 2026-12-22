import type { AudioKey } from '../content/types';
import type { RecordingKey, RecordingRecord } from '../storage/types';
import { audioFilePath } from './audioFiles';
import { isRecordable } from './recordingList';

/** A content audio key, or a parent-only slot such as `rec:child_name`. */
export type PlayableKey = RecordingKey;

export type PlayResult = 'ended' | 'stopped' | 'missing' | 'unavailable';
export type SequenceResult = 'ended' | 'stopped' | 'unavailable';

export interface AudioPlayerDeps {
  /** The app's single AudioContext (null without Web Audio); never created here. */
  getContext: () => AudioContext | null;
  /** True when public/audio has a generated file for the key. */
  isBundled: (key: PlayableKey) => boolean;
  /** Fetches a file relative to the app's base URL, e.g. `audio/syllables/ma.mp3`. */
  fetchFile: (path: string) => Promise<ArrayBuffer>;
  getRecording: (key: RecordingKey) => Promise<Pick<RecordingRecord, 'bytes'> | undefined>;
  /** Waits between the sounds of a sequence (injected for tests). */
  wait?: (ms: number) => Promise<void>;
  /** Starts a timer and returns its cancel function (injected for tests). */
  setTimer?: (fn: () => void, ms: number) => () => void;
}

/**
 * A sound that has not reported its end this long after its duration is ended by the player: a
 * frozen or interrupted AudioContext (WebKit 263627, iOS after the background) may never fire
 * `ended`, and the session awaits every prompt.
 */
export const PLAY_END_GRACE_MS = 1500;

export interface AudioPlayer {
  /** Stops whatever plays, then plays the key; resolves when it ends or is interrupted. */
  play(key: PlayableKey): Promise<PlayResult>;
  /** Plays keys one after another with `gapMs` between them; a missing key is skipped. */
  playSequence(keys: readonly PlayableKey[], gapMs?: number): Promise<SequenceResult>;
  stopAll(): void;
  /** Loads and decodes ahead of time (SPEC §9: assets of the current step preloaded). */
  preload(keys: readonly PlayableKey[]): Promise<void>;
  /** Drops the decoded sound of a key, e.g. after the parent recorded or deleted it. */
  forget(key: PlayableKey): void;
  /** Voice volume, 0..1 (settings.volume). */
  setVolume(volume: number): void;
  /** Keys that had nothing to play since start (SPEC §7.1: shown to the parent). */
  missingKeys(): ReadonlySet<PlayableKey>;
  subscribeMissing(listener: () => void): () => void;
}

interface Playing {
  source: AudioBufferSourceNode;
  finish: (result: 'ended' | 'stopped') => void;
}

const defaultSetTimer = (fn: () => void, ms: number) => {
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
};

const defaultWait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Plays audio keys through Web Audio only (no <audio> elements, UWAGI G21). Sources in order: the
 * parent's recording, then the generated file (never for ph:*), then nothing (logged). One sound
 * at a time: a new play or sequence stops the previous one (SPEC §7.1).
 */
export function createAudioPlayer(deps: AudioPlayerDeps): AudioPlayer {
  const wait = deps.wait ?? defaultWait;
  const setTimer = deps.setTimer ?? defaultSetTimer;
  const cache = new Map<PlayableKey, Promise<AudioBuffer | null>>();
  const missing = new Set<PlayableKey>();
  const missingListeners = new Set<() => void>();
  let volume = 1;
  let gain: { context: AudioContext; node: GainNode } | null = null;
  let playing: Playing | null = null;
  let generation = 0;

  function voiceGain(context: AudioContext): GainNode {
    if (gain?.context !== context) {
      const node = context.createGain();
      node.gain.value = volume;
      node.connect(context.destination);
      gain = { context, node };
    }
    return gain.node;
  }

  function setMissing(key: PlayableKey, isMissing: boolean): void {
    if (missing.has(key) === isMissing) return;
    if (isMissing) missing.add(key);
    else missing.delete(key);
    for (const listener of missingListeners) listener();
  }

  async function decode(context: AudioContext, bytes: ArrayBuffer): Promise<AudioBuffer | null> {
    try {
      // decodeAudioData detaches its argument: decode a copy, keep the stored bytes intact.
      return await context.decodeAudioData(bytes.slice(0));
    } catch {
      return null;
    }
  }

  async function loadUncached(key: PlayableKey): Promise<AudioBuffer | null> {
    const context = deps.getContext();
    if (!context) return null;
    // Phrases do not wait for the database: „Poproś rodzica o pomoc” must be heard when it hangs.
    const recording = isRecordable(key)
      ? await deps.getRecording(key).catch(() => undefined)
      : undefined;
    if (recording) {
      const buffer = await decode(context, recording.bytes);
      if (buffer) return buffer;
    }
    const path =
      !key.startsWith('rec:') && deps.isBundled(key) ? audioFilePath(key as AudioKey) : null;
    if (path === null) return null;
    const bytes = await deps.fetchFile(path).catch(() => null);
    return bytes === null ? null : decode(context, bytes);
  }

  function load(key: PlayableKey): Promise<AudioBuffer | null> {
    let pending = cache.get(key);
    if (!pending) {
      pending = loadUncached(key).then((buffer) => {
        // Only successes are kept: a failed fetch (e.g. offline before precaching) is retried.
        if (buffer === null && cache.get(key) === pending) cache.delete(key);
        return buffer;
      });
      cache.set(key, pending);
    }
    return pending;
  }

  function stopCurrent(): void {
    const current = playing;
    if (!current) return;
    playing = null;
    current.source.onended = null;
    try {
      current.source.stop();
    } catch {
      // Already stopped.
    }
    current.finish('stopped');
  }

  async function playKey(key: PlayableKey, token: number): Promise<PlayResult> {
    const context = deps.getContext();
    if (!context || context.state === 'closed') return 'unavailable';
    if (context.state !== 'running') context.resume().catch(() => undefined);
    const buffer = await load(key);
    if (token !== generation) return 'stopped';
    if (!buffer) {
      setMissing(key, true);
      return 'missing';
    }
    setMissing(key, false);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(voiceGain(context));
    return new Promise<PlayResult>((resolve) => {
      let cancelGuard: () => void = () => undefined;
      const entry: Playing = {
        source,
        finish: (result) => {
          cancelGuard();
          resolve(result);
        },
      };
      source.onended = () => {
        if (playing === entry) playing = null;
        entry.finish('ended');
      };
      playing = entry;
      source.start();
      const seconds = Number.isFinite(buffer.duration) ? buffer.duration : 0;
      cancelGuard = setTimer(
        () => {
          if (playing !== entry) return;
          playing = null;
          source.onended = null;
          try {
            source.stop();
          } catch {
            // Already stopped.
          }
          entry.finish('ended');
        },
        seconds * 1000 + PLAY_END_GRACE_MS,
      );
    });
  }

  return {
    play(key) {
      generation += 1;
      stopCurrent();
      return playKey(key, generation);
    },

    async playSequence(keys, gapMs = 120) {
      generation += 1;
      const token = generation;
      stopCurrent();
      if (!deps.getContext()) return 'unavailable';
      await Promise.all(keys.map((key) => load(key)));
      for (const [i, key] of keys.entries()) {
        if (token !== generation) return 'stopped';
        const result = await playKey(key, token);
        if (result === 'stopped') return 'stopped';
        if (result === 'unavailable') return 'unavailable';
        if (i < keys.length - 1 && result === 'ended') await wait(gapMs);
      }
      return token === generation ? 'ended' : 'stopped';
    },

    stopAll() {
      generation += 1;
      stopCurrent();
    },

    async preload(keys) {
      await Promise.all(keys.map((key) => load(key)));
    },

    forget(key) {
      cache.delete(key);
      setMissing(key, false);
    },

    setVolume(next) {
      volume = Math.max(0, Math.min(1, next));
      if (gain) gain.node.gain.value = volume;
    },

    missingKeys: () => new Set(missing),

    subscribeMissing(listener) {
      missingListeners.add(listener);
      return () => {
        missingListeners.delete(listener);
      };
    },
  };
}
