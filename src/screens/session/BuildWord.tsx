import { useEffect, useRef, useState } from 'react';
import { itemAudioKey } from '../../engine/prompts';
import type { E6Task } from '../../engine/types';
import {
  buildDrop,
  buildTap,
  createBuild,
  highlighted,
  idle,
  taskResult,
  type BuildState,
} from '../../session/taskMachine';
import { Picture } from '../../ui/Picture';
import { dropTarget } from './dropTarget';
import styles from './exercises.module.css';
import { fitTiles, inSmallLetters } from './fit';
import { useSessionUi } from './sessionUi';
import { useAnswerClock } from './useAnswerClock';
import { usePointerDrag, type DragPoint } from './usePointerDrag';
import { useTaskRuntime } from './useTaskRuntime';

interface BuildWordProps {
  task: E6Task;
  onDone: () => void;
}

const SHAKE_MS = 500;
/** A tap on the same wrong tile this soon is the second tap of a double tap, not a new answer. */
const SAME_TILE_MS = 800;

/**
 * E6 „Ułóż słowo”: drag a tile onto its slot, or tap it (it goes into the first empty slot). Both
 * ways are equal: a small child may find dragging hard.
 */
export function BuildWord({ task, onDone }: BuildWordProps) {
  const ui = useSessionUi();
  const { say, hush, armIdle, stopIdle, finish, skip, tooSoon, sfx } = useTaskRuntime(onDone);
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
      ui.priorHint,
    ),
  );
  const stateRef = useRef(state);
  const update = (next: BuildState) => {
    stateRef.current = next;
    setState(next);
  };
  const lastWrong = useRef<{ index: number; at: number } | null>(null);
  const [shaking, setShaking] = useState<number | null>(null);
  const word = itemAudioKey(task.target, ui.index);

  const intro = async () => {
    stopIdle();
    if (!(await say(task.prompt))) return;
    promptEnded((at) => update({ ...stateRef.current, shownAt: at }));
    armIdle(onIdle);
  };

  const onIdle = () => {
    // Holding a tile is not doing nothing: wait again instead of speaking over the drag.
    if (isDragging()) {
      armIdle(onIdle);
      return;
    }
    const r = idle(stateRef.current);
    update(r.state);
    if (r.hint) {
      ui.saveHint();
      ui.setMood('thinking');
    }
    void intro();
  };

  useEffect(() => {
    void intro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.replay]);

  /** Shows and speaks what happened to a tapped or dropped tile; true when a slot took it. */
  const apply = (index: number, r: ReturnType<typeof buildTap>): boolean => {
    if (r.outcome === 'ignored') return false;
    update(r.state);
    const tileAudio = task.tiles[index]?.audio ?? null;
    const tileSound = tileAudio === null ? [] : [tileAudio];
    switch (r.outcome) {
      case 'right': {
        ui.setMood('happy');
        // SPEC §4: the last syllable is read like the others, then the whole word
        finish(taskResult(task.id, r.state, ui.now()), {
          effect: 'success',
          lead: tileSound,
          keys: [word],
          praise: ui.nextPraise(),
        });
        return true;
      }
      case 'forcedRight':
        finish(taskResult(task.id, r.state, ui.now()), {
          effect: 'placed',
          lead: tileSound,
          keys: [word],
        });
        return true;
      case 'placed':
        hush();
        // The effect comes first: the tile NIE alone would say "no" to a right move.
        void (async () => {
          if ((await sfx('placed')) && (await say(tileSound))) armIdle(onIdle);
        })();
        return true;
      default: {
        const error = r.state.attempts.at(-1);
        if (error) ui.saveAttempt(error);
        ui.setMood('thinking');
        // G29: the tile goes back and is read; then the word again (SPEC §4)
        lastWrong.current = { index, at: ui.now() };
        setShaking(index);
        window.setTimeout(() => setShaking(null), SHAKE_MS);
        hush();
        void (async () => {
          if ((await sfx('soft')) && (await say([...tileSound, word]))) armIdle(onIdle);
        })();
      }
    }
    return false;
  };

  const tap = (index: number) => {
    if (skip() || tooSoon()) return;
    const wrong = lastWrong.current;
    if (wrong?.index === index && ui.now() - wrong.at < SAME_TILE_MS) return;
    apply(index, buildTap(stateRef.current, index, ui.now()));
  };

  const slotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const slotUnder = ({ tile, x, y }: DragPoint): number | null =>
    dropTarget(
      tile,
      { x, y },
      stateRef.current.placed.map((filled, slot) =>
        filled === null ? (slotRefs.current[slot]?.getBoundingClientRect() ?? null) : null,
      ),
    );
  /** The slot that would take the dragged tile now. */
  const [over, setOver] = useState<number | null>(null);

  const { tileProps, isOwnClick, cancel, isDragging } = usePointerDrag({
    enabled: () => stateRef.current.grade === null,
    onTap: tap,
    onMove: (point) => setOver(slotUnder(point)),
    // A drop outside every slot is a slip of the hand, not an answer: the tile glides home.
    onDrop: (point) => {
      const slot = slotUnder(point);
      if (slot === null || tooSoon()) return false;
      return apply(point.index, buildDrop(stateRef.current, point.index, slot, ui.now()));
    },
    onEnd: () => setOver(null),
  });
  useEffect(() => {
    if (ui.paused) cancel();
  }, [cancel, ui.paused]);

  const pulse = highlighted(state);
  return (
    <div
      className={styles.exercise}
      data-testid="exercise"
      data-exercise={task.exercise}
      data-target={task.target}
      data-parts={state.slots.join(' ')}
      data-small={inSmallLetters(task)}
      style={fitTiles(task.tiles.map((t) => t.text))}
      onClick={(event) => {
        if (!isOwnClick(event)) skip();
      }}
    >
      <div className={styles.header}>
        <div className={styles.buildPicture}>
          <Picture word={task.target as `word:${string}`} />
        </div>
      </div>
      <div className={styles.slots}>
        {state.placed.map((tile, slot) => (
          <span
            key={slot}
            ref={(el) => {
              slotRefs.current[slot] = el;
            }}
            className={styles.slot}
            data-testid={`slot-${String(slot)}`}
            data-over={over === slot || undefined}
          >
            {tile === null ? '' : task.tiles[tile]?.text}
          </span>
        ))}
      </div>
      <div className={styles.options} data-variant="text" data-count={task.tiles.length}>
        {task.tiles.map((tile, i) => (
          <button
            key={`${tile.item}-${String(i)}`}
            type="button"
            className={`${styles.option ?? ''} ${styles.draggable ?? ''}`}
            data-testid={`tile-${String(i)}`}
            data-item={tile.item}
            data-variant="text"
            data-used={state.placed.includes(i) || undefined}
            data-pulse={pulse === i || undefined}
            data-shake={shaking === i || undefined}
            disabled={state.placed.includes(i)}
            aria-label={tile.text ?? undefined}
            {...tileProps(i)}
          >
            <span className={styles.optionText}>{tile.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
