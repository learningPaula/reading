import { useEffect, useRef, useState } from 'react';
import { isSmallId } from '../../engine/ids';
import { itemAudioKey } from '../../engine/prompts';
import type { E1Task } from '../../engine/types';
import { ungradedResult } from '../../session/taskMachine';
import { Picture } from '../../ui/Picture';
import styles from './exercises.module.css';
import { useSessionUi } from './sessionUi';
import { useTaskRuntime } from './useTaskRuntime';

interface IntroLetterProps {
  task: E1Task;
  onDone: () => void;
}

/**
 * E1: the new letter, big; each touch plays its sound; not graded (SPEC §4). A small letter comes next
 * to its capital, which the child knows: „A a”.
 */
export function IntroLetter({ task, onDone }: IntroLetterProps) {
  const ui = useSessionUi();
  const { say, armIdle, stopIdle, finish, skip, tooSoon } = useTaskRuntime(onDone);
  const [touches, setTouches] = useState(0);
  const touchesRef = useRef(0);
  const sound = itemAudioKey(task.letter, ui.index);
  const small = task.small ?? null;
  const capitalKnown = small !== null && isSmallId(task.target);

  const intro = async () => {
    stopIdle();
    if (await say(task.prompt)) armIdle(() => void intro());
  };

  useEffect(() => {
    void intro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.replay]);

  const touch = () => {
    if (skip() || tooSoon()) return;
    const count = touchesRef.current + 1;
    if (count > task.touches) return;
    touchesRef.current = count;
    setTouches(count);
    ui.setMood('happy');
    if (count === task.touches) {
      finish(ungradedResult(task.id, ui.now()), { effect: null, keys: [sound] });
      return;
    }
    stopIdle();
    void (async () => {
      if (await say([sound])) armIdle(() => void intro());
    })();
  };

  return (
    <div
      className={styles.exercise}
      data-testid="exercise"
      data-exercise={task.exercise}
      data-target={task.target}
      data-touches={task.touches}
    >
      <div className={styles.intro}>
        <button
          type="button"
          className={styles.bigLetter}
          data-testid="intro-letter"
          data-pulse={touches < task.touches || undefined}
          data-pair={small !== null || undefined}
          aria-label={small ?? task.glyph}
          onClick={touch}
        >
          <span data-known={capitalKnown || undefined}>{task.glyph}</span>
          {small !== null && <span data-testid="intro-small">{small}</span>}
        </button>
        {task.cueWord !== null && (
          <div className={styles.introPicture}>
            <Picture word={task.cueWord} />
          </div>
        )}
      </div>
      <div className={styles.touchDots} aria-hidden="true">
        {Array.from({ length: task.touches }, (_, i) => (
          <span key={i} data-on={i < touches || undefined} />
        ))}
      </div>
    </div>
  );
}
