import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useAudioServices } from '../../audio/audioServices';
import type { PlayableKey } from '../../audio/player';
import { playSfx } from '../../audio/sfx';
import { strings } from '../../content/strings.pl';
import type { LetterPrize, SessionHandle } from '../../session/runner';
import { withLimit } from '../../storage/withLimit';
import { Mascot } from '../../ui/Mascot';
import { MoonIcon } from '../../ui/icons';
import { LetterSticker, Sticker } from '../../ui/Sticker';
import styles from './RewardScreen.module.css';

interface RewardScreenProps {
  handle: SessionHandle;
  onClose: () => void;
}

/** After the last sound the screen waits this long, then goes back to Start (SPEC §3.4). */
const CLOSE_AFTER_MS = 2500;
/** A prize stays in front of the child at least this long, also when a sound is missing. */
const PRIZE_MS = 1700;
/** The flight into the album; the same duration is in the CSS. */
export const FLY_MS = 700;

type Prize = { kind: 'session'; n: number } | ({ kind: 'letter' } & LetterPrize);

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function PrizeSticker({ prize, className }: { prize: Prize; className?: string }) {
  return prize.kind === 'session' ? (
    <Sticker n={prize.n} className={className} />
  ) : (
    <LetterSticker letter={prize.letter} small={prize.small} className={className} />
  );
}

/**
 * The reward (SPEC §3.4): the mascot hands over the sticker of this session, which flies into the
 * album, then one for every letter mastered („Znasz już literkę” with the letter's sound), then
 * „Do zobaczenia!”, or „Do jutra!” with the moon when ▶ has no more for today. Showing it closes the
 * session: it is stored as finished (G25). Hiding the app stops the show; it starts again when the
 * child is back, so the reward never passes unseen.
 */
export function RewardScreen({ handle, onClose }: RewardScreenProps) {
  const { player } = useAudioServices();
  const [canClose, setCanClose] = useState(false);
  const [prizes] = useState<readonly Prize[]>(() => [
    { kind: 'session', n: handle.sticker() },
    ...handle.newLetters().map((prize): Prize => ({ kind: 'letter', ...prize })),
  ]);
  /** The prize in front of the child; those before it are in the album. */
  const [at, setAt] = useState(-1);
  const [flight, setFlight] = useState<CSSProperties | null>(null);
  const prizeRef = useRef<HTMLDivElement>(null);
  const albumRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    let run = 0;
    let timer: number | undefined;
    // Not stored: the reward is shown anyway, and once more after the next ▶.
    const stored = withLimit(handle.finish()).catch(() => undefined);

    const flightPath = (): CSSProperties => {
      const from = prizeRef.current?.getBoundingClientRect();
      const to = albumRef.current?.getBoundingClientRect();
      if (from === undefined || to === undefined) return {};
      const x = to.left + to.width / 2 - (from.left + from.width / 2);
      const y = to.top + to.height / 2 - (from.top + from.height / 2);
      return { transform: `translate(${String(x)}px, ${String(y)}px) scale(0.3)` };
    };

    const show = async () => {
      const mine = ++run;
      const gone = () => mine !== run;
      window.clearTimeout(timer);
      setAt(-1);
      setFlight(null);
      await stored;
      if (gone()) return;
      for (const [i, prize] of prizes.entries()) {
        setAt(i);
        setFlight(null);
        playSfx('success');
        const keys: readonly PlayableKey[] =
          prize.kind === 'session' ? ['phr:dostajesz_naklejke'] : prize.prompt;
        await Promise.all([player.playSequence(keys, 200), sleep(PRIZE_MS)]);
        if (gone()) return;
        setFlight(flightPath());
        await sleep(FLY_MS);
        if (gone()) return;
      }
      setAt(prizes.length);
      await player.play(handle.lastToday ? 'phr:do_jutra' : 'phr:do_zobaczenia');
      if (gone()) return;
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

  const bye = at >= prizes.length;
  const prize = prizes[at];
  return (
    <main
      className={styles.screen}
      data-testid="reward-screen"
      data-can-close={canClose}
      data-step={bye ? 'bye' : at}
      onClick={() => {
        if (canClose) close();
      }}
    >
      <div className={styles.stage}>
        <Mascot mood={bye ? 'waving' : 'happy'} className={styles.mascot} />
        <div className={styles.prize} ref={prizeRef}>
          {prize !== undefined && (
            <div key={at} className={styles.flying} style={flight ?? undefined}>
              <PrizeSticker prize={prize} className={styles.big} />
            </div>
          )}
          {bye && handle.lastToday && (
            <span className={styles.moon} role="img" aria-label={strings.reward.untilTomorrow}>
              <MoonIcon />
            </span>
          )}
        </div>
        <div className={styles.album} ref={albumRef} data-testid="reward-album">
          {prizes.slice(0, Math.max(0, at)).map((p, i) => (
            <PrizeSticker key={i} prize={p} className={styles.stuck} />
          ))}
        </div>
      </div>
    </main>
  );
}
