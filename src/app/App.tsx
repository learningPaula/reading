import { useCallback, useContext, useEffect, useState } from 'react';
import { AudioServicesContext } from '../audio/audioServices';
import type { LocalDate } from '../content/types';
import { AlbumScreen } from '../screens/album/AlbumScreen';
import { RewardScreen } from '../screens/reward/RewardScreen';
import { GATE_LOCK_MS, ParentGate } from '../screens/parent/ParentGate';
import { ParentScreen, type ParentTab } from '../screens/parent/ParentScreen';
import { SessionScreen, type SessionOutcome } from '../screens/session/SessionScreen';
import { StartScreen, type StartNotice } from '../screens/StartScreen';
import { startInfo, type SessionHandle, type StartInfo } from '../session/runner';
import { RunnerDepsContext } from '../session/runnerDeps';
import { installTapRescue } from '../platform/taps';
import { screenWakeLock } from '../platform/wakeLock';
import styles from './App.module.css';
import { RotateOverlay } from './RotateOverlay';

type Screen =
  /** `afterTap`: out of the reward or the album, where the child taps to go on. */
  | { name: 'start'; afterTap?: boolean }
  /** `run` differs for every session opened, so a new one never reuses the old screen. */
  | { name: 'session'; run: number }
  | { name: 'reward'; handle: SessionHandle }
  /** `dayDone`: opened by ▶, which has no more for today. */
  | { name: 'album'; dayDone: boolean }
  | { name: 'gate'; tab: ParentTab }
  | { name: 'parent'; tab: ParentTab };

/** An open panel closes when the app comes back after this long: the child may have the tablet. */
export const PARENT_AWAY_MS = 5 * 60_000;

/**
 * Screens are plain state: no router and no URL paths (works on GitHub Pages without rewrites).
 * Start → session → reward → Start (SPEC §3), as many times a day as the child likes; the parent lock
 * opens the gate and the panel from Start and from the session (the session is stored after every
 * answer and resumes on the next ▶). The sticker album has its own button on Start, and with one
 * session a day ▶ opens it too when that one is done (SPEC §3.1).
 */
export function App() {
  const deps = useContext(RunnerDepsContext);
  const audio = useContext(AudioServicesContext);
  const [screen, setScreen] = useState<Screen>({ name: 'start' });
  /** What Start shows, and the day it was read for: the app may stay open overnight. */
  const [today, setToday] = useState<(StartInfo & { date: LocalDate }) | null>(null);
  const [notice, setNotice] = useState<StartNotice>(null);
  const [gateLockedUntil, setGateLockedUntil] = useState(0);

  // What ▶ does today; read again whenever Start shows or the app comes back from the background.
  // An error is not shown here: ▶ reads the database again and tells what is wrong.
  useEffect(() => {
    if (screen.name !== 'start' || deps === null) return;
    let cancelled = false;
    const read = async () => {
      const date = deps.today();
      await audio?.recordings.refresh(); // before the keys are loaded every sound looks missing
      const info = await startInfo(deps);
      if (cancelled) return;
      setToday({ ...info, date });
      if (info.which === 'doneForToday') setNotice('doneForToday');
      else setNotice((n) => (n === 'doneForToday' ? null : n));
    };
    const readQuietly = () => void read().catch(() => undefined);
    const onVisible = () => {
      if (document.visibilityState === 'visible') readQuietly();
    };
    readQuietly();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [deps, audio, screen]);

  // The screen stays on only during a session and its reward (▶ takes the lock).
  useEffect(() => {
    if (screen.name !== 'session' && screen.name !== 'reward') screenWakeLock().release();
  }, [screen]);

  // Small children press long, wobble and lean on the glass: their touches count all the same.
  const forChild = screen.name !== 'gate' && screen.name !== 'parent';
  useEffect(() => (forChild ? installTapRescue() : undefined), [forChild]);

  /** Recordings may be added or the database work again: only a new try can tell. */
  const forgetProblem = () => setNotice((n) => (n === 'doneForToday' ? n : null));

  const openSessionScreen = () => {
    forgetProblem();
    setScreen((s) => ({ name: 'session', run: s.name === 'session' ? s.run + 1 : 0 }));
  };

  const play = () => {
    if (deps === null) return; // only tests of the shell render the app without the runner
    // Yesterday's "done" does not count: the session screen then decides from the database.
    if (today?.which === 'doneForToday' && today.date === deps.today()) {
      setScreen({ name: 'album', dayDone: true });
      return;
    }
    openSessionScreen();
  };

  const sessionEnded = (outcome: SessionOutcome) => {
    switch (outcome.kind) {
      case 'ended':
        setNotice(null);
        // after the reward Start has the new sticker at once, not after the next read
        setToday((info) => info && { ...info, stickers: outcome.handle.sticker() + 1 });
        setScreen({ name: 'reward', handle: outcome.handle });
        return;
      case 'doneForToday':
        setNotice('doneForToday');
        setScreen({ name: 'album', dayDone: true });
        return;
      case 'newDay':
        setNotice(null);
        openSessionScreen();
        return;
      case 'needsParent':
        setNotice('needsParent');
        void audio?.player.play('phr:popros_rodzica');
        break;
      case 'failed':
        setNotice('failed');
        void audio?.player.play('phr:popros_rodzica');
        break;
    }
    setScreen({ name: 'start' });
  };

  // The problem ▶ met stays on Start until the panel opens: a child may leave the gate first.
  const openGate = () => {
    const recordings = notice === 'needsParent' || today?.waitsForRecordings === true;
    const tab = notice === 'failed' ? 'about' : recordings ? 'recordings' : 'progress';
    setScreen({ name: 'gate', tab });
  };
  const openPanel = (tab: ParentTab) => {
    forgetProblem();
    setToday(null); // the panel can change all of it: recordings, the extra session, the progress
    setScreen({ name: 'parent', tab });
  };
  const toStart = useCallback(() => setScreen({ name: 'start' }), []);
  const childToStart = useCallback(() => setScreen({ name: 'start', afterTap: true }), []);

  const inParentArea = screen.name === 'parent';
  useEffect(() => {
    if (!inParentArea) return;
    let hiddenAt: number | null = null;
    const onChange = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt !== null && Date.now() - hiddenAt > PARENT_AWAY_MS) toStart();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [inParentArea, toStart]);

  return (
    <div className={styles.app}>
      {screen.name === 'start' && (
        <StartScreen
          onOpenParent={openGate}
          onPlay={play}
          onOpenAlbum={() => setScreen({ name: 'album', dayDone: false })}
          stickers={today?.stickers}
          afterTap={screen.afterTap}
          notice={notice}
          recordingsNeeded={today?.waitsForRecordings}
        />
      )}
      {screen.name === 'session' && (
        <SessionScreen key={screen.run} onEnd={sessionEnded} onOpenParent={openGate} />
      )}
      {screen.name === 'reward' && <RewardScreen handle={screen.handle} onClose={childToStart} />}
      {screen.name === 'album' && <AlbumScreen dayDone={screen.dayDone} onClose={childToStart} />}
      {screen.name === 'gate' && (
        <ParentGate
          lockedUntil={gateLockedUntil}
          onWrong={() => setGateLockedUntil(Date.now() + GATE_LOCK_MS)}
          onPass={() => openPanel(screen.tab)}
          onClose={toStart}
        />
      )}
      {screen.name === 'parent' && <ParentScreen initialTab={screen.tab} onClose={toStart} />}
      <RotateOverlay />
    </div>
  );
}
