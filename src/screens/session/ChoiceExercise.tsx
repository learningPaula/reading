import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { PlayableKey } from '../../audio/player';
import type { AudioKey } from '../../content/types';
import { isWordId } from '../../engine/ids';
import type { Task, TaskOption } from '../../engine/types';
import {
  applyHint,
  choiceTap,
  createChoice,
  highlighted,
  idle,
  taskResult,
  type ChoiceState,
} from '../../session/taskMachine';
import { Picture } from '../../ui/Picture';
import { BulbIcon, SpeakerIcon } from '../../ui/icons';
import { strings } from '../../content/strings.pl';
import styles from './exercises.module.css';
import { fitTiles, inSmallLetters } from './fit';
import { useSessionUi } from './sessionUi';
import { useAnswerClock } from './useAnswerClock';
import { IDLE_MS, SENTENCE_IDLE_MS, useTaskRuntime } from './useTaskRuntime';

/** scene: two pictures on every tile (E8). */
export type ChoiceVariant = 'text' | 'picture' | 'scene' | 'sound';

interface ChoiceExerciseProps {
  task: Task;
  prompt: readonly AudioKey[];
  options: readonly TaskOption[];
  correctIndex: number;
  variant: ChoiceVariant;
  /**
   * Above the options: the picture (E3), the word (E7) or the sentence (E8) to read. A function gets
   * the number of the sound that the hint button plays now.
   */
  header?: ReactNode | ((sounding: number | null) => ReactNode);
  /** Hint button: the word's parts (E7) or the words of the sentence (E8), one by one. */
  hint?: readonly AudioKey[];
  /** Spoken after the right answer (the target's sound; E7, E8: what the child has read). */
  rightKeys: readonly PlayableKey[];
  onDone: () => void;
}

/** Pause between the sounds of E0's buttons, played one by one after the prompt (G29). */
const OPTION_GAP_MS = 350;
/** Between the sounds of the hint. */
const HINT_GAP_MS = 200;
const SHAKE_MS = 500;

