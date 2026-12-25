import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { unlockAudio } from '../../audio/audioContext';
import { useAudioServices, useRecordedKeys } from '../../audio/audioServices';
import type { PlayableKey } from '../../audio/player';
import { CHILD_NAME_KEY } from '../../audio/recordingList';
import { ParentLockButton } from '../../app/ParentLockButton';
import { PRAISE } from '../../content/phrases';
import { strings } from '../../content/strings.pl';
import type { PhraseKey } from '../../content/types';
import type { AttemptLog, SessionEndReason, Task, TaskResult } from '../../engine/types';
import { createActiveClock, type ActiveClock } from '../../session/activeClock';
import { openSession, type SessionHandle } from '../../session/runner';
import { withLimit } from '../../storage/withLimit';
import { useRunnerDeps } from '../../session/runnerDeps';
import { SETTLE_MS } from '../../platform/taps';
import { screenWakeLock } from '../../platform/wakeLock';
import { Mascot, type MascotMood } from '../../ui/Mascot';
import { PlayIcon, SpeakerIcon } from '../../ui/icons';
import type { AdventureMap as AdventureMapData } from '../../engine/adventureMap';
import { AdventureMap } from './AdventureMap';
import { Exercise } from './Exercise';
import styles from './SessionScreen.module.css';
import { SessionUiContext, type SessionUi } from './sessionUi';

export type SessionOutcome =
  | { kind: 'ended'; reason: SessionEndReason; handle: SessionHandle }
  | { kind: 'doneForToday' }
  | { kind: 'needsParent' }
  /** The child came back on another day: yesterday's session is over, today's begins. */
  | { kind: 'newDay' }
  | { kind: 'failed' };

interface SessionScreenProps {
  onEnd: (outcome: SessionOutcome) => void;
  onOpenParent: () => void;
}

/** A mood lasts this long, then the mascot is itself again. */
const MOOD_MS: Readonly<Record<Exclude<MascotMood, 'idle'>, number>> = {
  happy: 1200,
  thinking: 2600,
  waving: 3000,
};
/**
 * The map stays this long after „Poczytamy?” (SPEC §3.2: a few seconds in all): counted from the
 * end, so that ▶ does not vanish under a finger that reaches for it. ▶ goes on at once.
 */
export const MAP_AFTER_GREETING_MS = 2500;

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
  attempts: readonly AttemptLog[];
  hinted: boolean;
}

/**
 * The running session (SPEC §3.3, §5.1): greeting with the adventure map, then one task screen after
 * another; every answer is stored before the next task is planned. Only visible time counts (G25): hiding the app
 * pauses the session; back from the background a pause screen waits for a tap, which resumes audio
 * and repeats the prompt. Nothing speaks, waits or advances behind the pause screen.
 */
