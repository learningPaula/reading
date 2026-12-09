import { useEffect, useState } from 'react';
import { unlockAudio, useAudioState } from '../audio/audioContext';
import { playChime } from '../audio/chime';
import { ParentLockButton } from '../app/ParentLockButton';
import { strings } from '../content/strings.pl';
import { enterFullscreen } from '../platform/display';
import { tryLockLandscape } from '../platform/orientation';
import { requestPersistentStorage } from '../platform/storage';
import { usePwaStatus } from '../pwa/pwaStatus';
import { PlayIcon } from '../ui/icons';
import { Mascot, type MascotMood } from '../ui/Mascot';
import styles from './StartScreen.module.css';

const HAPPY_MS = 1500;

interface StartScreenProps {
  onOpenParent: () => void;
}

export function StartScreen({ onOpenParent }: StartScreenProps) {
  const audioState = useAudioState();
  const { needRefresh } = usePwaStatus();
  const [mood, setMood] = useState<MascotMood>('idle');

  useEffect(() => {
    if (mood !== 'happy') return;
    const timer = window.setTimeout(() => setMood('idle'), HAPPY_MS);
    return () => window.clearTimeout(timer);
  }, [mood]);

  const handlePlay = () => {
    // Everything that needs user activation starts here, synchronously, before any await.
    // Order matters: audio first, fullscreen last (requesting it may consume the activation).
    const audio = unlockAudio();
    void requestPersistentStorage();
    const fullscreen = enterFullscreen();
    // Android allows lock() only when fullscreen or installed; elsewhere it is a no-op.
    void fullscreen.then((ok) => (ok ? tryLockLandscape() : false));
    // The visual reaction never waits for audio: resume() can take 100+ ms or stall on iOS.
    // A state update does not consume the user activation.
    setMood('happy');
    void audio.then((state) => {
      if (state === 'running') playChime();
    });
  };

  return (
    <main className={styles.screen} data-testid="start-screen" data-audio-state={audioState}>
      <ParentLockButton onUnlock={onOpenParent} badge={needRefresh} />
      <div className={styles.stage}>
        <Mascot mood={mood} className={styles.mascot} />
        <button
          type="button"
          className={styles.play}
          onClick={handlePlay}
          aria-label={strings.start.play}
          data-testid="play-button"
        >
          <PlayIcon />
        </button>
      </div>
    </main>
  );
}
