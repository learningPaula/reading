import type { Task, TaskResult } from '../../src/engine/types';
import {
  buildTap,
  choiceTap,
  createBuild,
  createChoice,
  taskResult,
  ungradedResult,
  type AttemptMeta,
} from '../../src/session/taskMachine';

/** Answers a task the way the screens do, all right on the first try (or `wrongFirst`). */
export function answerLikeScreen(
  task: Task,
  sessionId: string,
  date: string,
  at: number,
  wrongFirst = false,
): TaskResult {
  const meta: AttemptMeta = {
    sessionId,
    date,
    taskIndex: task.index,
    exercise: task.exercise,
    target: task.target,
    scheduled: task.scheduled,
  };
  if (task.exercise === 'E1_INTRO_LETTER' || task.exercise === 'E9_TRACE_LETTER') {
    return ungradedResult(task.id, at);
  }
  if (task.exercise === 'E6_BUILD_WORD') {
    let s = createBuild(
      meta,
      task.tiles.map((t) => t.item),
      task.solution,
      at - 1000,
    );
    if (wrongFirst) {
      const wrong = task.tiles.findIndex(
        (t, i) => t.item !== s.slots[0] && !task.solution.includes(i),
      );
      if (wrong !== -1) s = buildTap(s, wrong, at).state;
    }
    for (const tile of task.solution) s = buildTap(s, tile, at).state;
    return taskResult(task.id, s, at);
  }
  const fields = task.exercise === 'E4_BLEND' ? task.question : task;
  if (fields === null) return ungradedResult(task.id, at);
  let s = createChoice(
    meta,
    fields.options.map((o) => o.item),
    fields.correctIndex,
    at - 1000,
  );
  if (wrongFirst) {
    const wrong = fields.options.findIndex((_, i) => i !== fields.correctIndex);
    if (wrong !== -1) s = choiceTap(s, wrong, at).state;
  }
  s = choiceTap(s, fields.correctIndex, at).state;
  return taskResult(task.id, s, at);
}
