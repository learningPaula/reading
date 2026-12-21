import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { unlockAudio } from '../../audio/audioContext';
import { useAudioServices, useRecordedKeys } from '../../audio/audioServices';
import type { PlayableKey } from '../../audio/player';
import { CHILD_NAME_KEY } from '../../audio/recordingList';
import { ParentLockButton } from '../../app/ParentLockButton';
import { PRAISE } from '../../content/phrases';
import { strings } from '../../content/strings.pl';
import type { PhraseKey } from '../../content/types';
import type { SessionEndReason, Task, TaskResult } from '../../engine/types';
import { createActiveClock, type ActiveClock } from '../../session/activeClock';
import { openSession, type SessionHandle } from '../../session/runner';
import { useRunnerDeps } from '../../session/runnerDeps';
import { screenWakeLock } from '../../platform/wakeLock';
import { Mascot, type MascotMood } from '../../ui/Mascot';
import { PlayIcon, SpeakerIcon } from '../../ui/icons';
import { Exercise } from './Exercise';
import styles from './SessionScreen.module.css';
import { SessionUiContext, type SessionUi } from './sessionUi';

export type SessionOutcome =
  | { kind: 'ended'; reason: SessionEndReason; handle: SessionHandle }
  | { kind: 'doneForToday' }
  | { kind: 'needsParent' }
  | { kind: 'failed' };

interface SessionScreenProps {
  onEnd: (outcome: SessionOutcome) => void;
  onOpenParent: () => void;
}

const HAPPY_MS = 1200;

/** Praise every second right answer, taking turns through the pool (G28). */
function createPraiser(): () => PhraseKey | null {
  let right = 0;
  return () => {
    right += 1;
    if (right % 2 !== 0) return null;
    return PRAISE[(right / 2 - 1) % PRAISE.length] ?? null;
  };
}

interface Current {
  task: Task;
  index: number;
  total: number;
}

/**
 * The running session (SPEC §3.3, §5.1): greeting, then one task screen after another; every
 * answer is stored before the next task is planned. Only visible time counts (G25): back from the
 * background a pause screen waits for a tap, which resumes audio and repeats the prompt.
 */
