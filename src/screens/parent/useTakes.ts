import { useEffect, useRef, useState } from 'react';
import { useAudioServices, useRecordedKeys } from '../../audio/audioServices';
import type { TakeResult } from '../../audio/recorder';
import { isRecordingBlocked } from '../../audio/recordingPolicy';
import { strings } from '../../content/strings.pl';
import { getDisplayMode } from '../../platform/display';
import { detectPlatform } from '../../platform/platform';
import { errorName, type RecordingKey } from '../../storage/types';
import { withLimit } from '../../storage/withLimit';

const s = strings.recordings;

/** One countdown step (3, 2, 1); tests pass 0. */
export const COUNTDOWN_MS = 700;

type Phase =
  | { kind: 'opening' }
  | { kind: 'countdown'; count: number }
  | { kind: 'speak' }
  | { kind: 'processing' };

interface ActiveTake {
  key: RecordingKey;
  phase: Phase;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function resultMessage(result: TakeResult): string | null {
  switch (result.kind) {
    case 'cancelled':
      return null;
    case 'undecodable':
      return s.results.undecodable;
    case 'saved':
      return s.results.saved;
    case 'nothing':
      return s.results.nothing;
    case 'denied':
      return s.results.denied;
    case 'unsupported':
      return s.results.unsupported;
    case 'failed':
      return s.results.failed(result.error);
  }
}

/** The recordings of a tab of the panel and its take: one at a time, for the rows (RecordingRow). */
export interface Takes {
  recorded: ReadonlySet<RecordingKey>;
  /** G22: a Safari tab on an iPad, whose recordings would never reach the app. */
  blocked: boolean;
  active: ActiveTake | null;
  /** dB of the microphone during a take. */
  level: number;
  messages: ReadonlyMap<RecordingKey, string>;
  /** The recording whose „Usuń” waits for a confirmation. */
  confirmKey: RecordingKey | null;
  setConfirmKey: (key: RecordingKey | null) => void;
  record: (key: RecordingKey) => void;
  play: (key: RecordingKey) => void;
  remove: (key: RecordingKey) => void;
  /** Ends the running take, whatever it is doing; nothing of it is saved. */
  cancel: () => void;
}

export function useTakes(countdownMs: number): Takes {
  const { player, recordings, record } = useAudioServices();
  const recorded = useRecordedKeys();
  const [active, setActive] = useState<ActiveTake | null>(null);
  const takeRef = useRef<AbortController | null>(null);
  const [level, setLevel] = useState(-Infinity);
  const [messages, setMessages] = useState<ReadonlyMap<RecordingKey, string>>(new Map());
  const [confirmKey, setConfirmKey] = useState<RecordingKey | null>(null);

  // Leaving the tab or the panel ends a running take, like leaving the app (record) or folding its
  // part away: it must not replace a good recording with the sounds of the room.
  useEffect(() => () => takeRef.current?.abort(), []);

  function setMessage(key: RecordingKey, message: string | null) {
    setMessages((previous) => {
      const next = new Map(previous);
      if (message === null) next.delete(key);
      else next.set(key, message);
      return next;
    });
  }

  function onRecord(key: RecordingKey) {
    // Visual reaction first (CLAUDE.md), then the microphone request inside this tap.
    setActive({ key, phase: { kind: 'opening' } });
    setMessage(key, null);
    setConfirmKey(null);
    setLevel(-Infinity);
    const controller = new AbortController();
    const { signal } = controller;
    takeRef.current = controller;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') controller.abort();
    };
    const take = record({
      beforeStart: async () => {
        // only from here on: the system's question about the microphone may hide the page
        document.addEventListener('visibilitychange', onVisibility);
        onVisibility();
        for (const count of [3, 2, 1]) {
          if (signal.aborted) return;
          setActive({ key, phase: { kind: 'countdown', count } });
          await wait(countdownMs);
        }
        if (!signal.aborted) setActive({ key, phase: { kind: 'speak' } });
      },
      onLevel: setLevel,
      signal,
    });
    void (async () => {
      try {
        const result = await take;
        if (result.kind === 'saved' && !signal.aborted) {
          setActive({ key, phase: { kind: 'processing' } });
          await withLimit(recordings.save(key, result.audio, Date.now()));
          if (!signal.aborted) void player.play(key);
        }
        setMessage(key, signal.aborted ? null : resultMessage(result));
      } catch (error) {
        setMessage(key, s.results.failed(errorName(error)));
      } finally {
        document.removeEventListener('visibilitychange', onVisibility);
        setActive(null);
      }
    })();
  }

  function onRemove(key: RecordingKey) {
    setConfirmKey(null);
    withLimit(recordings.remove(key)).then(
      () => {
        setMessage(key, null);
      },
      (error: unknown) => {
        setMessage(key, s.results.removeFailed(errorName(error)));
      },
    );
  }

  return {
    recorded,
    blocked: isRecordingBlocked(detectPlatform(), getDisplayMode(), import.meta.env.DEV),
    active,
    level,
    messages,
    confirmKey,
    setConfirmKey,
    record: onRecord,
    play: (key) => void player.play(key),
    remove: onRemove,
    cancel: () => takeRef.current?.abort(),
  };
}
