import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { playSfx, sfxDurationMs, type SfxKind } from '../../audio/sfx';
import type { PlayableKey } from '../../audio/player';
import type { TaskResult } from '../../engine/types';
import { useSessionUi } from './sessionUi';

/** No answer for this long after the prompt ended: the prompt is repeated (SPEC §4, G25). */
export const IDLE_MS = 8000;
/**
 * The same for a sentence (E8). A beginner needs 1.5-2 s for a syllable, and most sentences have five or
 * six: after 8 s the voice would talk over the reading, and after 30 s show the answer.
 */
export const SENTENCE_IDLE_MS = 20_000;
/** After the feedback sequence (G28). */
export const AFTER_FEEDBACK_MS = 300;
/** Feedback never holds the next task longer than this after the tap (G28), praise excepted. */
export const MAX_FEEDBACK_MS = 2000;
/** Praise starts only this early in the feedback; once started it is not cut (all are < 0.8 s). */
export const PRAISE_BEFORE_MS = 1600;
/** Between two sounds of the feedback: as long as the player waits between keys of one sequence. */
const SOUND_GAP_MS = 120;
const PRAISE_MAX_MS = 1000;
/**
 * A tap this soon after a task appeared was meant for the previous one (a child taps fast):
 * nobody has heard the prompt yet, so it is no answer.
 */
export const SETTLE_MS = 400;
/**
 * Idle repeats in one task after which the session rests (about 2 minutes, with a sentence 5): nobody
 * is there. The wake lock would keep the screen on and the mascot talking all night, and the first tap in the
 * morning would count for the day before.
 */
export const IDLE_REPEATS_BEFORE_REST = 12;

export interface Feedback {
  effect: SfxKind | null;
  /** The last tile's own sound (E6), the sentence (E8). MAX_FEEDBACK_MS counts from its end. */
  lead?: readonly PlayableKey[];
  keys: readonly PlayableKey[];
  praise?: PlayableKey | null;
}

/**
 * Sound and timing of one task screen. Every call made after the task is finished or gone, while
 * the session is paused, or after a newer say() is a no-op: the next task's sounds are never cut
 * by an old continuation and nothing speaks behind the pause screen (G25).
 */
