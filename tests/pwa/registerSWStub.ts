import { vi, type Mock } from 'vitest';
import type { RegisterSWOptions } from 'virtual:pwa-register/react';

/**
 * Stand-in for vite-plugin-pwa's virtual module, which exists only in the app build
 * (aliased in vitest.config.ts). Records what PwaProvider registered with.
 */
export const stub: {
  options: RegisterSWOptions | undefined;
  updateServiceWorker: Mock<(reloadPage?: boolean) => Promise<void>>;
} = {
  options: undefined,
  updateServiceWorker: vi.fn(() => Promise.resolve()),
};

export function useRegisterSW(options?: RegisterSWOptions) {
  stub.options = options;
  return {
    offlineReady: [false, () => undefined] as const,
    needRefresh: [false, () => undefined] as const,
    updateServiceWorker: stub.updateServiceWorker,
  };
}
