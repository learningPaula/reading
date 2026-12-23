import { useCallback, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { PwaStatusContext, type PwaStatus } from './pwaStatus';
import type { Updates } from './updates';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const RETRY_INTERVAL_MS = 30 * 1000;

/**
 * Registers the service worker and tells the app about its updates. The tablet app may stay open
 * for days, and an installed iOS app resumes without a navigation, so the browser never looks for
 * a new version by itself: we do it hourly, when the app becomes visible and when the network is
 * back.
 */
export function PwaProvider({ updates, children }: { updates: Updates; children: ReactNode }) {
  const { offlineReady, update } = useSyncExternalStore(updates.subscribe, updates.getSnapshot);

  // Always the same function: the parent panel checks in an effect that depends on it.
  const checkForUpdate = useCallback(() => void updates.check(), [updates]);

  useEffect(() => {
    void updates.start();
    const interval = window.setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', checkForUpdate);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', checkForUpdate);
    };
  }, [updates, checkForUpdate]);

  // One file of over 800 that does not come breaks the whole download off, and WebKit ends it
  // without a word when the page's process ends (little memory). The next one goes on from there,
  // and the parent was told only to leave the app open.
  const unfinished = update === 'failed' || (!offlineReady && update !== 'checking');
  useEffect(() => {
    if (!unfinished) return;
    const interval = window.setInterval(checkForUpdate, RETRY_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [unfinished, checkForUpdate]);

  const value = useMemo<PwaStatus>(
    () => ({ offlineReady, update, applyUpdate: updates.apply, checkForUpdate }),
    [offlineReady, update, updates, checkForUpdate],
  );

  return <PwaStatusContext.Provider value={value}>{children}</PwaStatusContext.Provider>;
}
