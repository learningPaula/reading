import { describe, expect, it, vi } from 'vitest';
import { tryLockLandscape } from '../../src/platform/orientation';

const withOrientation = (orientation: unknown) =>
  ({ screen: { orientation } }) as unknown as Window;

describe('tryLockLandscape', () => {
  it('locks to landscape when supported', async () => {
    const lock = vi.fn(() => Promise.resolve());
    await expect(tryLockLandscape(withOrientation({ lock }))).resolves.toBe(true);
    expect(lock).toHaveBeenCalledWith('landscape');
  });

  it('returns false when the lock is rejected (e.g. not fullscreen)', async () => {
    const lock = vi.fn(() => Promise.reject(new Error('NotSupportedError')));
    await expect(tryLockLandscape(withOrientation({ lock }))).resolves.toBe(false);
  });

  it('returns false when the API is missing (iOS)', async () => {
    await expect(tryLockLandscape(withOrientation({}))).resolves.toBe(false);
    await expect(tryLockLandscape({ screen: {} } as unknown as Window)).resolves.toBe(false);
  });
});
