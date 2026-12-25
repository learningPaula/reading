import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { isAudioPrepared, prepareAudio, unlockAudio, useAudioState } from '../audio/audioContext';
import { ParentLockButton } from '../app/ParentLockButton';
import { screenWakeLock } from '../platform/wakeLock';
import { strings } from '../content/strings.pl';
import { enterFullscreen } from '../platform/display';
import { tryLockLandscape } from '../platform/orientation';
import { requestPersistentStorage } from '../platform/storage';
import { SETTLE_MS } from '../platform/taps';
import { usePwaStatus } from '../pwa/pwaStatus';
import { MoonIcon, PlayIcon } from '../ui/icons';
import { Mascot, type MascotMood } from '../ui/Mascot';
import { Sticker } from '../ui/Sticker';
import styles from './StartScreen.module.css';

const HAPPY_MS = 1500;
/** ▶ appears at the latest this long after mounting, even when no frame has come. */
const PLAY_FAILSAFE_MS = 1000;
/** However fast the child goes on tapping, after this long its taps count: ▶ must not look broken. */
const SETTLE_MAX_MS = 1500;

/** What Start shows under the mascot: today's session is done, or something needs the parent. */
export type StartNotice = 'doneForToday' | 'needsParent' | 'failed' | null;

interface StartScreenProps {
  onOpenParent: () => void;
  /**
   * Called on ▶ right after everything that needs the tap (audio unlock, fullscreen) was started:
   * the app opens the session, or the album when today's session is done.
   */
  onPlay: () => void;
  onOpenAlbum: () => void;
  /** Stickers for sessions, once the database has told: with the first one the album appears. */
  stickers?: number;
  /** The child's own tap led here: those that quickly follow it must not go on from here. */
  afterTap?: boolean;
  notice?: StartNotice;
  /** The next step waits for the parent's recordings; not shown next to a problem that ▶ met. */
  recordingsNeeded?: boolean;
}

