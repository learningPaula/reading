import { useEffect, useRef, useState } from 'react';
import { itemAudioKey } from '../../engine/prompts';
import type { E6Task, TaskResult } from '../../engine/types';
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
import { useSessionUi } from './sessionUi';
import { useTaskRuntime } from './useTaskRuntime';

interface BuildWordProps {
  task: E6Task;
  onDone: (result: TaskResult) => void;
}

const SHAKE_MS = 500;

/** E6 „Ułóż słowo” (Etap 4: a tapped tile goes into the next slot; dragging comes in Etap 5). */
export function BuildWord({ task, onDone }: BuildWordProps) {
  const ui = useSessionUi();
  const { say, armIdle, stopIdle, finish, skip, sfx } = useTaskRuntime(onDone);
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
    const s = stateRef.current;
    if (s.attempts.length === 0 && s.placed.every((p) => p === null)) {
      update({ ...s, shownAt: ui.now() });
    }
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
    if (skip()) return;
    const r = buildTap(stateRef.current, index, ui.now());
    if (r.outcome === 'ignored') return;
    update(r.state);
    const tileSound = task.tiles[index]?.audio ?? null;
    switch (r.outcome) {
      case 'right': {
        ui.setMood('happy');
        const praise = ui.nextPraise();
        finish(
          taskResult(task.id, r.state, ui.now()),
          praise === null ? [word] : [word, praise],
          'success',
        );
        return;
      }
      case 'forcedRight':
        finish(taskResult(task.id, r.state, ui.now()), [word], null);
        return;
      case 'placed':
        stopIdle();
        void (async () => {
          if (tileSound === null || (await say([tileSound]))) armIdle(onIdle);
        })();
        return;
      default:
        // G29: the tile goes back and is read
        setShaking(index);
        window.setTimeout(() => setShaking(null), SHAKE_MS);
        sfx('soft');
        stopIdle();
        void (async () => {
          if (tileSound === null || (await say([tileSound]))) armIdle(onIdle);
        })();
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
      onPointerDown={() => {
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
            onPointerDown={(event) => {
              event.stopPropagation();
            }}
          >
            <span className={styles.optionText}>{tile.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
