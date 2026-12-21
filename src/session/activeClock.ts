/**
 * Active session time (G25): runs only while the page is visible and the session is not paused.
 * Hiding the page pauses it and calls `onHidden`; it starts again only on resume() (the child taps
 * the pause screen), so time on that screen does not count either. A clock created on a hidden
 * page starts paused and calls `onHidden` at once.
 */
export interface ActiveClock {
  activeMs(): number;
  running(): boolean;
  pause(): void;
  resume(): void;
  dispose(): void;
}

export interface ActiveClockDeps {
  /** Active time already spent (SessionState.activeMs after a reload). */
  startMs: number;
  now: () => number;
  doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
  onHidden?: () => void;
}

export function createActiveClock(deps: ActiveClockDeps): ActiveClock {
  let banked = deps.startMs;
  let since: number | null = deps.doc.visibilityState === 'visible' ? deps.now() : null;

  const pause = () => {
    if (since === null) return;
    banked += Math.max(0, deps.now() - since);
    since = null;
  };
  const onVisibility = () => {
    if (deps.doc.visibilityState === 'visible') return;
    const wasRunning = since !== null;
    pause();
    if (wasRunning) deps.onHidden?.();
  };
  deps.doc.addEventListener('visibilitychange', onVisibility);
  // Created while the page is hidden (the session was still opening): paused from the start.
  if (since === null) deps.onHidden?.();

  return {
    activeMs: () => banked + (since === null ? 0 : Math.max(0, deps.now() - since)),
    running: () => since !== null,
    pause,
    resume: () => {
      if (since === null && deps.doc.visibilityState === 'visible') since = deps.now();
    },
    dispose: () => {
      pause();
      deps.doc.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
