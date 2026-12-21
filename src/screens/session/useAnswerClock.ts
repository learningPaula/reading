import { useCallback, useEffect, useRef } from 'react';
import { useSessionUi } from './sessionUi';

/**
 * When the child could start answering: the end of the first whole prompt, and again after a pause
 * (time in the background is not thinking time). Repeats of the prompt do not move it, so
 * responseMs keeps the whole time the child needed.
 */
export function useAnswerClock() {
  const { paused, now } = useSessionUi();
  const started = useRef(false);
  useEffect(() => {
    if (paused) started.current = false;
  }, [paused]);

  /** Call when a prompt ended; `start` gets the time when the clock (re)starts. */
  return useCallback(
    (start: (at: number) => void) => {
      if (started.current) return;
      started.current = true;
      start(now());
    },
    [now],
  );
}
