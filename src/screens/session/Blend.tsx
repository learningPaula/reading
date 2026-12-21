import { useEffect, useState } from 'react';
import { itemAudioKey } from '../../engine/prompts';
import type { E4Task } from '../../engine/types';
import { ungradedResult } from '../../session/taskMachine';
import { strings } from '../../content/strings.pl';
import { ArrowIcon } from '../../ui/icons';
import { ChoiceExercise } from './ChoiceExercise';
import styles from './exercises.module.css';
import { useSessionUi } from './sessionUi';
import { useTaskRuntime } from './useTaskRuntime';

interface BlendProps {
  task: E4Task;
  onDone: () => void;
}

/**
 * E4 „Zjeżdżalnia” (Etap 4: tap the arrow, G29): the parts slide together while the demo plays
 * („mmm… aaa… MA”), then the question „Gdzie jest MA?” when the task has one.
 */
export function Blend({ task, onDone }: BlendProps) {
  const ui = useSessionUi();
  const { say, armIdle, stopIdle, finish, skip } = useTaskRuntime(onDone);
  const [phase, setPhase] = useState<'parts' | 'sliding' | 'question'>('parts');

  const intro = async () => {
    stopIdle();
    // 🔊 or a pause during the slide: the demo starts over (it was cut)
    setPhase('parts');
    if (await say(task.prompt)) armIdle(() => void intro());
  };

  useEffect(() => {
    if (phase !== 'question') void intro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.replay]);

  const slide = () => {
    if (skip() || phase !== 'parts') return;
    setPhase('sliding');
    ui.setMood('happy');
    stopIdle();
    void (async () => {
      if (!(await say(task.demo))) return;
      if (task.question === null)
        finish(ungradedResult(task.id, ui.now()), { effect: null, keys: [] });
      else setPhase('question');
    })();
  };

  if (phase === 'question' && task.question !== null) {
    return (
      <ChoiceExercise
        task={task}
        prompt={task.question.prompt}
        options={task.question.options}
        correctIndex={task.question.correctIndex}
        variant="text"
        rightKeys={[itemAudioKey(task.target, ui.index)]}
        onDone={onDone}
      />
    );
  }

  const [first, second] = task.parts;
  return (
    <div
      className={styles.exercise}
      data-testid="exercise"
      data-exercise={task.exercise}
      data-target={task.target}
    >
      <div className={styles.blend} data-phase={phase}>
        <span className={styles.part} data-role="first">
          {first.text}
        </span>
        <button
          type="button"
          className={styles.arrow}
          data-testid="blend-arrow"
          aria-label={strings.session.blend}
          disabled={phase !== 'parts'}
          onClick={slide}
        >
          <ArrowIcon />
        </button>
        <span className={styles.part} data-role="second">
          {second.text}
        </span>
      </div>
    </div>
  );
}
