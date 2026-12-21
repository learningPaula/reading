import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAudioServices } from '../../audio/audioServices';
import type { PlayableKey } from '../../audio/player';
import { playSfx } from '../../audio/sfx';
import { strings } from '../../content/strings.pl';
import { isLetterId } from '../../engine/ids';
import type { SessionHandle } from '../../session/runner';
import { CONTENT_INDEX } from '../../session/runnerDeps';
import { Mascot } from '../../ui/Mascot';
import { MoonIcon, StarIcon } from '../../ui/icons';
import styles from './RewardScreen.module.css';

interface RewardScreenProps {
  handle: SessionHandle;
  onClose: () => void;
}

/** After the last sound the screen waits this long, then goes back to Start (SPEC §3.4). */
const CLOSE_AFTER_MS = 2500;

/**
 * The reward (SPEC §3.4; the sticker album comes in Etap 6): a star, the letters mastered in this
 * session („Znasz już literkę M!” with the letter's sound), then „Do jutra!”. Showing it closes
 * the session: from now on it counts for today (G25). Hiding the app stops the show; it starts
 * again when the child is back, so the reward never passes unseen.
 */
export function RewardScreen({ handle, onClose }: RewardScreenProps) {
  const { player } = useAudioServices();
  const [canClose, setCanClose] = useState(false);
  const closed = useRef(false);
  const close = () => {
    if (closed.current) return;
    closed.current = true;
    player.stopAll();
    onClose();
  };
  const closeRef = useRef(close);
  useLayoutEffect(() => {
    closeRef.current = close;
  });

  const letters = handle
    .mastered()
    .filter(isLetterId)
    .map((id) => CONTENT_INDEX.letters.get(id))
    .filter((letter) => letter !== undefined);

  useEffect(() => {
    let run = 0;
    let timer: number | undefined;
    const stored = handle.finish().catch(() => undefined);
    const show = async () => {
      const mine = ++run;
      window.clearTimeout(timer);
      await stored;
      if (mine !== run) return;
      playSfx('success');
      const keys: PlayableKey[] = [];
      for (const letter of letters) keys.push('phr:znasz_juz_literke', `ph:${letter.phoneme}`);
      keys.push('phr:do_jutra');
      await player.playSequence(keys, 400);
      if (mine !== run) return;
      setCanClose(true);
      timer = window.setTimeout(() => closeRef.current(), CLOSE_AFTER_MS);
    };
    const hide = () => {
      run += 1;
      window.clearTimeout(timer);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void show();
      } else {
        hide();
        player.stopAll();
      }
    };
    if (document.visibilityState === 'visible') void show();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      hide();
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // once: the session's reward
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main
      className={styles.screen}
      data-testid="reward-screen"
      data-can-close={canClose}
      onClick={() => {
        if (canClose) close();
      }}
    >
      <div className={styles.stage}>
        <Mascot mood="happy" className={styles.mascot} />
        <div className={styles.prizes}>
          <span className={styles.star} aria-label={strings.reward.star}>
            <StarIcon />
          </span>
          {letters.map((letter) => (
            <span
              key={letter.id}
              className={styles.sticker}
              data-testid={`mastered-${letter.id}`}
              aria-label={strings.reward.mastered(letter.glyph)}
            >
              {letter.glyph}
            </span>
          ))}
        </div>
        <span className={styles.moon} aria-label={strings.reward.untilTomorrow}>
          <MoonIcon />
        </span>
      </div>
    </main>
  );
}