export function SessionScreen({ onEnd, onOpenParent }: SessionScreenProps) {
  const deps = useRunnerDeps();
  const { player } = useAudioServices();
  const recorded = useRecordedKeys();
  const [current, setCurrent] = useState<Current | null>(null);
  const [mood, setMood] = useState<MascotMood>('idle');
  const [paused, setPaused] = useState(false);
  const [replay, setReplay] = useState(0);
  const handleRef = useRef<SessionHandle | null>(null);
  const clockRef = useRef<ActiveClock | null>(null);
  const ended = useRef(false);
  const onEndRef = useRef(onEnd);
  useLayoutEffect(() => {
    onEndRef.current = onEnd;
  });
  /** Id and day of the open session (render data; the handle itself stays in a ref). */
  const [session, setSession] = useState<{ id: string; date: string } | null>(null);

  const end = useCallback(
    (outcome: SessionOutcome) => {
      if (ended.current) return;
      ended.current = true;
      clockRef.current?.dispose();
      player.stopAll();
      onEndRef.current(outcome);
    },
    [player],
  );

  const advance = useCallback(async () => {
    const handle = handleRef.current;
    const clock = clockRef.current;
    if (handle === null || clock === null) return;
    const step = await handle.next(clock.activeMs());
    if (ended.current) return;
    if (step.kind === 'end') {
      end(
        step.reason === 'needsParent'
          ? { kind: 'needsParent' }
          : { kind: 'ended', reason: step.reason, handle },
      );
      return;
    }
    setCurrent({ task: step.task, index: step.index, total: step.total });
  }, [end]);

  // Open the session, greet, plan the first task.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const handle = await openSession(deps);
        if (cancelled) return;
        if (handle === null) {
          end({ kind: 'doneForToday' });
          return;
        }
        handleRef.current = handle;
        setSession({ id: handle.id, date: handle.date });
        clockRef.current = createActiveClock({
          startMs: handle.activeMs,
          now: () => Date.now(),
          doc: document,
          onHidden: () => {
            player.stopAll();
            setPaused(true);
          },
        });
        setMood('happy');
        const greeting: PlayableKey[] = ['phr:czesc'];
        if (recorded.has(CHILD_NAME_KEY)) greeting.push(CHILD_NAME_KEY);
        greeting.push('phr:poczytamy');
        await player.playSequence(greeting);
        if (cancelled) return;
        setMood('idle');
        await advance();
      } catch {
        if (!cancelled) end({ kind: 'failed' });
      }
    })();
    return () => {
      cancelled = true;
      clockRef.current?.dispose();
      player.stopAll();
    };
    // once per session screen; recorded keys are read at the greeting only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from the background: the pause screen asks for a tap (it may stay silent where the
  // browser does not let audio start without one).
  useEffect(() => {
    if (!paused) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void player.play('phr:czekam_na_ciebie');
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [paused, player]);

  useEffect(() => {
    if (mood !== 'happy') return;
    const timer = window.setTimeout(() => setMood('idle'), HAPPY_MS);
    return () => window.clearTimeout(timer);
  }, [mood]);

  const onDone = useCallback(
    (result: TaskResult) => {
      const handle = handleRef.current;
      if (handle === null) return;
      void (async () => {
        try {
          await handle.answer(result);
          await advance();
        } catch {
          end({ kind: 'failed' });
        }
      })();
    },
    [advance, end],
  );

  const [nextPraise] = useState(createPraiser);

  const ui = useMemo<SessionUi | null>(() => {
    if (current === null || session === null) return null;
    return {
      player,
      index: deps.ctx.index,
      sessionId: session.id,
      date: session.date,
      now: deps.now,
      setMood,
      nextPraise,
      replay,
    };
  }, [current, deps, nextPraise, player, replay, session]);

  const repeatPrompt = () => {
    setReplay((r) => r + 1);
  };

  const resume = () => {
    // From a tap: resumes a suspended or interrupted AudioContext (iOS after the background).
    void unlockAudio();
    // The system dropped the screen lock in the background; this tap may take it again.
    screenWakeLock().request();
    clockRef.current?.resume();
    setPaused(false);
    setReplay((r) => r + 1);
  };

  return (
    <main className={styles.screen} data-testid="session-screen">
      <ParentLockButton onUnlock={onOpenParent} />
      {current !== null && (
        <ol
          className={styles.progress}
          aria-label={strings.session.progress}
          data-testid="session-progress"
        >
          {Array.from({ length: current.total }, (_, i) => (
            <li
              key={i}
              data-state={i < current.index ? 'done' : i === current.index ? 'now' : 'todo'}
            />
          ))}
        </ol>
      )}
      <div className={styles.stage}>
        {current !== null && ui !== null ? (
          <SessionUiContext.Provider value={ui}>
            <Exercise key={current.task.id} task={current.task} onDone={onDone} />
          </SessionUiContext.Provider>
        ) : (
          <Mascot mood={mood} className={styles.greeter} />
        )}
      </div>
      {current !== null && (
        <>
          <Mascot mood={mood} className={styles.cornerMascot} />
          <button
            type="button"
            className={styles.repeat}
            data-testid="repeat-prompt"
            aria-label={strings.session.repeat}
            onClick={repeatPrompt}
          >
            <SpeakerIcon />
          </button>
        </>
      )}
      {paused && (
        <div className={styles.pause} data-testid="session-paused">
          <Mascot mood="idle" className={styles.pauseMascot} />
          <button
            type="button"
            className={styles.pausePlay}
            aria-label={strings.session.resume}
            data-testid="resume-session"
            onClick={resume}
          >
            <PlayIcon />
          </button>
        </div>
      )}
    </main>
  );
}