/** E2, E3, E5, E7, E8, E0 and the E4 question: tap the right option (SPEC §4). */
export function ChoiceExercise(props: ChoiceExerciseProps) {
  const { task, prompt, options, correctIndex, variant, header, hint, rightKeys, onDone } = props;
  const ui = useSessionUi();
  const runtime = useTaskRuntime(onDone);
  const { say, gap, hush, armIdle, stopIdle, finish, skip, tooSoon, sfx } = runtime;
  const promptEnded = useAnswerClock();
  const [state, setState] = useState<ChoiceState>(() =>
    createChoice(
      {
        sessionId: ui.sessionId,
        date: ui.date,
        taskIndex: task.index,
        exercise: task.exercise,
        target: task.target,
        scheduled: task.scheduled,
      },
      options.map((o) => o.item),
      correctIndex,
      ui.now(),
      ui.priorAttempts,
      ui.priorHint,
    ),
  );
  const stateRef = useRef(state);
  const update = (next: ChoiceState) => {
    stateRef.current = next;
    setState(next);
  };
  // E0: taps count only after every option was heard once (G29).
  const [ready, setReady] = useState(variant !== 'sound');
  const [playing, setPlaying] = useState<number | null>(null);
  const [shaking, setShaking] = useState<number | null>(null);
  const [sounding, setSounding] = useState<number | null>(null);
  const hintRun = useRef(0);
  const sentence = task.exercise === 'E8_READ_SENTENCE';
  const idleMs = sentence ? SENTENCE_IDLE_MS : IDLE_MS;

  // intro and onIdle call each other; the effects reach intro through a ref.
  const introRef = useRef<() => Promise<void>>(() => Promise.resolve());

  const onIdle = () => {
    const r = idle(stateRef.current);
    update(r.state);
    if (r.hint) {
      ui.saveHint();
      ui.setMood('thinking');
    }
    void introRef.current();
  };

  const intro = async () => {
    stopIdle();
    if (!(await say(prompt))) return;
    if (variant === 'sound') {
      for (const [i, option] of options.entries()) {
        if (option.audio === null) continue;
        setPlaying(i);
        const ok = await say([option.audio]);
        setPlaying(null);
        if (!ok || !(await gap(OPTION_GAP_MS))) return;
      }
      setReady(true);
    }
    promptEnded((at) => update({ ...stateRef.current, shownAt: at }));
    armIdle(onIdle, idleMs);
  };

  useLayoutEffect(() => {
    introRef.current = intro;
  });

  // The first intro, and again for every replay request (🔊, back from the pause screen).
  useEffect(() => {
    void introRef.current();
  }, [ui.replay]);

  /** A sentence takes longer than all feedback may: the time counts from its end (G28). */
  const spoken = sentence ? { lead: rightKeys, keys: [] } : { keys: rightKeys };

  const tap = (index: number) => {
    if (skip()) return;
    if (!ready || tooSoon()) return;
    const r = choiceTap(stateRef.current, index, ui.now());
    if (r.outcome === 'ignored') return;
    update(r.state);
    switch (r.outcome) {
      case 'right': {
        ui.setMood('happy');
        finish(taskResult(task.id, r.state, ui.now()), {
          effect: 'success',
          ...spoken,
          praise: ui.nextPraise(),
        });
        return;
      }
      case 'forcedRight':
        finish(taskResult(task.id, r.state, ui.now()), { effect: null, ...spoken });
        return;
      default: {
        const error = r.state.attempts.at(-1);
        if (error) ui.saveAttempt(error);
        ui.setMood('thinking');
        setShaking(index);
        window.setTimeout(() => setShaking(null), SHAKE_MS);
        hush();
        void (async () => {
          if (await sfx('soft')) void introRef.current();
        })();
      }
    }
  };

  /** Every sound of the hint on its own, so that the header can show which one it is. */
  const sayHint = async (keys: readonly AudioKey[]) => {
    const mine = ++hintRun.current;
    let more = true;
    for (const [i, key] of keys.entries()) {
      setSounding(i);
      more = (await say([key])) && (i === keys.length - 1 || (await gap(HINT_GAP_MS)));
      if (hintRun.current !== mine) return; // tapped again: the newer hint shows its own sounds
      if (!more) break;
    }
    setSounding(null);
    if (more) armIdle(onIdle, idleMs);
  };

  const onHint = () => {
    if (skip() || tooSoon()) return;
    update(applyHint(stateRef.current));
    ui.saveHint();
    ui.setMood('thinking');
    stopIdle();
    if (hint) void sayHint(hint);
  };

  const pulse = highlighted(state);
  return (
    <div
      className={styles.exercise}
      data-testid="exercise"
      data-exercise={task.exercise}
      data-target={task.target}
      data-ready={ready}
      data-small={inSmallLetters(task)}
      style={fitTiles(variant === 'text' ? options.map((o) => o.text) : [], options.length)}
      // click, not pointerdown: the whole touch is used up before the next task appears under it
      onClick={() => {
        skip();
      }}
    >
      {header !== undefined && (
        <div className={styles.header}>
          {typeof header === 'function' ? header(sounding) : header}
        </div>
      )}
      <div className={styles.options} data-variant={variant} data-count={options.length}>
        {options.map((option, i) => (
          <button
            key={`${option.item}-${String(i)}`}
            type="button"
            className={styles.option}
            data-testid={`option-${String(i)}`}
            data-item={option.item}
            data-variant={variant}
            data-color={i}
            data-off={state.disabled.includes(i) || undefined}
            data-pulse={pulse === i || undefined}
            data-shake={shaking === i || undefined}
            data-playing={playing === i || undefined}
            aria-label={variant === 'text' ? (option.text ?? undefined) : `${String(i + 1)}`}
            onClick={(event) => {
              event.stopPropagation();
              tap(i);
            }}
          >
            {variant === 'text' && <span className={styles.optionText}>{option.text}</span>}
            {(variant === 'picture' || variant === 'scene') &&
              (option.scene ?? [option.item])
                .filter(isWordId)
                .map((word) => <Picture key={word} word={word} />)}
            {variant === 'sound' && <SpeakerIcon />}
          </button>
        ))}
      </div>
      {hint !== undefined && (
        <button
          type="button"
          className={styles.hintButton}
          data-testid="hint-button"
          aria-label={strings.session.hint}
          onClick={onHint}
        >
          <BulbIcon />
        </button>
      )}
    </div>
  );
}
