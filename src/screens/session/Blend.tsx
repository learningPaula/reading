import { useEffect, useState } from 'react';
import { itemText } from '../../engine/ids';
import { itemAudioKey } from '../../engine/prompts';
import type { AudioKey, ContentIndex, E4Task } from '../../engine/types';
import { prefersReducedMotion } from '../../platform/motion';
import { ungradedResult } from '../../session/taskMachine';
import { strings } from '../../content/strings.pl';
import { ArrowIcon } from '../../ui/icons';
import { ChoiceExercise } from './ChoiceExercise';
import styles from './exercises.module.css';
import { fitTiles, inSmallLetters } from './fit';
import { useSessionUi } from './sessionUi';
import { useTaskRuntime } from './useTaskRuntime';

interface BlendProps {
  task: E4Task;
  onDone: () => void;
}

/** One slide of a tile; = the transition of .part in exercises.module.css (SPEC §4: <= 600 ms). */
export const SLIDE_MS = 450;
/** Between two sounds of the demo. */
const BEAT_GAP_MS = 120;
/** The joined syllable stays this long after its sound. */
const HOLD_MS = 600;

/**
 * parts: waiting for the arrow. first, second: that part sounds and slides to the middle. joined:
 * both are there, silent. merged: one tile with the syllable, which sounds.
 */
type Beat = 'parts' | 'first' | 'second' | 'joined' | 'merged';

/** What the picture does while each sound of the demo plays (task.demo, G10). */
function demoBeats(task: E4Task, index: ContentIndex): { key: AudioKey; beat: Beat }[] {
  const [first, second] = task.parts.map((part) => itemAudioKey(part.item, index));
  return task.demo.map((key, i) => {
    if (i === task.demo.length - 1) return { key, beat: 'merged' };
    if (key === first) return { key, beat: 'first' };
    return { key, beat: key === second ? 'second' : 'joined' };
  });
}

/**
 * E4 „Zjeżdżalnia”: a tap on the arrow (or on the first part) starts the demo. The sounds lead:
 * each part slides while it is heard („mmm…”, „aaa…”), then both become one tile and the syllable
 * is heard („MA”). A stop has no sound of its own (G10), so its tile slides first, in silence.
 * Then the question „Gdzie jest MA?” when the task has one.
 */
export function Blend({ task, onDone }: BlendProps) {
  const ui = useSessionUi();
  const runtime = useTaskRuntime(onDone);
  const { say, gap, hush, armIdle, stopIdle, finish, isFinished, skip, tooSoon } = runtime;
  const [beat, setBeat] = useState<Beat>('parts');
  const [asking, setAsking] = useState(false);

  const intro = async () => {
    if (isFinished()) return; // the joined syllable stays until the next task
    stopIdle();
    // 🔊 or a pause during the slide: the demo starts over (it was cut)
    setBeat('parts');
    if (await say(task.prompt)) armIdle(() => void intro());
  };

  useEffect(() => {
    if (!asking) void intro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.replay]);

  /** Runs the demo; false when it was interrupted. */
  const demo = async (): Promise<boolean> => {
    const slideMs = prefersReducedMotion() ? 0 : SLIDE_MS;
    let shown: Beat = 'parts';
    for (const { key, beat: next } of demoBeats(task, ui.index)) {
      // both tiles have to meet before they become one
      if (next === 'merged' && shown !== 'second' && shown !== 'joined') {
        setBeat('joined');
        if (!(await gap(slideMs))) return false;
      }
      shown = next;
      setBeat(next);
      // a recording shorter than the slide must not cut it
      const [said, slid] = await Promise.all([say([key]), gap(next === 'merged' ? 0 : slideMs)]);
      if (!said || !slid || !(await gap(BEAT_GAP_MS))) return false;
    }
    return gap(HOLD_MS);
  };

  const slide = () => {
    if (skip() || tooSoon() || beat !== 'parts') return;
    ui.setMood('happy');
    hush();
    void (async () => {
      // its first beat is shown at once, before any sound has to be loaded
      if (!(await demo())) return;
      if (task.question === null) {
        finish(ungradedResult(task.id, ui.now()), { effect: null, keys: [] });
      } else {
        setAsking(true);
      }
    })();
  };

  if (asking && task.question !== null) {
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
      data-small={inSmallLetters(task)}
      style={fitTiles([first.text, second.text])}
    >
      <div className={styles.blend} data-testid="blend" data-beat={beat}>
        {beat === 'merged' ? (
          <span className={styles.merged} data-testid="blend-merged">
            {task.text ?? itemText(ui.index, task.target)}
          </span>
        ) : (
          <>
            <span
              className={styles.part}
              data-role="first"
              data-testid="blend-first"
              onClick={slide}
            >
              {first.text}
            </span>
            <button
              type="button"
              className={styles.arrow}
              data-testid="blend-arrow"
              aria-label={strings.session.blend}
              disabled={beat !== 'parts'}
              onClick={slide}
            >
              <ArrowIcon />
            </button>
            <span className={styles.part} data-role="second" data-testid="blend-second">
              {second.text}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
