import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ParentLockButton } from '../../src/app/ParentLockButton';

describe('ParentLockButton', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('unlocks only after being held for the whole hold time', () => {
    const onUnlock = vi.fn();
    render(<ParentLockButton onUnlock={onUnlock} holdMs={3000} />);
    fireEvent.pointerDown(screen.getByTestId('parent-lock'));
    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(onUnlock).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });

  it.each(['pointerUp', 'pointerLeave', 'pointerCancel'] as const)('cancels on %s', (eventName) => {
    const onUnlock = vi.fn();
    render(<ParentLockButton onUnlock={onUnlock} holdMs={3000} />);
    const button = screen.getByTestId('parent-lock');
    fireEvent.pointerDown(button);
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    fireEvent[eventName](button);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it('cancels touchstart, so lifting the finger after the hold does not click the new screen', () => {
    render(<ParentLockButton onUnlock={() => undefined} />);
    const event = new Event('touchstart', { bubbles: true, cancelable: true });
    screen.getByTestId('parent-lock').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('a click alone never unlocks', () => {
    const onUnlock = vi.fn();
    render(<ParentLockButton onUnlock={onUnlock} />);
    fireEvent.click(screen.getByTestId('parent-lock'));
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it('marks itself while held and shows an update badge on request', () => {
    render(<ParentLockButton onUnlock={() => undefined} badge />);
    const button = screen.getByTestId('parent-lock');
    expect(screen.getByTestId('parent-lock-badge')).toBeInTheDocument();
    fireEvent.pointerDown(button);
    expect(button).toHaveAttribute('data-holding', 'true');
    fireEvent.pointerUp(button);
    expect(button).not.toHaveAttribute('data-holding');
  });
});
