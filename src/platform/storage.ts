export type PersistResult = 'granted' | 'denied' | 'unsupported';

export interface StorageInfo {
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
}

/** Asks the browser not to evict our IndexedDB data (progress, the parent's recordings). */
export async function requestPersistentStorage(nav: Navigator = navigator): Promise<PersistResult> {
  const storage = nav.storage as StorageManager | undefined;
  if (!storage || typeof storage.persist !== 'function') return 'unsupported';
  try {
    return (await storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function getStorageInfo(nav: Navigator = navigator): Promise<StorageInfo> {
  const storage = nav.storage as StorageManager | undefined;
  const info: StorageInfo = { persisted: null, usageBytes: null, quotaBytes: null };
  if (!storage) return info;
  try {
    if (typeof storage.persisted === 'function') info.persisted = await storage.persisted();
  } catch {
    // leave null
  }
  try {
    if (typeof storage.estimate === 'function') {
      const estimate = await storage.estimate();
      info.usageBytes = estimate.usage ?? null;
      info.quotaBytes = estimate.quota ?? null;
    }
  } catch {
    // leave null
  }
  return info;
}
