import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../src/app/App';
import { passGate } from '../gate.helper';
import { __resetAudioForTests } from '../../src/audio/audioContext';
import { CLICK_WAIT_MS } from '../../src/platform/taps';

describe('App', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reacts to ▶ even when the browser refuses to create an AudioContext', () => {
    class RefusingAudioContext {
      constructor() {
        throw new DOMException('refused', 'NotSupportedError');
      }
    }
    vi.stubGlobal('AudioContext', RefusingAudioContext);
    __resetAudioForTests();
    render(<App />);
    // One frame, then the task that prepares the audio and shows ▶.
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Zaczynamy!' }));
    expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy');
    expect(screen.getByTestId('start-screen')).toHaveAttribute('data-audio-state', 'unsupported');
  });

  it('starts on the Start screen and opens the parent screen after a 3 s hold', () => {
    render(<App />);
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByTestId('parent-lock'));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    passGate();
    expect(screen.getByTestId('parent-screen')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
    // The first visit prepared the audio, so ▶ is there at once, without waiting for a frame.
    expect(screen.getByRole('button', { name: 'Zaczynamy!' })).toBeInTheDocument();
  });

  it('a long press counts as a tap for the child, not in the parent area', () => {
    const longPress = (el: HTMLElement) => {
      fireEvent.pointerDown(el, { pointerType: 'touch', pointerId: 1 });
      act(() => {
        vi.advanceTimersByTime(900);
      });
      fireEvent.contextMenu(el);
      fireEvent.pointerUp(el, { pointerType: 'touch', pointerId: 1 }); // and no click after it
      act(() => {
        vi.advanceTimersByTime(CLICK_WAIT_MS);
      });
    };
    render(<App />);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    longPress(screen.getByTestId('play-button'));
    expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy');
    fireEvent.pointerDown(screen.getByTestId('parent-lock'));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    passGate();
    longPress(screen.getByRole('button', { name: 'Wróć' }));
    expect(screen.getByTestId('parent-screen')).toBeInTheDocument();
  });

  it('always renders the portrait overlay (CSS decides visibility)', () => {
    render(<App />);
    expect(screen.getByTestId('rotate-overlay')).toBeInTheDocument();
  });
});
