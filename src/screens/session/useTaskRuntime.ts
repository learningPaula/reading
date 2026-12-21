import { useCallback, useEffect, useRef } from 'react';
import { playSfx, sfxDurationMs, type SfxKind } from '../../audio/sfx';
import type { PlayableKey } from '../../audio/player';
import type { TaskResult } from '../../engine/types';
import { useSessionUi } from './sessionUi';

/** No answer for this long after the prompt ended: the prompt is repeated (SPEC §4, G25). */
export const IDLE_MS = 8000;
/** After the feedback sequence (G28). */
export const AFTER_FEEDBACK_MS = 300;
/** Feedback never holds the next task longer than this after the tap (G28). */
export const MAX_FEEDBACK_MS = 2000;

/**
 * Sound and timing of one task screen. Every call made after the task screen is gone (or after
 * a newer say()) is a no-op: the next task's sounds are never cut by an old continuation.
 */
export function useTaskRuntime(onDone: (result: TaskResult) => void) {
  const { player } = useSessionUi();
  const generation = useRef(0);
  const mounted = useRef(true);
  const finished = useRef(false);
  const idleTimer = useRef<number | undefined>(undefined);
  const skipFeedback = useRef<(() => void) | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current += 1;
      window.clearTimeout(idleTimer.current);
    };
  }, []);

  const wait = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      }),
    [],
  );

  /** Plays keys; resolves true when they ended and nothing newer was started meanwhile. */
  const say = useCallback(
    async (keys: readonly PlayableKey[]): Promise<boolean> => {
      const mine = ++generation.current;
      if (keys.length > 0) await player.playSequence(keys);
      return mounted.current && mine === generation.current;
    },
    [player],
  );

  const sfx = useCallback((kind: SfxKind) => {
    playSfx(kind);
  }, []);

  const stopIdle = useCallback(() => {
    window.clearTimeout(idleTimer.current);
  }, []);

  /** (Re)starts the idle timer; `onIdle` runs once when it fires. */
  const armIdle = useCallback((onIdle: () => void) => {
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => {
      if (mounted.current && !finished.current) onIdle();
    }, IDLE_MS);
  }, []);

  /**
   * Ends the task: optional effect, then the keys, then AFTER_FEEDBACK_MS; at most
   * MAX_FEEDBACK_MS after now. skip() (a tap meanwhile) ends it at once. onDone runs once.
   */
  const finish = useCallback(
    (result: TaskResult, keys: readonly PlayableKey[], effect: SfxKind | null) => {
      if (finished.current) return;
      finished.current = true;
      window.clearTimeout(idleTimer.current);
      let done = false;
      const complete = () => {
        if (done || !mounted.current) return;
        done = true;
        window.clearTimeout(cap);
        skipFeedback.current = null;
        player.stopAll();
        onDone(result);
      };
      const cap = window.setTimeout(complete, MAX_FEEDBACK_MS);
      skipFeedback.current = complete;
      if (effect !== null) playSfx(effect);
      void (async () => {
        if (effect !== null) await wait(sfxDurationMs(effect) - 100);
        if (!mounted.current || done) return;
        await player.playSequence(keys);
        await wait(AFTER_FEEDBACK_MS);
        complete();
      })();
    },
    [onDone, player, wait],
  );

  /** A tap during the feedback skips the rest of it (G28). Returns true when it did. */
  const skip = useCallback(() => {
    const s = skipFeedback.current;
    if (s === null) return false;
    s();
    return true;
  }, []);

  const isFinished = useCallback(() => finished.current, []);

  return { player, say, sfx, wait, armIdle, stopIdle, finish, skip, isFinished };
}
