import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { PwaStatusContext, type PwaStatus } from './pwaStatus';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Registers the service worker in "prompt" mode: a new version is downloaded in the
 * background but activated only when the parent presses "install update".
 * The tablet app may stay open for days, so we also check hourly and when it becomes visible.
 */
export function PwaProvider({ children }: { children: ReactNode }) {
  const registrationRef = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration;
    },
  });

  const checkForUpdate = useCallback(async () => {
    const registration = registrationRef.current;
    if (!registration || !navigator.onLine) return;
    try {
      await registration.update();
    } catch {
      // Offline or server hiccup: the next check will retry.
    }
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => void checkForUpdate(), UPDATE_CHECK_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkForUpdate();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [checkForUpdate]);

  const value = useMemo<PwaStatus>(
    () => ({
      offlineReady,
      needRefresh,
      applyUpdate: () => updateServiceWorker(true),
      checkForUpdate,
    }),
    [offlineReady, needRefresh, updateServiceWorker, checkForUpdate],
  );

  return <PwaStatusContext.Provider value={value}>{children}</PwaStatusContext.Provider>;
}
