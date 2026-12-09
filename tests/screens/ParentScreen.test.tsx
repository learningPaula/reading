import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ParentScreen } from '../../src/screens/parent/ParentScreen';
import { PwaStatusContext, type PwaStatus } from '../../src/pwa/pwaStatus';

function renderWith(status: Partial<PwaStatus>, onClose = vi.fn()) {
  const value: PwaStatus = {
    offlineReady: false,
    needRefresh: false,
    applyUpdate: vi.fn(() => Promise.resolve()),
    checkForUpdate: vi.fn(() => Promise.resolve()),
    ...status,
  };
  render(
    <PwaStatusContext.Provider value={value}>
      <ParentScreen onClose={onClose} />
    </PwaStatusContext.Provider>,
  );
  return { value, onClose };
}

describe('ParentScreen', () => {
  it('shows the build version and closes with "Wróć"', () => {
    const { onClose } = renderWith({});
    expect(screen.getByText(/0\.0\.0-test/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers to install a waiting update only when there is one', () => {
    renderWith({});
    expect(screen.queryByRole('button', { name: 'Zainstaluj aktualizację' })).toBeNull();
  });

  it('installs the waiting update on request', () => {
    const { value } = renderWith({ needRefresh: true });
    fireEvent.click(screen.getByRole('button', { name: 'Zainstaluj aktualizację' }));
    expect(value.applyUpdate).toHaveBeenCalledTimes(1);
  });

  it('checks for an update as soon as it opens (iOS resumes apps without navigating)', () => {
    const { value } = renderWith({});
    expect(value.checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it('shows how the app is running (jsdom = plain browser tab on an unknown device)', () => {
    renderWith({});
    expect(screen.getByText('karta przeglądarki')).toBeInTheDocument();
    expect(screen.getByText('inne')).toBeInTheDocument();
  });
});
