import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../src/audio/audioContext', () => ({
  isAudioPrepared: vi.fn(() => false),
  prepareAudio: vi.fn(),
  unlockAudio: vi.fn(() => Promise.resolve('running')),
  useAudioState: vi.fn(() => 'suspended'),
}));
vi.mock('../../src/audio/chime', () => ({ playChime: vi.fn(() => true) }));
vi.mock('../../src/platform/display', () => ({
  enterFullscreen: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../../src/platform/orientation', () => ({
  tryLockLandscape: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../../src/platform/storage', () => ({
  requestPersistentStorage: vi.fn(() => Promise.resolve('granted')),
}));
const wakeLock = { request: vi.fn(), release: vi.fn() };
vi.mock('../../src/platform/wakeLock', () => ({ screenWakeLock: () => wakeLock }));

import { StartScreen } from '../../src/screens/StartScreen';
import { isAudioPrepared, prepareAudio, unlockAudio } from '../../src/audio/audioContext';
import { playChime } from '../../src/audio/chime';
import { enterFullscreen } from '../../src/platform/display';
import { tryLockLandscape } from '../../src/platform/orientation';
import { requestPersistentStorage } from '../../src/platform/storage';

const PLAY = { name: 'Zaczynamy!' };

describe('StartScreen', () => {
  beforeEach(() => {
    vi.mocked(isAudioPrepared).mockReturnValue(false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the mascot and one big play button', async () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    expect(screen.getByTestId('mascot')).toBeInTheDocument();
    expect(await screen.findByRole('button', PLAY)).toBeInTheDocument();
    expect(screen.getAllByRole('button', PLAY)).toHaveLength(1);
    expect(screen.getByTestId('start-screen')).toHaveAttribute('data-audio-state', 'suspended');
  });

  it('starts everything that needs a user gesture synchronously on tap, fullscreen last', async () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', PLAY));
    expect(unlockAudio).toHaveBeenCalledTimes(1);
    expect(requestPersistentStorage).toHaveBeenCalledTimes(1);
    expect(enterFullscreen).toHaveBeenCalledTimes(1);
    // requestFullscreen may consume the user activation, so it must come after the audio unlock.
    const firstCall = (fn: { mock: { invocationCallOrder: number[] } }) =>
      fn.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
    expect(firstCall(vi.mocked(unlockAudio))).toBeLessThan(firstCall(vi.mocked(enterFullscreen)));
    expect(firstCall(vi.mocked(requestPersistentStorage))).toBeLessThan(
      firstCall(vi.mocked(enterFullscreen)),
    );
    // The screen wake lock needs the activation too (iOS), so it also precedes fullscreen.
    expect(wakeLock.request).toHaveBeenCalledTimes(1);
    expect(firstCall(wakeLock.request)).toBeLessThan(firstCall(vi.mocked(enterFullscreen)));
    // Let the tap's async continuation settle inside the test (act environment).
    await waitFor(() => expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy'));
  });

  it('makes the mascot happy at once, without waiting for audio (SPEC §9: reaction < 100 ms)', async () => {
    vi.mocked(unlockAudio).mockReturnValueOnce(new Promise(() => {}));
    render(<StartScreen onOpenParent={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', PLAY));
    expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy');
  });

  it('makes the mascot happy first, so nothing failing later in the tap can stop it', async () => {
    // React reports an error thrown by a handler as a window "error" event.
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      event.preventDefault();
      errors.push(event.error);
    };
    window.addEventListener('error', onError);
    vi.mocked(unlockAudio).mockImplementationOnce(() => {
      throw new Error('audio broke');
    });
    try {
      render(<StartScreen onOpenParent={() => undefined} />);
      fireEvent.click(await screen.findByRole('button', PLAY));
      expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy');
      expect(errors).toEqual([expect.objectContaining({ message: 'audio broke' })]);
    } finally {
      window.removeEventListener('error', onError);
    }
  });

  it('then locks landscape, plays the chime and makes the mascot happy', async () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', PLAY));
    expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy');
    // The lock and the chime follow once the fullscreen and audio promises settle.
    await waitFor(() => {
      expect(tryLockLandscape).toHaveBeenCalledTimes(1);
      expect(playChime).toHaveBeenCalledTimes(1);
    });
  });

  describe('▶ appears only once the audio context is prepared (SPEC §9: reaction < 100 ms)', () => {
    // The first `new AudioContext()` blocks the main thread (135+ ms in Chromium): a tap landing
    // on ▶ meanwhile would wait for it. It must run neither in the mount effect (that can precede
    // the first paint) nor in a frame callback (that runs just before the paint), but in a task
    // after the frame. Frames are driven by hand here, timers are fake.
    let frames: FrameRequestCallback[];
    beforeEach(() => {
      frames = [];
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
        frames.push(callback),
      );
      vi.stubGlobal('cancelAnimationFrame', () => undefined);
    });
    afterEach(() => {
      cleanup();
      vi.useRealTimers();
    });

    const playButton = () => screen.queryByRole('button', PLAY);
    const runFrame = () =>
      act(() => {
        for (const callback of frames.splice(0)) callback(performance.now());
      });
    const runTimers = (ms: number) =>
      act(() => {
        vi.advanceTimersByTime(ms);
      });

    it('is not there at first paint, while the mascot already is', () => {
      render(<StartScreen onOpenParent={() => undefined} />);
      expect(screen.getByTestId('mascot')).toBeInTheDocument();
      expect(playButton()).toBeNull();
      runFrame();
      expect(prepareAudio).not.toHaveBeenCalled();
      expect(playButton()).toBeNull();
    });

    it('appears right after the task that created the audio context', () => {
      render(<StartScreen onOpenParent={() => undefined} />);
      runFrame();
      expect(playButton()).toBeNull();
      runTimers(0);
      expect(prepareAudio).toHaveBeenCalledTimes(1);
      expect(playButton()).toBeInTheDocument();
      // Once per mount, not on every render.
      fireEvent.click(screen.getByRole('button', PLAY));
      expect(prepareAudio).toHaveBeenCalledTimes(1);
    });

    it('appears even when preparing the audio throws', () => {
      vi.mocked(prepareAudio).mockImplementationOnce(() => {
        throw new Error('no audio output');
      });
      render(<StartScreen onOpenParent={() => undefined} />);
      runFrame();
      expect(playButton()).toBeNull();
      act(() => {
        expect(() => vi.advanceTimersByTime(0)).toThrow('no audio output');
      });
      expect(playButton()).toBeInTheDocument();
    });

    it('is there at once when the context already exists (back from the parent panel)', () => {
      vi.mocked(isAudioPrepared).mockReturnValue(true);
      render(<StartScreen onOpenParent={() => undefined} />);
      expect(playButton()).toBeInTheDocument();
    });

    it('fades in when it appears later, but not when it is there at once', () => {
      render(<StartScreen onOpenParent={() => undefined} />);
      runFrame();
      runTimers(0);
      expect(playButton()).toHaveAttribute('data-appear', 'fade');
      cleanup();
      vi.mocked(isAudioPrepared).mockReturnValue(true);
      render(<StartScreen onOpenParent={() => undefined} />);
      expect(playButton()).toBeInTheDocument();
      expect(playButton()).not.toHaveAttribute('data-appear');
    });

    it('appears after 1 s anyway when no frame comes (none while the page is hidden)', () => {
      render(<StartScreen onOpenParent={() => undefined} />);
      runTimers(999);
      expect(playButton()).toBeNull();
      runTimers(1);
      expect(playButton()).toBeInTheDocument();
      expect(prepareAudio).not.toHaveBeenCalled();
    });
  });
});
