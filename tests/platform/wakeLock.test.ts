import { describe, expect, it, vi } from 'vitest';
import { createScreenWakeLock } from '../../src/platform/wakeLock';

function fakeSentinel() {
  const sentinel = {
    released: false,
    release: vi.fn(() => {
      sentinel.released = true;
      return Promise.resolve();
    }),
  };
  return sentinel;
}

function fakeNavigator(result: () => Promise<unknown> = () => Promise.resolve(fakeSentinel())) {
  const request = vi.fn((type: string) => {
    expect(type).toBe('screen');
    return result();
  });
  return { nav: { wakeLock: { request } } as unknown as Navigator, request };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createScreenWakeLock', () => {
  it('requests the screen lock synchronously, inside the tap', () => {
    const { nav, request } = fakeNavigator();
    createScreenWakeLock(nav).request();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('does not ask again while the lock is held or being requested', async () => {
    const { nav, request } = fakeNavigator();
    const lock = createScreenWakeLock(nav);
    lock.request();
    lock.request();
    await settle();
    lock.request();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('asks again once the system released the lock (the app went to the background)', async () => {
    const sentinel = fakeSentinel();
    const { nav, request } = fakeNavigator(() => Promise.resolve(sentinel));
    const lock = createScreenWakeLock(nav);
    lock.request();
    await settle();
    sentinel.released = true;
    lock.request();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('releases the held lock', async () => {
    const sentinel = fakeSentinel();
    const { nav } = fakeNavigator(() => Promise.resolve(sentinel));
    const lock = createScreenWakeLock(nav);
    lock.request();
    await settle();
    lock.release();
    expect(sentinel.release).toHaveBeenCalledTimes(1);
  });

  it('releases a lock granted after release() was called', async () => {
    const sentinel = fakeSentinel();
    const { nav } = fakeNavigator(() => Promise.resolve(sentinel));
    const lock = createScreenWakeLock(nav);
    lock.request();
    lock.release();
    await settle();
    expect(sentinel.release).toHaveBeenCalledTimes(1);
  });

  it('ignores a refusal (low battery, no activation) and may ask again later', async () => {
    let refuse = true;
    const { nav, request } = fakeNavigator(() =>
      refuse
        ? Promise.reject(new DOMException('no', 'NotAllowedError'))
        : Promise.resolve(fakeSentinel()),
    );
    const lock = createScreenWakeLock(nav);
    lock.request();
    await settle();
    refuse = false;
    lock.request();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('does nothing without the Wake Lock API or when request() throws', () => {
    expect(() => createScreenWakeLock({} as Navigator).request()).not.toThrow();
    expect(() => createScreenWakeLock({} as Navigator).release()).not.toThrow();
    const throwing = {
      wakeLock: {
        request: () => {
          throw new TypeError('x');
        },
      },
    } as unknown as Navigator;
    expect(() => createScreenWakeLock(throwing).request()).not.toThrow();
  });
});
