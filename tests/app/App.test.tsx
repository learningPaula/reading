import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../src/app/App';

describe('App', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts on the Start screen and opens the parent screen after a 3 s hold', () => {
    render(<App />);
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByTestId('parent-lock'));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('parent-screen')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
  });

  it('always renders the portrait overlay (CSS decides visibility)', () => {
    render(<App />);
    expect(screen.getByTestId('rotate-overlay')).toBeInTheDocument();
  });
});
