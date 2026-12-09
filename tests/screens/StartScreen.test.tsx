import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../src/audio/audioContext', () => ({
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

import { StartScreen } from '../../src/screens/StartScreen';
import { prepareAudio, unlockAudio } from '../../src/audio/audioContext';
import { playChime } from '../../src/audio/chime';
import { enterFullscreen } from '../../src/platform/display';
import { tryLockLandscape } from '../../src/platform/orientation';
import { requestPersistentStorage } from '../../src/platform/storage';

describe('StartScreen', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the mascot and one big play button', () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    expect(screen.getByTestId('mascot')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zaczynamy!' })).toBeInTheDocument();
    expect(screen.getByTestId('start-screen')).toHaveAttribute('data-audio-state', 'suspended');
  });

  it('creates the audio context after the first paint, so the tap only resumes it (SPEC §9)', async () => {
    // The first `new AudioContext()` can block for 100+ ms, so it must run neither in the mount
    // effect (that can precede the first paint) nor in a frame callback (that runs just before
    // the paint), but in a task after the frame. Frames are driven by hand here.
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    render(<StartScreen onOpenParent={() => undefined} />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(prepareAudio).not.toHaveBeenCalled();
    for (const callback of frames.splice(0)) callback(performance.now());
    expect(prepareAudio).not.toHaveBeenCalled();
    await waitFor(() => expect(prepareAudio).toHaveBeenCalledTimes(1));
    // Once per mount, not on every render.
    fireEvent.click(screen.getByTestId('play-button'));
    expect(prepareAudio).toHaveBeenCalledTimes(1);
  });

  it('starts everything that needs a user gesture synchronously on tap, fullscreen last', async () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    fireEvent.click(screen.getByTestId('play-button'));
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
    // Let the tap's async continuation settle inside the test (act environment).
    await waitFor(() => expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy'));
  });

  it('makes the mascot happy at once, without waiting for audio (SPEC §9: reaction < 100 ms)', () => {
    vi.mocked(unlockAudio).mockReturnValueOnce(new Promise(() => {}));
    render(<StartScreen onOpenParent={() => undefined} />);
    fireEvent.click(screen.getByTestId('play-button'));
    expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy');
  });

  it('then locks landscape, plays the chime and makes the mascot happy', async () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    fireEvent.click(screen.getByTestId('play-button'));
    expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy');
    // The lock and the chime follow once the fullscreen and audio promises settle.
    await waitFor(() => {
      expect(tryLockLandscape).toHaveBeenCalledTimes(1);
      expect(playChime).toHaveBeenCalledTimes(1);
    });
  });
});
