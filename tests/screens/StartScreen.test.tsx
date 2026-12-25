import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../src/audio/audioContext', () => ({
  isAudioPrepared: vi.fn(() => false),
  prepareAudio: vi.fn(),
  unlockAudio: vi.fn(() => Promise.resolve('running')),
  useAudioState: vi.fn(() => 'suspended'),
}));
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

import { StartScreen, type StartNotice } from '../../src/screens/StartScreen';
import { isAudioPrepared, prepareAudio, unlockAudio } from '../../src/audio/audioContext';
import { enterFullscreen } from '../../src/platform/display';
import { tryLockLandscape } from '../../src/platform/orientation';
import { requestPersistentStorage } from '../../src/platform/storage';

const PLAY = { name: 'Zaczynamy!' };
const PROPS = {
  onOpenParent: () => undefined,
  onPlay: () => undefined,
  onOpenAlbum: () => undefined,
};

describe('StartScreen', () => {
  beforeEach(() => {
    vi.mocked(isAudioPrepared).mockReturnValue(false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the mascot and one big play button', async () => {
    render(<StartScreen {...PROPS} />);
    expect(screen.getByTestId('mascot')).toBeInTheDocument();
    expect(await screen.findByRole('button', PLAY)).toBeInTheDocument();
    expect(screen.getAllByRole('button', PLAY)).toHaveLength(1);
    expect(screen.getByTestId('start-screen')).toHaveAttribute('data-audio-state', 'suspended');
  });

  it('starts everything that needs a user gesture synchronously on tap, fullscreen last', async () => {
    render(<StartScreen {...PROPS} />);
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
    render(<StartScreen {...PROPS} />);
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
      render(<StartScreen {...PROPS} />);
      fireEvent.click(await screen.findByRole('button', PLAY));
      expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy');
      expect(errors).toEqual([expect.objectContaining({ message: 'audio broke' })]);
    } finally {
      window.removeEventListener('error', onError);
    }
  });

  it('then opens the session, and locks landscape once it is fullscreen', async () => {
    const onPlay = vi.fn();
    render(<StartScreen {...PROPS} onPlay={onPlay} />);
    fireEvent.click(await screen.findByRole('button', PLAY));
    expect(onPlay).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(tryLockLandscape).toHaveBeenCalledTimes(1));
  });

  it.each<[StartNotice, boolean]>([
    [null, true],
    ['doneForToday', true],
    // ▶ has just met a problem: one message at a time
    ['needsParent', false],
    ['failed', false],
  ])('next to the notice %s the missing recordings are told: %s', (notice, told) => {
    render(<StartScreen {...PROPS} notice={notice} recordingsNeeded />);
    expect(screen.queryByTestId('start-recordings') !== null).toBe(told);
    expect(screen.queryByTestId('start-notice') !== null).toBe(notice !== null);
    cleanup();
    render(<StartScreen {...PROPS} notice={notice} />);
    expect(screen.queryByTestId('start-recordings')).toBeNull();
  });

  it('the album has its own button once there is a sticker: the newest is on its cover', () => {
    const onOpenAlbum = vi.fn();
    const { rerender } = render(<StartScreen {...PROPS} onOpenAlbum={onOpenAlbum} />);
    const album = () => screen.queryByRole('button', { name: 'Album z naklejkami' });
    expect(album()).toBeNull(); // the database has not answered yet
    rerender(<StartScreen {...PROPS} onOpenAlbum={onOpenAlbum} stickers={0} />);
    expect(album()).toBeNull();
    rerender(<StartScreen {...PROPS} onOpenAlbum={onOpenAlbum} stickers={3} />);
    expect(album()).toContainElement(screen.getByTestId('sticker-2'));
    fireEvent.click(screen.getByTestId('open-album'));
    expect(onOpenAlbum).toHaveBeenCalledTimes(1);
  });

  it('after a tap brought the child here, the second one of a double tap does nothing', () => {
    vi.useFakeTimers();
    try {
      vi.mocked(isAudioPrepared).mockReturnValue(true);
      const onPlay = vi.fn();
      const onOpenAlbum = vi.fn();
      const tapBoth = () => {
        fireEvent.click(screen.getByRole('button', PLAY));
        fireEvent.click(screen.getByTestId('open-album'));
      };
      const props = { ...PROPS, onPlay, onOpenAlbum, stickers: 1 };
      render(<StartScreen {...props} afterTap />);
      vi.advanceTimersByTime(399);
      tapBoth();
      expect(onPlay).not.toHaveBeenCalled();
      expect(onOpenAlbum).not.toHaveBeenCalled();
      expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'idle');
      vi.advanceTimersByTime(1);
      tapBoth();
      expect(onPlay).toHaveBeenCalledTimes(1);
      expect(onOpenAlbum).toHaveBeenCalledTimes(1);
      cleanup();
      // the first tap after the start of the app always counts
      render(<StartScreen {...props} />);
      tapBoth();
      expect(onPlay).toHaveBeenCalledTimes(2);
      expect(onOpenAlbum).toHaveBeenCalledTimes(2);
    } finally {
      cleanup();
      vi.useRealTimers();
    }
  });

  describe('a child that taps on and on after a tap brought it here', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.mocked(isAudioPrepared).mockReturnValue(true);
    });
    afterEach(() => {
      cleanup();
      vi.useRealTimers();
    });

    /** A touch on ▶ after `wait` ms; the click comes when the finger lifts. */
    const touch = (wait: number, held = 80) => {
      vi.advanceTimersByTime(wait);
      const play = screen.getByRole('button', PLAY);
      fireEvent.pointerDown(play);
      vi.advanceTimersByTime(held);
      lift(play);
    };
    const lift = (button: HTMLElement) => {
      fireEvent.pointerUp(button);
      fireEvent.click(button, { detail: 1 });
    };
    const start = (afterTap: boolean) => {
      const onPlay = vi.fn();
      render(<StartScreen {...PROPS} onPlay={onPlay} afterTap={afterTap} />);
      return onPlay;
    };

    it('a touch counts from the moment the finger came down: small children press long', () => {
      const onPlay = start(true);
      touch(150, 900);
      expect(onPlay).not.toHaveBeenCalled();
      touch(0);
      expect(onPlay).toHaveBeenCalledTimes(1);
    });

    it('also when a palm comes down before the finger lifts', () => {
      const onPlay = start(true);
      const play = screen.getByRole('button', PLAY);
      vi.advanceTimersByTime(150);
      fireEvent.pointerDown(play);
      vi.advanceTimersByTime(600);
      fireEvent.pointerDown(screen.getByTestId('start-screen'));
      lift(play);
      expect(onPlay).not.toHaveBeenCalled();
      touch(0);
      expect(onPlay).toHaveBeenCalledTimes(1);
    });

    it('a click without a touch, from a keyboard, only has to wait', () => {
      const onPlay = start(true);
      touch(150);
      fireEvent.click(screen.getByRole('button', PLAY));
      expect(onPlay).not.toHaveBeenCalled();
      vi.advanceTimersByTime(400);
      fireEvent.click(screen.getByRole('button', PLAY));
      expect(onPlay).toHaveBeenCalledTimes(1);
    });

    it('every early touch starts the wait again, but not for ever: ▶ must not look broken', () => {
      const onPlay = start(true);
      for (let i = 0; i < 2; i++) touch(220);
      expect(onPlay).not.toHaveBeenCalled();
      touch(320); // 400 ms after the last one came down
      expect(onPlay).toHaveBeenCalledTimes(1);
      cleanup();
      const again = start(true);
      for (let i = 0; i < 5; i++) touch(220);
      expect(again).not.toHaveBeenCalled();
      touch(220); // more than 1.5 s after the screen appeared
      expect(again).toHaveBeenCalledTimes(1);
    });

    it('without such a tap the first touch counts at once', () => {
      const onPlay = start(false);
      touch(0);
      expect(onPlay).toHaveBeenCalledTimes(1);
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
      render(<StartScreen {...PROPS} />);
      expect(screen.getByTestId('mascot')).toBeInTheDocument();
      expect(playButton()).toBeNull();
      runFrame();
      expect(prepareAudio).not.toHaveBeenCalled();
      expect(playButton()).toBeNull();
    });

    it('appears right after the task that created the audio context', () => {
      render(<StartScreen {...PROPS} />);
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
      render(<StartScreen {...PROPS} />);
      runFrame();
      expect(playButton()).toBeNull();
      act(() => {
        expect(() => vi.advanceTimersByTime(0)).toThrow('no audio output');
      });
      expect(playButton()).toBeInTheDocument();
    });

    it('is there at once when the context already exists (back from the parent panel)', () => {
      vi.mocked(isAudioPrepared).mockReturnValue(true);
      render(<StartScreen {...PROPS} />);
      expect(playButton()).toBeInTheDocument();
    });

    it('fades in when it appears later, but not when it is there at once', () => {
      render(<StartScreen {...PROPS} />);
      runFrame();
      runTimers(0);
      expect(playButton()).toHaveAttribute('data-appear', 'fade');
      cleanup();
      vi.mocked(isAudioPrepared).mockReturnValue(true);
      render(<StartScreen {...PROPS} />);
      expect(playButton()).toBeInTheDocument();
      expect(playButton()).not.toHaveAttribute('data-appear');
    });

    it('appears after 1 s anyway when no frame comes (none while the page is hidden)', () => {
      render(<StartScreen {...PROPS} />);
      runTimers(999);
      expect(playButton()).toBeNull();
      runTimers(1);
      expect(playButton()).toBeInTheDocument();
      expect(prepareAudio).not.toHaveBeenCalled();
    });
  });
});