export function useTaskRuntime(onDone: () => void) {
  const { player, paused, saveAnswer, now, rest } = useSessionUi();
  const generation = useRef(0);
  const animation = useRef(0);
  const mounted = useRef(true);
  const finished = useRef(false);
  const pausedRef = useRef(paused);
  const idleTimer = useRef<number | undefined>(undefined);
  /** The feedback on the screen: `heard` once its element (letter, syllable, word) was played. */
  const feedback = useRef<{ complete: () => void; heard: boolean } | null>(null);
  /** When the task appeared, or came back from the pause screen. */
  const settleFrom = useRef(0);
  const idleRepeats = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current += 1;
      window.clearTimeout(idleTimer.current);
    };
  }, []);

  // Before the task's own effects: a replay requested together with the end of the pause runs.
  useLayoutEffect(() => {
    pausedRef.current = paused;
    if (!paused) {
      settleFrom.current = now();
      idleRepeats.current = 0;
      return;
    }
    generation.current += 1;
    window.clearTimeout(idleTimer.current);
    feedback.current?.complete(); // hiding the app ends the feedback, also between its sounds
  }, [now, paused]);

  const live = useCallback(() => mounted.current && !finished.current && !pausedRef.current, []);

  const wait = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      }),
    [],
  );

  /**
   * Plays keys; resolves true when they ended (or cannot be played at all) and nothing newer
   * started meanwhile; false when they were interrupted, so the caller must not go on.
   */
  const say = useCallback(
    async (keys: readonly PlayableKey[]): Promise<boolean> => {
      if (!live()) return false;
      const mine = ++generation.current;
      if (keys.length > 0 && (await player.playSequence(keys)) === 'stopped') return false;
      return live() && mine === generation.current;
    },
    [live, player],
  );

  /** A silent gap in a chain of say() calls; false when something newer started meanwhile. */
  const gap = useCallback(
    async (ms: number): Promise<boolean> => {
      const mine = generation.current;
      await wait(ms);
      return live() && mine === generation.current;
    },
    [live, wait],
  );

  /**
   * A picture that moves by itself, beside the voice: `draw` gets the time since the beginning, once a
   * frame, until it returns false. Resolves true at its end; false when the pause, the end of the task,
   * stillness() or a newer one stopped it.
   */
  const animate = useCallback(
    (draw: (ms: number) => boolean) =>
      new Promise<boolean>((resolve) => {
        const mine = ++animation.current;
        let start: number | null = null;
        const frame = (at: number) => {
          start ??= at;
          if (!live() || mine !== animation.current) resolve(false);
          else if (draw(at - start)) window.requestAnimationFrame(frame);
          else resolve(true);
        };
        window.requestAnimationFrame(frame);
      }),
    [live],
  );
  const stillness = useCallback(() => {
    animation.current += 1;
  }, []);

  /** Stops the voice and every running chain, e.g. before the effect of a wrong answer. */
  const hush = useCallback(() => {
    generation.current += 1;
    window.clearTimeout(idleTimer.current);
    player.stopAll();
  }, [player]);

  /** Plays an effect; true when the voice may follow it (gap). */
  const sfx = useCallback(
    (kind: SfxKind): Promise<boolean> => {
      playSfx(kind);
      return gap(sfxDurationMs(kind) - 100);
    },
    [gap],
  );

  const stopIdle = useCallback(() => {
    window.clearTimeout(idleTimer.current);
  }, []);

  /** (Re)starts the idle timer; `onIdle` runs once when it fires. */
  const armIdle = useCallback(
    (onIdle: () => void, ms: number = IDLE_MS) => {
      window.clearTimeout(idleTimer.current);
      if (!live()) return;
      idleTimer.current = window.setTimeout(() => {
        if (!live()) return;
        idleRepeats.current += 1;
        if (idleRepeats.current > IDLE_REPEATS_BEFORE_REST) rest();
        else onIdle();
      }, ms);
    },
    [live, rest],
  );

  /**
   * Ends the task: the answer is stored at once, then the feedback plays, then AFTER_FEEDBACK_MS;
   * at most MAX_FEEDBACK_MS in all. skip() (a tap meanwhile) ends it earlier, hiding the app at
   * once. onDone runs once.
   */
  const finish = useCallback(
    (result: TaskResult, { effect, lead = [], keys, praise = null }: Feedback) => {
      if (finished.current) return;
      hush();
      finished.current = true;
      saveAnswer(result);
      let done = false;
      let cap: number | undefined;
      const complete = () => {
        if (done || !mounted.current) return;
        done = true;
        window.clearTimeout(cap);
        feedback.current = null;
        player.stopAll();
        onDone();
      };
      const shown = { complete, heard: false };
      feedback.current = shown;
      const over = () => done || !mounted.current;
      /** Plays keys; false when the feedback is over or was interrupted (then it completes). */
      const play = async (part: readonly PlayableKey[]): Promise<boolean> => {
        if (over()) return false;
        const stopped = async () =>
          part.length > 0 && (await player.playSequence(part)) === 'stopped';
        if (pausedRef.current || (await stopped())) {
          complete();
          return false;
        }
        return !over();
      };
      void (async () => {
        let startedAt = performance.now();
        if (lead.length === 0) cap = window.setTimeout(complete, MAX_FEEDBACK_MS);
        if (effect !== null) {
          playSfx(effect);
          await wait(sfxDurationMs(effect) - 100);
        }
        if (lead.length > 0) {
          if (!(await play(lead))) return;
          await wait(SOUND_GAP_MS); // "ta", "gazeta": without it one word, "tagazeta"
          startedAt = performance.now();
          cap = window.setTimeout(complete, MAX_FEEDBACK_MS);
        }
        if (!(await play(keys))) return;
        shown.heard = true;
        if (praise !== null && performance.now() - startedAt < PRAISE_BEFORE_MS) {
          window.clearTimeout(cap);
          cap = window.setTimeout(complete, SOUND_GAP_MS + PRAISE_MAX_MS);
          await wait(SOUND_GAP_MS);
          if (!(await play([praise]))) return;
        }
        await wait(AFTER_FEEDBACK_MS);
        complete();
      })();
    },
    [hush, onDone, player, saveAnswer, wait],
  );

  /**
   * A tap during the feedback skips the rest of it (G28), but never the element itself: the second
   * half of a double tap would cut the word that the child has just read. Returns true when the
   * tap was used up by the feedback, also when there was nothing to skip yet.
   */
  const skip = useCallback(() => {
    const shown = feedback.current;
    if (shown === null) return false;
    if (shown.heard) shown.complete();
    return true;
  }, []);

  /** True while a tap may still belong to the previous task or to ▶ on the pause screen. */
  const tooSoon = useCallback(() => now() - settleFrom.current < SETTLE_MS, [now]);

  /** True once finish() was called: the picture must not change any more. */
  const isFinished = useCallback(() => finished.current, []);

  return {
    say,
    gap,
    hush,
    sfx,
    animate,
    stillness,
    armIdle,
    stopIdle,
    finish,
    isFinished,
    skip,
    tooSoon,
  };
}
