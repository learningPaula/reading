import { useEffect, useRef, useState } from 'react';
import { itemAudioKey } from '../../engine/prompts';
import type { E6Task } from '../../engine/types';
import {
  buildTap,
  createBuild,
  highlighted,
  idle,
  taskResult,
  type BuildState,
} from '../../session/taskMachine';
import { Picture } from '../../ui/Picture';
import styles from './exercises.module.css';
import { fitTiles } from './fit';
import { useSessionUi } from './sessionUi';
import { useAnswerClock } from './useAnswerClock';
import { useTaskRuntime } from './useTaskRuntime';

interface BuildWordProps {
  task: E6Task;
  onDone: () => void;
}

const SHAKE_MS = 500;
/** Between the soft sound of a wrong tile and the tile's own sound. */
const AFTER_WRONG_MS = 250;

/** E6 „Ułóż słowo” (Etap 4: a tapped tile goes into the next slot; dragging comes in Etap 5). */
export function BuildWord({ task, onDone }: BuildWordProps) {
  const ui = useSessionUi();
  const { say, gap, hush, armIdle, stopIdle, finish, skip, tooSoon, sfx } = useTaskRuntime(onDone);
  const promptEnded = useAnswerClock();
  const [state, setState] = useState<BuildState>(() =>
    createBuild(
      {
        sessionId: ui.sessionId,
        date: ui.date,
        taskIndex: task.index,
        exercise: task.exercise,
        target: task.target,
        scheduled: task.scheduled,
      },
      task.tiles.map((t) => t.item),
      task.solution,
      ui.now(),
      ui.priorAttempts,
    ),
  );
  const stateRef = useRef(state);
  const update = (next: BuildState) => {
    stateRef.current = next;
    setState(next);
  };
  const [shaking, setShaking] = useState<number | null>(null);
  const word = itemAudioKey(task.target, ui.index);

  const intro = async () => {
    stopIdle();
    if (!(await say(task.prompt))) return;
    promptEnded((at) => update({ ...stateRef.current, shownAt: at }));
    armIdle(onIdle);
  };

  const onIdle = () => {
    update(idle(stateRef.current).state);
    void intro();
  };

  useEffect(() => {
    void intro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.replay]);

  const tap = (index: number) => {
    if (skip() || tooSoon()) return;
    const r = buildTap(stateRef.current, index, ui.now());
    if (r.outcome === 'ignored') return;
    update(r.state);
    const tileAudio = task.tiles[index]?.audio ?? null;
    const tileSound = tileAudio === null ? [] : [tileAudio];
    switch (r.outcome) {
      case 'right': {
        ui.setMood('happy');
        // SPEC §4: the last syllable is read like the others, then the whole word
        finish(taskResult(task.id, r.state, ui.now()), {
          lead: tileSound,
          effect: 'success',
          keys: [word],
          praise: ui.nextPraise(),
        });
        return;
      }
      case 'forcedRight':
        finish(taskResult(task.id, r.state, ui.now()), {
          lead: tileSound,
          effect: null,
          keys: [word],
        });
        return;
      case 'placed':
        stopIdle();
        void (async () => {
          if (await say(tileSound)) armIdle(onIdle);
        })();
        return;
      default: {
        const error = r.state.attempts.at(-1);
        if (error) ui.saveAttempt(error);
        // G29: the tile goes back and is read; then the word again (SPEC §4)
        setShaking(index);
        window.setTimeout(() => setShaking(null), SHAKE_MS);
        hush();
        sfx('soft');
        void (async () => {
          if ((await gap(AFTER_WRONG_MS)) && (await say([...tileSound, word]))) armIdle(onIdle);
        })();
      }
    }
  };

  const pulse = highlighted(state);
  return (
    <div
      className={styles.exercise}
      data-testid="exercise"
      data-exercise={task.exercise}
      data-target={task.target}
      data-parts={state.slots.join(' ')}
      style={fitTiles(task.tiles.map((t) => t.text))}
      onClick={() => {
        skip();
      }}
    >
      <div className={styles.header}>
        <div className={styles.buildPicture}>
          <Picture word={task.target as `word:${string}`} />
        </div>
      </div>
      <div className={styles.slots}>
        {state.placed.map((tile, slot) => (
          <span key={slot} className={styles.slot} data-testid={`slot-${String(slot)}`}>
            {tile === null ? '' : task.tiles[tile]?.text}
          </span>
        ))}
      </div>
      <div className={styles.options} data-variant="text" data-count={task.tiles.length}>
        {task.tiles.map((tile, i) => (
          <button
            key={`${tile.item}-${String(i)}`}
            type="button"
            className={styles.option}
            data-testid={`tile-${String(i)}`}
            data-item={tile.item}
            data-variant="text"
            data-used={state.placed.includes(i) || undefined}
            data-pulse={pulse === i || undefined}
            data-shake={shaking === i || undefined}
            disabled={state.placed.includes(i)}
            aria-label={tile.text ?? undefined}
            onClick={(event) => {
              event.stopPropagation();
              tap(i);
            }}
          >
            <span className={styles.optionText}>{tile.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
