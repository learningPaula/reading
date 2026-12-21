interface Sentinel {
  readonly released: boolean;
  release(): Promise<void>;
}

export interface ScreenWakeLock {
  /** Call synchronously in a tap handler: iOS grants the lock only with user activation. */
  request(): void;
  release(): void;
}

/**
 * Keeps the screen on during a session (UWAGI „Wake Lock”). Requested in the ▶ tap and again in
 * the tap that resumes the session after the background (the system releases the lock when the
 * page is hidden), released at „Do jutra”. A refusal (low battery, no activation) is ignored:
 * the parent can turn off Auto-Lock in Guided Access instead.
 */
export function createScreenWakeLock(nav: Navigator = navigator): ScreenWakeLock {
  let sentinel: Sentinel | null = null;
  let pending = false;
  let wanted = false;

  return {
    request() {
      const api = (nav as { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } }).wakeLock;
      if (!api || pending || (sentinel !== null && !sentinel.released)) return;
      wanted = true;
      pending = true;
      let granted: Promise<Sentinel>;
      try {
        granted = api.request('screen');
      } catch {
        pending = false;
        return;
      }
      granted.then(
        (lock) => {
          pending = false;
          if (wanted) sentinel = lock;
          else void lock.release().catch(() => undefined);
        },
        () => {
          pending = false;
        },
      );
    },
    release() {
      wanted = false;
      const lock = sentinel;
      sentinel = null;
      if (lock && !lock.released) void lock.release().catch(() => undefined);
    },
  };
}

let shared: ScreenWakeLock | null = null;

/** The app's one wake lock (created on first use, never at module load). */
export function screenWakeLock(): ScreenWakeLock {
  shared ??= createScreenWakeLock();
  return shared;
}
