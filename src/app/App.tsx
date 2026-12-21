import { useContext, useEffect, useState } from 'react';
import { AudioServicesContext } from '../audio/audioServices';
import type { TodaySession } from '../engine/session';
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
  | { name: 'session' }
  | { name: 'reward'; handle: SessionHandle }
  | { name: 'parent' };

/**
 * Screens are plain state: no router and no URL paths (works on GitHub Pages without rewrites).
 * Start → session → reward → Start (SPEC §3); the parent lock opens the panel from Start and from
 * the session (the session is stored after every answer and resumes on the next ▶).
 */
export function App() {
  const deps = useContext(RunnerDepsContext);
  const audio = useContext(AudioServicesContext);
  const [screen, setScreen] = useState<Screen>({ name: 'start' });
  const [today, setToday] = useState<TodaySession | null>(null);
  const [notice, setNotice] = useState<StartNotice>(null);

  // What ▶ does today; read again whenever Start shows (the day may have changed meanwhile).
  useEffect(() => {
    if (screen.name !== 'start' || deps === null) return;
    let cancelled = false;
    todaySession(deps).then(
      (which) => {
        if (cancelled) return;
        setToday(which);
        if (which === 'doneForToday') setNotice('doneForToday');
        else setNotice((n) => (n === 'doneForToday' ? null : n));
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [deps, screen]);

  // The screen stays on only during a session and its reward (▶ takes the lock).
  useEffect(() => {
    if (screen.name === 'start' || screen.name === 'parent') screenWakeLock().release();
  }, [screen]);

  const play =
    deps === null
      ? undefined
      : () => {
          if (today === 'doneForToday') {
            screenWakeLock().release();
            void audio?.player.play('phr:dzis_juz_cwiczylismy');
            return;
          }
          setScreen({ name: 'session' });
        };

  const sessionEnded = (outcome: SessionOutcome) => {
    switch (outcome.kind) {
      case 'ended':
        setNotice(null);
        setScreen({ name: 'reward', handle: outcome.handle });
        return;
      case 'doneForToday':
        setNotice('doneForToday');
        break;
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

  const openParent = () => setScreen({ name: 'parent' });
  return (
    <div className={styles.app}>
      {screen.name === 'start' && (
        <StartScreen onOpenParent={openParent} onPlay={play} notice={notice} />
      )}
      {screen.name === 'session' && (
        <SessionScreen onEnd={sessionEnded} onOpenParent={openParent} />
      )}
      {screen.name === 'reward' && (
        <RewardScreen handle={screen.handle} onClose={() => setScreen({ name: 'start' })} />
      )}
      {screen.name === 'parent' && <ParentScreen onClose={() => setScreen({ name: 'start' })} />}
      <RotateOverlay />
    </div>
  );
}
