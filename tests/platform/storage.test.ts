import { describe, expect, it, vi } from 'vitest';
import { getStorageInfo, requestPersistentStorage } from '../../src/platform/storage';

const nav = (storage: unknown) => ({ storage }) as unknown as Navigator;

describe('requestPersistentStorage', () => {
  it('reports granted / denied', async () => {
    await expect(
      requestPersistentStorage(nav({ persist: vi.fn(() => Promise.resolve(true)) })),
    ).resolves.toBe('granted');
    await expect(
      requestPersistentStorage(nav({ persist: vi.fn(() => Promise.resolve(false)) })),
    ).resolves.toBe('denied');
  });

  it('reports unsupported without the Storage API', async () => {
    await expect(requestPersistentStorage(nav(undefined))).resolves.toBe('unsupported');
  });

  it('treats a thrown error as denied', async () => {
    await expect(
      requestPersistentStorage(nav({ persist: vi.fn(() => Promise.reject(new Error('x'))) })),
    ).resolves.toBe('denied');
  });
});

describe('getStorageInfo', () => {
  it('collects persisted flag and usage estimate', async () => {
    const info = await getStorageInfo(
      nav({
        persisted: () => Promise.resolve(true),
        estimate: () => Promise.resolve({ usage: 1024, quota: 2048 }),
      }),
    );
    expect(info).toEqual({ persisted: true, usageBytes: 1024, quotaBytes: 2048 });
  });

  it('returns nulls when the API is missing', async () => {
    await expect(getStorageInfo(nav(undefined))).resolves.toEqual({
      persisted: null,
      usageBytes: null,
      quotaBytes: null,
    });
  });
});
