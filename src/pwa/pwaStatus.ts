import { createContext, useContext } from 'react';
import type { UpdateSnapshot } from './updates';

export interface PwaStatus extends UpdateSnapshot {
  /** Reloads the page with the new version. From the parent panel only (SPEC §9). */
  applyUpdate: () => void;
  checkForUpdate: () => void;
}

export const PwaStatusContext = createContext<PwaStatus>({
  offlineReady: false,
  update: 'unknown',
  applyUpdate: () => undefined,
  checkForUpdate: () => undefined,
});

export function usePwaStatus(): PwaStatus {
  return useContext(PwaStatusContext);
}
