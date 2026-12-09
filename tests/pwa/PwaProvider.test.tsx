import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PwaProvider } from '../../src/pwa/PwaProvider';
import { usePwaStatus } from '../../src/pwa/pwaStatus';
import { stub } from './registerSWStub';

const HOUR_MS = 60 * 60 * 1000;

/** Stands in for the parent panel's "install update" button. */
function Probe() {
  const { applyUpdate } = usePwaStatus();
  return (
    <button type="button" onClick={() => void applyUpdate()}>
      install
    </button>
  );
}

/** Renders the provider and lets the (stubbed) registration finish. */
function renderRegistered() {
  const registration = { update: vi.fn(() => Promise.resolve()) };
  const view = render(
    <PwaProvider>
      <Probe />
    </PwaProvider>,
  );
  stub.options?.onRegisteredSW?.('sw.js', registration as unknown as ServiceWorkerRegistration);
  return { registration, view };
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
}

describe('PwaProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
    stub.options = undefined;
  });

  it('checks for an update when the app becomes visible (iOS resumes without navigating) and every hour', () => {
    const { registration } = renderRegistered();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(registration.update).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(HOUR_MS);
    expect(registration.update).toHaveBeenCalledTimes(2);
  });

  it('does not check when the app is hidden', () => {
    const { registration } = renderRegistered();
    setVisibility('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(registration.update).not.toHaveBeenCalled();
  });

  it('does not check while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { registration } = renderRegistered();
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(HOUR_MS);
    expect(registration.update).not.toHaveBeenCalled();
  });

  it('stops checking after unmount', () => {
    const { registration, view } = renderRegistered();
    view.unmount();
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(HOUR_MS);
    expect(registration.update).not.toHaveBeenCalled();
  });

  it('installs the waiting version with a reload when the parent asks for it', () => {
    renderRegistered();
    fireEvent.click(screen.getByRole('button', { name: 'install' }));
    expect(stub.updateServiceWorker).toHaveBeenCalledTimes(1);
    expect(stub.updateServiceWorker).toHaveBeenCalledWith(true);
  });
});
