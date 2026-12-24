import { useEffect } from 'react';
import { itemAudioKey } from '../../engine/prompts';
import type { Task } from '../../engine/types';
import { Picture } from '../../ui/Picture';
import { Blend } from './Blend';
import { BuildWord } from './BuildWord';
import { ChoiceExercise } from './ChoiceExercise';
import styles from './exercises.module.css';
import { IntroLetter } from './IntroLetter';
import { fitSentence, fitWord } from './fit';
import { useSessionUi } from './sessionUi';
import { TraceLetter } from './TraceLetter';

interface ExerciseProps {
  task: Task;
  onDone: () => void;
}

/** The screen of one task (SPEC §4). Remounted for every task (key = task id). */
export function Exercise({ task, onDone }: ExerciseProps) {
  const { index, player } = useSessionUi();
  const targetSound = [itemAudioKey(task.target, index)];
  // SPEC §9: every sound of the task is decoded before the child needs it
  useEffect(() => {
    const target = itemAudioKey(task.target, index);
    void player.preload([...new Set([...task.requiredAudio.map((need) => need.key), target])]);
  }, [index, player, task]);
  switch (task.exercise) {
    case 'E1_INTRO_LETTER':
      return <IntroLetter task={task} onDone={onDone} />;
    case 'E9_TRACE_LETTER':
      return <TraceLetter task={task} onDone={onDone} />;
    case 'E4_BLEND':
      return <Blend task={task} onDone={onDone} />;
    case 'E6_BUILD_WORD':
      return <BuildWord task={task} onDone={onDone} />;
    case 'E0_FIRST_SOUND_PIC':
      return (
        <ChoiceExercise
          task={task}
          prompt={task.prompt}
          options={task.options}
          correctIndex={task.correctIndex}
          variant="sound"
          header={
            <div className={styles.cuePicture}>
              <Picture word={task.cueWord} />
            </div>
          }
          rightKeys={targetSound}
          onDone={onDone}
        />
      );
    case 'E3_FIRST_LETTER':
      return (
        <ChoiceExercise
          task={task}
          prompt={task.prompt}
          options={task.options}
          correctIndex={task.correctIndex}
          variant="text"
          header={
            <div className={styles.cuePicture}>
              <Picture word={task.cueWord} />
            </div>
          }
          rightKeys={targetSound}
          onDone={onDone}
        />
      );
    case 'E7_READ_MATCH':
      return (
        <ChoiceExercise
          task={task}
          prompt={task.prompt}
          options={task.options}
          correctIndex={task.correctIndex}
          variant="picture"
          header={
            <span className={styles.readWord} style={fitWord(task.text)} data-testid="read-word">
              {task.text}
            </span>
          }
          hint={task.hint}
          rightKeys={task.reward}
          onDone={onDone}
        />
      );
    case 'E8_READ_SENTENCE':
      return (
        <ChoiceExercise
          task={task}
          prompt={task.prompt}
          options={task.options}
          correctIndex={task.correctIndex}
          variant={task.options.some(({ scene = [] }) => scene.length > 1) ? 'scene' : 'picture'}
          header={(sounding) => (
            <p
              className={styles.sentence}
              style={fitSentence(task.words)}
              data-testid="read-sentence"
            >
              {task.words.map((word, i) => (
                <span key={i} data-now={sounding === i || undefined}>
                  {word}
                </span>
              ))}
            </p>
          )}
          hint={task.hint}
          rightKeys={task.reward}
          onDone={onDone}
        />
      );
    case 'E2_FIND_LETTER':
    case 'E5_FIND_SYLLABLE':
      return (
        <ChoiceExercise
          task={task}
          prompt={task.prompt}
          options={task.options}
          correctIndex={task.correctIndex}
          variant="text"
          rightKeys={targetSound}
          onDone={onDone}
        />
      );
  }
}
