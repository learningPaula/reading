import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../src/audio/audioContext', () => ({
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
import { unlockAudio } from '../../src/audio/audioContext';
import { playChime } from '../../src/audio/chime';
import { enterFullscreen } from '../../src/platform/display';
import { tryLockLandscape } from '../../src/platform/orientation';
import { requestPersistentStorage } from '../../src/platform/storage';

describe('StartScreen', () => {
  it('shows the mascot and one big play button', () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    expect(screen.getByTestId('mascot')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zaczynamy!' })).toBeInTheDocument();
    expect(screen.getByTestId('start-screen')).toHaveAttribute('data-audio-state', 'suspended');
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
