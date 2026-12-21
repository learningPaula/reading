import { useContext, useEffect, useState } from 'react';
import { AudioServicesContext } from '../audio/audioServices';
import type { LocalDate } from '../content/types';
import type { TodaySession } from '../engine/session';
import { AlbumScreen } from '../screens/album/AlbumScreen';
import { RewardScreen } from '../screens/reward/RewardScreen';
import { ParentScreen } from '../screens/parent/ParentScreen';
import { SessionScreen, type SessionOutcome } from '../screens/session/SessionScreen';
import { StartScreen, type StartNotice } from '../screens/StartScreen';
import type { SessionHandle } from '../session/runner';
import { todaySession } from '../session/runner';
import { RunnerDepsContext } from '../session/runnerDeps';
import { screenWakeLock } from '../platform/wakeLock';
import styles from './App.module.css';
import { RotateOverlay } from './RotateOverlay';

type Screen =
  | { name: 'start' }
  /** `run` differs for every session opened, so a new one never reuses the old screen. */
  | { name: 'session'; run: number }
  | { name: 'reward'; handle: SessionHandle }
  | { name: 'album' }
  | { name: 'parent' };

/**
 * Screens are plain state: no router and no URL paths (works on GitHub Pages without rewrites).
 * Start → session → reward → Start (SPEC §3); the parent lock opens the panel from Start and from
 * the session (the session is stored after every answer and resumes on the next ▶). When today is
 * done, ▶ opens the sticker album (SPEC §3.1).
 */
export function App() {
  const deps = useContext(RunnerDepsContext);
  const audio = useContext(AudioServicesContext);
  const [screen, setScreen] = useState<Screen>({ name: 'start' });
  /** What ▶ does, and the day it was read for: the app may stay open overnight. */
  const [today, setToday] = useState<{ which: TodaySession; date: LocalDate } | null>(null);
  const [notice, setNotice] = useState<StartNotice>(null);

  // What ▶ does today; read again whenever Start shows or the app comes back from the background.
  useEffect(() => {
    if (screen.name !== 'start' || deps === null) return;
    let cancelled = false;
    const read = () => {
      const date = deps.today();
      todaySession(deps).then(
        (which) => {
          if (cancelled) return;
          setToday({ which, date });
          if (which === 'doneForToday') setNotice('doneForToday');
          else setNotice((n) => (n === 'doneForToday' ? null : n));
        },
        () => undefined,
      );
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') read();
    };
    read();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [deps, screen]);

  // The screen stays on only during a session and its reward (▶ takes the lock).
  useEffect(() => {
    if (screen.name !== 'session' && screen.name !== 'reward') screenWakeLock().release();
  }, [screen]);

  /** Recordings may be added or the database work again: only a new try can tell. */
  const forgetProblem = () => setNotice((n) => (n === 'doneForToday' ? n : null));

  const openSessionScreen = () => {
    forgetProblem();
    setScreen((s) => ({ name: 'session', run: s.name === 'session' ? s.run + 1 : 0 }));
  };

  const play =
    deps === null
      ? undefined
      : () => {
          // Yesterday's "done" does not count: the session screen then decides from the database.
          if (today?.which === 'doneForToday' && today.date === deps.today()) {
            setScreen({ name: 'album' });
            return;
          }
          openSessionScreen();
        };

  const sessionEnded = (outcome: SessionOutcome) => {
    switch (outcome.kind) {
      case 'ended':
        setNotice(null);
        setScreen({ name: 'reward', handle: outcome.handle });
        return;
      case 'doneForToday':
        setNotice('doneForToday');
        setScreen({ name: 'album' });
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

  const openParent = () => {
    forgetProblem();
    setScreen({ name: 'parent' });
  };
  return (
    <div className={styles.app}>
      {screen.name === 'start' && (
        <StartScreen onOpenParent={openParent} onPlay={play} notice={notice} />
      )}
      {screen.name === 'session' && (
        <SessionScreen key={screen.run} onEnd={sessionEnded} onOpenParent={openParent} />
      )}
      {screen.name === 'reward' && (
        <RewardScreen handle={screen.handle} onClose={() => setScreen({ name: 'start' })} />
      )}
      {screen.name === 'album' && <AlbumScreen onClose={() => setScreen({ name: 'start' })} />}
      {screen.name === 'parent' && <ParentScreen onClose={() => setScreen({ name: 'start' })} />}
      <RotateOverlay />
    </div>
  );
}