export function SessionScreen({ onEnd, onOpenParent }: SessionScreenProps) {
  const deps = useRunnerDeps();
  const { player } = useAudioServices();
  const recorded = useRecordedKeys();
  const [current, setCurrent] = useState<Current | null>(null);
  // an object, so that the same mood again (a second error) starts its time anew
  const [feeling, setFeeling] = useState<{ mood: MascotMood }>({ mood: 'idle' });
  const { mood } = feeling;
  const setMood = useCallback((next: MascotMood) => setFeeling({ mood: next }), []);
  /** The greeting before the first task, with the map of the day (or without one). */
  const [opening, setOpening] = useState<{ map: AdventureMapData | null } | null>(null);
  const skipOpening = useRef<(() => void) | null>(null);
  const openedAt = useRef(0);
  const [paused, setPaused] = useState(false);
  const [replay, setReplay] = useState(0);
  const handleRef = useRef<SessionHandle | null>(null);
  const clockRef = useRef<ActiveClock | null>(null);
  const ended = useRef(false);
  const pausedRef = useRef(false);
  /** Called when the pause ends (or the session does). */
  const resumeWaiters = useRef<(() => void)[]>([]);
  /** The answer being stored; false = it could not be stored. */
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));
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

  const pause = useCallback(() => {
    pausedRef.current = true;
    player.stopAll();
    setPaused(true);
  }, [player]);

  const untilResumed = useCallback(
    () =>
      pausedRef.current
        ? new Promise<void>((resolve) => {
            resumeWaiters.current.push(resolve);
          })
        : Promise.resolve(),
    [],
  );

  /** Plans and stores the next task; ends the session when there is none. */
  const plan = useCallback(async (): Promise<Current | null> => {
    const handle = handleRef.current;
    const clock = clockRef.current;
    if (handle === null || clock === null || ended.current) return null;
    const step = await withLimit(handle.next(clock.activeMs()));
    if (ended.current) return null;
    if (step.kind === 'end') {
      end(
        step.reason === 'needsParent'
          ? { kind: 'needsParent' }
          : { kind: 'ended', reason: step.reason, handle },
      );
      return null;
    }
    return {
      task: step.task,
      index: step.index,
      total: step.total,
      attempts: step.attempts,
      hinted: step.hinted,
    };
  }, [end]);

  const show = useCallback(
    (next: Current | null) => {
      if (next === null) return;
      setMood('idle');
      setCurrent(next);
    },
    [setMood],
  );

  // Open the session, plan the first task (no map and no greeting when there is none), greet.
  useEffect(() => {
    let cancelled = false;
    ended.current = false;
    void (async () => {
      try {
        const handle = await withLimit(openSession(deps));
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
          onHidden: pause,
        });
        const first = await plan();
        if (cancelled || first === null) return;
        openedAt.current = Date.now();
        setOpening({ map: handle.map });
        setMood('waving');
        const greeting: PlayableKey[] = ['phr:czesc'];
        if (recorded.has(CHILD_NAME_KEY)) greeting.push(CHILD_NAME_KEY);
        greeting.push('phr:poczytamy');
        if (!pausedRef.current) {
          const greet = async () => {
            await player.playSequence(greeting);
            if (handle.map === null) return;
            await new Promise((resolve) => window.setTimeout(resolve, MAP_AFTER_GREETING_MS));
          };
          await Promise.race([
            greet(),
            new Promise<void>((resolve) => (skipOpening.current = resolve)),
          ]);
        }
        await untilResumed();
        if (cancelled) return;
        show(first);
      } catch {
        if (!cancelled) end({ kind: 'failed' });
      }
    })();
    return () => {
      cancelled = true;
      clockRef.current?.dispose();
      // After end() the player may already speak for the next screen ("Poproś rodzica o pomoc.").
      if (!ended.current) player.stopAll();
      ended.current = true;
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
    if (feeling.mood === 'idle') return;
    const timer = window.setTimeout(() => setMood('idle'), MOOD_MS[feeling.mood]);
    return () => window.clearTimeout(timer);
  }, [feeling, setMood]);

  // The tasks' way to store and to rest (through refs, so it never changes during a session).
  const [store] = useState(() => ({
    saveAttempt: (attempt: AttemptLog) => {
      // Best effort: the same attempt is written again with the answer.
      handleRef.current?.logAttempt(attempt).catch(() => undefined);
    },
    saveHint: () => {
      handleRef.current?.logHint().catch(() => undefined);
    },
    saveAnswer: (result: TaskResult) => {
      const handle = handleRef.current;
      if (handle === null) return;
      saving.current = withLimit(handle.answer(result)).then(
        () => true,
        () => false,
      );
    },
    /** Nobody answers: like hiding the app, but the screen may now go dark. */
    rest: () => {
      clockRef.current?.pause();
      screenWakeLock().release();
      pause();
    },
  }));

  const onDone = useCallback(() => {
    void (async () => {
      try {
        const saved = await saving.current;
        if (!saved) {
          end({ kind: 'failed' });
          return;
        }
        await untilResumed();
        show(await plan());
      } catch {
        end({ kind: 'failed' });
      }
    })();
  }, [end, plan, show, untilResumed]);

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
      paused,
      priorAttempts: current.attempts,
      priorHint: current.hinted,
      ...store,
    };
  }, [current, deps, nextPraise, paused, player, replay, session, store, setMood]);

  const repeatPrompt = () => {
    setReplay((r) => r + 1);
  };

  /** ▶ on the map: do not wait for the greeting. A double tap on Start's ▶ must not do it. */
  const skipMap = () => {
    if (Date.now() - openedAt.current < SETTLE_MS) return;
    player.stopAll();
    skipOpening.current?.();
  };

  const resume = () => {
    // From a tap: resumes a suspended or interrupted AudioContext (iOS after the background).
    void unlockAudio();
    // The system dropped the screen lock in the background; this tap may take it again.
    screenWakeLock().request();
    if (session !== null && deps.today() !== session.date) {
      end({ kind: 'newDay' });
      return;
    }
    clockRef.current?.resume();
    pausedRef.current = false;
    setPaused(false);
    setReplay((r) => r + 1);
    for (const go of resumeWaiters.current.splice(0)) go();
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
      <div className={styles.stage} data-task={current !== null || undefined}>
        {current !== null && ui !== null ? (
          <SessionUiContext.Provider value={ui}>
            <Exercise key={current.task.id} task={current.task} onDone={onDone} />
          </SessionUiContext.Provider>
        ) : opening === null ? null : opening.map === null ? (
          <Mascot mood={mood} className={styles.greeter} />
        ) : (
          <AdventureMap map={opening.map} mood={mood} onPlay={skipMap} />
        )}
      </div>
      {current !== null && (
        <>
          <Mascot mood={mood} pose="peek" className={styles.cornerMascot} testId="session-mascot" />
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
          <Mascot mood="waving" className={styles.pauseMascot} />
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
