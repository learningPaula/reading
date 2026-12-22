import { useCallback, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { PwaStatusContext, type PwaStatus } from './pwaStatus';
import type { Updates } from './updates';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Registers the service worker and tells the app about its updates. The tablet app may stay open
 * for days, and an installed iOS app resumes without a navigation, so the browser never looks for
 * a new version by itself: we do it hourly and when the app becomes visible.
 */
export function PwaProvider({ updates, children }: { updates: Updates; children: ReactNode }) {
  const { offlineReady, update } = useSyncExternalStore(updates.subscribe, updates.getSnapshot);

  useEffect(() => {
    void updates.start();
    const interval = window.setInterval(() => void updates.check(), UPDATE_CHECK_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void updates.check();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [updates]);

  // Always the same function: the parent panel checks in an effect that depends on it.
  const checkForUpdate = useCallback(() => void updates.check(), [updates]);
  const value = useMemo<PwaStatus>(
    () => ({ offlineReady, update, applyUpdate: updates.apply, checkForUpdate }),
    [offlineReady, update, updates, checkForUpdate],
  );

  return <PwaStatusContext.Provider value={value}>{children}</PwaStatusContext.Provider>;
}
