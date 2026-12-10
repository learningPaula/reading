import { createContext, useContext, useSyncExternalStore } from 'react';
import type { DbStatus, DbStatusSource, Repository } from './types';

const OPENING: DbStatus = { kind: 'opening' };
const NO_REPOSITORY: DbStatusSource = {
  getStatus: () => OPENING,
  subscribe: () => () => undefined,
};

/** The app's repository, provided once in main.tsx. Tests may leave it out. */
export const RepositoryContext = createContext<Repository | null>(null);

/** The database status for the parent panel; re-renders when it changes. */
export function useDbStatus(): DbStatus {
  const source = useContext(RepositoryContext) ?? NO_REPOSITORY;
  return useSyncExternalStore(source.subscribe, source.getStatus);
}
