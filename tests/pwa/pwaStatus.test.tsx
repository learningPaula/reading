import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PwaStatusContext, usePwaStatus, type PwaStatus } from '../../src/pwa/pwaStatus';

function Probe() {
  const status = usePwaStatus();
  return <p data-testid="probe">{`${status.offlineReady}/${status.update}`}</p>;
}

describe('usePwaStatus', () => {
  it('defaults to "nothing known yet" outside a provider', () => {
    render(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('false/unknown');
  });

  it('reads the provided status', () => {
    const value: PwaStatus = {
      offlineReady: true,
      update: 'ready',
      applyUpdate: () => undefined,
      checkForUpdate: () => undefined,
    };
    render(
      <PwaStatusContext.Provider value={value}>
        <Probe />
      </PwaStatusContext.Provider>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent('true/ready');
  });
});
