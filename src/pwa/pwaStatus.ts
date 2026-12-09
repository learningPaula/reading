import { createContext, useContext } from 'react';

export interface PwaStatus {
  /** True right after the first install: the app shell is cached and will open offline. */
  offlineReady: boolean;
  /** A new version is downloaded and waiting. Apply it from the parent screen only (SPEC §9). */
  needRefresh: boolean;
  applyUpdate: () => Promise<void>;
  checkForUpdate: () => Promise<void>;
}

export const PwaStatusContext = createContext<PwaStatus>({
  offlineReady: false,
  needRefresh: false,
  applyUpdate: () => Promise.resolve(),
  checkForUpdate: () => Promise.resolve(),
});

export function usePwaStatus(): PwaStatus {
  return useContext(PwaStatusContext);
}