export function StartScreen({
  onOpenParent,
  onPlay,
  onOpenAlbum,
  stickers = 0,
  afterTap = false,
  notice = null,
  recordingsNeeded = false,
}: StartScreenProps) {
  const audioState = useAudioState();
  const { update } = usePwaStatus();
  const [mood, setMood] = useState<MascotMood>('idle');

  // ▶ is rendered only once the AudioContext exists (see below). Back from the parent panel it
  // already does: then ▶ is there from the first render, without flicker or fade-in.
  const [preparedAtMount] = useState(isAudioPrepared);
  const [playReady, setPlayReady] = useState(preparedAtMount);

  // Create the AudioContext (suspended) once the screen has painted, so the tap only resumes it.
  // Not straight from this effect: a mount effect can run before the first paint (seen in a fresh
  // Chromium) and the first `new AudioContext()` would delay that paint. A task queued from a
  // frame callback runs after that frame has been painted.
  // ▶ appears only after that task, even if it throws: the constructor blocks the main thread
  // (135+ ms in Chromium, longer on slow tablets), and a tap on a visible ▶ meanwhile would wait
  // for it (SPEC §9: reaction < 100 ms). This does not cover a touch on ▶'s still empty place
  // during the constructor: Chromium delivers it only afterwards, and it then activates the new ▶
  // late. Deliberately kept: a late start beats a lost tap. No frames come while the page is
  // hidden, so ▶ appears after PLAY_FAILSAFE_MS anyway; a tap before the task then creates the
  // context itself.
  useEffect(() => {
    let task: number | undefined;
    const failsafe = window.setTimeout(() => setPlayReady(true), PLAY_FAILSAFE_MS);
    const frame = window.requestAnimationFrame(() => {
      task = window.setTimeout(() => {
        try {
          prepareAudio();
        } finally {
          window.clearTimeout(failsafe);
          setPlayReady(true);
        }
      }, 0);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(task);
      window.clearTimeout(failsafe);
    };
  }, []);

  useEffect(() => {
    if (mood !== 'happy') return;
    const timer = window.setTimeout(() => setMood('idle'), HAPPY_MS);
    return () => window.clearTimeout(timer);
  }, [mood]);

  // The touches that quickly follow the tap that led here (SETTLE_MS) would begin a session nobody
  // asked for. A touch counts from the moment the finger came down, as small children press long, and
  // each early one starts the wait again: a child who taps on and on has not seen this screen yet.
  // Not Date.now(): Start stays open for days, and a clock set back meanwhile would turn ▶ off.
  const [shownAt] = useState(() => performance.now());
  const quietUntil = useRef(afterTap ? shownAt + SETTLE_MS : 0);
  /** Whether the last touch on a button came too early; a palm beside it does not change that. */
  const early = useRef(new Map<Element | null, boolean>());
  const handleDown = ({ target }: PointerEvent<HTMLElement>) => {
    const now = performance.now();
    const isEarly = now < quietUntil.current;
    early.current.set((target as Element).closest('button'), isEarly);
    if (isEarly) quietUntil.current = Math.min(now + SETTLE_MS, shownAt + SETTLE_MAX_MS);
  };
  // a click from a keyboard (detail 0) ends no touch
  const tooSoon = ({ currentTarget, detail }: MouseEvent<HTMLElement>) =>
    performance.now() < quietUntil.current ||
    (detail > 0 && early.current.get(currentTarget) === true);

  const handlePlay = (event: MouseEvent<HTMLElement>) => {
    if (tooSoon(event)) return;
    // The visual reaction comes first and never waits for audio: resume() can take 100+ ms or
    // stall on iOS, and nothing failing below can stop it. A state update does not consume the
    // user activation, and React renders it only after this handler.
    setMood('happy');
    // Everything that needs user activation starts here, synchronously, before any await.
    // Order matters: audio first, fullscreen last (requesting it may consume the activation).
    void unlockAudio();
    void requestPersistentStorage();
    screenWakeLock().request();
    const fullscreen = enterFullscreen();
    // Android allows lock() only when fullscreen or installed; elsewhere it is a no-op.
    void fullscreen.then((ok) => (ok ? tryLockLandscape() : false));
    onPlay();
  };

  return (
    <main
      className={styles.screen}
      data-testid="start-screen"
      data-audio-state={audioState}
      onPointerDownCapture={handleDown}
    >
      <ParentLockButton onUnlock={onOpenParent} badge={update === 'ready'} />
      <div className={styles.stage}>
        <div className={styles.mascotColumn}>
          <Mascot mood={mood} className={styles.mascot} />
          {/* Their place is kept too: they wait for the database, and ▶ must not move meanwhile. */}
          <div className={styles.notices}>
            {notice !== null && (
              <p className={styles.notice} data-testid="start-notice" data-notice={notice}>
                {notice === 'doneForToday' && <MoonIcon />}
                <span>{strings.start[notice]}</span>
              </p>
            )}
            {recordingsNeeded && (notice === null || notice === 'doneForToday') && (
              <p className={styles.notice} data-testid="start-recordings">
                {strings.start.recordings}
              </p>
            )}
          </div>
        </div>
        {/* The slot keeps ▶'s place before it appears: nothing on the screen moves then. */}
        <div className={styles.playSlot}>
          {playReady && (
            <button
              type="button"
              className={styles.play}
              data-appear={preparedAtMount ? undefined : 'fade'}
              onClick={handlePlay}
              aria-label={strings.start.play}
              data-testid="play-button"
            >
              <PlayIcon />
            </button>
          )}
        </div>
      </div>
      {stickers > 0 && (
        <button
          type="button"
          className={styles.album}
          onClick={(event) => {
            if (!tooSoon(event)) onOpenAlbum();
          }}
          aria-label={strings.album.title}
          data-testid="open-album"
        >
          <Sticker n={stickers - 1} className={styles.cover} />
        </button>
      )}
    </main>
  );
}
