import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useAudioServices } from '../../audio/audioServices';
import { strings } from '../../content/strings.pl';
import { SETTLE_MS } from '../../platform/taps';
import { loadAlbum, type Album } from '../../session/runner';
import { useRunnerDeps } from '../../session/runnerDeps';
import { ArrowIcon, HouseIcon } from '../../ui/icons';
import { Mascot, type MascotMood } from '../../ui/Mascot';
import { LetterSticker, Sticker } from '../../ui/Sticker';
import styles from './AlbumScreen.module.css';

/** Stickers on one page: 3 columns, 4 rows. */
export const PAGE_SIZE = 12;
/** All letters fit the left page: more of them need more columns, or their rows get too low. */
const letterColumns = (letters: number): number => (letters > 30 ? 6 : 5);
const WAVE_MS = 3500;

const NONE: Album = { stickers: 0, letters: [], totalLetters: 0 };

interface AlbumScreenProps {
  /** ▶ opened it, because it has no session any more today: the child hears why. */
  dayDone: boolean;
  onClose: () => void;
}

/**
 * The sticker album (SPEC §3.1, §3.4), only to look at: opened by its button on Start, and by ▶ when
 * the parent wants one session a day and it is done. Left page: letters, right page: stickers for
 * sessions, open at the newest. Hiding the app closes it: the child may come back on another day,
 * when ▶ on Start opens a new session.
 */
export function AlbumScreen({ dayDone, onClose }: AlbumScreenProps) {
  const deps = useRunnerDeps();
  const { player } = useAudioServices();
  const [album, setAlbum] = useState<Album | null>(null);
  /** null: the last page. */
  const [turned, setTurned] = useState<number | null>(null);
  const [mood, setMood] = useState<MascotMood>('waving');
  const [openedAt] = useState(() => Date.now());

  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    let cancelled = false;
    loadAlbum(deps).then(
      (loaded) => {
        if (!cancelled) setAlbum(loaded);
      },
      () => {
        if (!cancelled) setAlbum(NONE);
      },
    );
    if (dayDone) void player.play('phr:dzis_juz_cwiczylismy');
    const timer = window.setTimeout(() => setMood('idle'), WAVE_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') closeRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      player.stopAll();
    };
  }, [deps, player, dayDone]);

  const { stickers, letters, totalLetters } = album ?? NONE;
  const pages = Math.max(1, Math.ceil(stickers / PAGE_SIZE));
  const page = Math.min(turned ?? pages - 1, pages - 1);

  return (
    <main className={styles.screen} data-testid="album-screen" data-ready={album !== null}>
      <div className={styles.book} aria-label={strings.album.title}>
        <ul
          className={styles.letters}
          aria-label={strings.album.letters}
          style={{ '--columns': letterColumns(totalLetters) } as CSSProperties}
        >
          {Array.from({ length: totalLetters }, (_, i) => {
            const earned = letters[i];
            return (
              <li key={i} className={styles.place}>
                {earned !== undefined && <LetterSticker {...earned} className={styles.stuck} />}
              </li>
            );
          })}
        </ul>
        <ul className={styles.stickers} aria-label={strings.album.stickers} data-page={page}>
          {Array.from({ length: PAGE_SIZE }, (_, i) => {
            const n = page * PAGE_SIZE + i;
            return (
              <li key={n} className={styles.place}>
                {n < stickers && <Sticker n={n} className={styles.stuck} />}
              </li>
            );
          })}
        </ul>
      </div>
      <div className={styles.strip}>
        <Mascot mood={mood} pose="peek" className={styles.mascot} testId="album-mascot" />
        {pages > 1 && (
          <div className={styles.turn}>
            <button
              type="button"
              className={styles.back}
              aria-label={strings.album.previous}
              disabled={page === 0}
              onClick={() => setTurned(page - 1)}
            >
              <ArrowIcon />
            </button>
            <button
              type="button"
              aria-label={strings.album.next}
              disabled={page === pages - 1}
              onClick={() => setTurned(page + 1)}
            >
              <ArrowIcon />
            </button>
          </div>
        )}
        <button
          type="button"
          className={styles.close}
          aria-label={strings.album.close}
          data-testid="album-close"
          onClick={() => {
            if (Date.now() - openedAt >= SETTLE_MS) onClose();
          }}
        >
          <HouseIcon />
        </button>
      </div>
    </main>
  );
}
