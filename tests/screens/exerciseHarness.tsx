import { vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import type { AttemptLog, Task, TaskResult } from '../../src/engine/types';
import { Exercise } from '../../src/screens/session/Exercise';
import { SessionUiContext, type SessionUi } from '../../src/screens/session/sessionUi';
import { createTimedPlayer } from '../session/timedPlayer';

/** Shows one task the way SessionScreen does, with a player whose sounds take time. */
export function showTask(task: Task, msPerKey = 200, change: Partial<SessionUi> = {}) {
  const timed = createTimedPlayer(msPerKey);
  const answers: TaskResult[] = [];
  const attempts: AttemptLog[] = [];
  const onDone = vi.fn();
  const saveHint = vi.fn();
  const rest = vi.fn();
  let ui: SessionUi = {
    player: timed.player,
    index: indexContent(curriculum),
    sessionId: '2026-12-21#1',
    date: '2026-12-21',
    now: () => Date.now(),
    setMood: vi.fn(),
    nextPraise: () => null,
    replay: 0,
    paused: false,
    priorAttempts: [],
    priorHint: false,
    saveAttempt: (a) => attempts.push(a),
    saveHint,
    saveAnswer: (r) => answers.push(r),
    rest,
    ...change,
  };
  const view = () => (
    <SessionUiContext.Provider value={ui}>
      <Exercise task={task} onDone={onDone} />
    </SessionUiContext.Provider>
  );
  const { rerender } = render(view());
  return {
    ...timed,
    answers,
    attempts,
    onDone,
    saveHint,
    rest,
    provide(change: Partial<SessionUi>) {
      ui = { ...ui, ...change };
      act(() => rerender(view()));
    },
  };
}

/** Lets promises and (fake) timers run. */
export async function run(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** What every task has in common; tests add the exercise's own fields. */
export const TASK_BASE = {
  id: '2026-12-21#1#4',
  index: 4,
  graded: true,
  isNew: false,
  introduces: null,
  step: null,
  scheduled: true,
  source: 'review',
  requiredAudio: [],
  display: [],
} as const;
