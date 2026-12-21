import { expect, type Page } from '@playwright/test';
import { recordingList } from '../src/audio/recordingList';
import { curriculum } from '../src/content/curriculum';
import { indexContent, itemKindOf } from '../src/content/index';
import { sessionRecordOf, startSession } from '../src/engine/session';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/params';
import { planningView } from '../src/engine/planner';
import { createRng } from '../src/engine/rng';
import { buildTask } from '../src/engine/taskBuilder';
import type { Box, EngineContext, ExerciseId, ItemId, Task } from '../src/engine/types';
import { addDays } from '../src/engine/dates';
import { newProgress } from '../src/engine/leitner';
import { localToday } from '../src/platform/clock';

/** Every key of the parent's recording list (phonemes, syllables, the name). */
const RECORDED = recordingList(curriculum).allKeys;

const ctx: EngineContext = {
  index: indexContent(curriculum),
  params: DEFAULT_ENGINE_PARAMS,
  audio: { has: () => true, isRecorded: () => true },
};

export interface SeededTask {
  exercise: ExerciseId;
  target: ItemId;
  /** Box of every item: decides the number of options and the extra E6 tile. */
  box?: Box;
  /** Replaces the options (E2, E3, E5, the E4 question) with exactly these items. */
  options?: readonly ItemId[];
}

/** Records for IndexedDB: everything introduced yesterday, today's session waiting in one task. */
function recordsFor({ exercise, target, box = 3, options }: SeededTask) {
  const today = localToday();
  const yesterday = addDays(today, -1);
  const items: ItemId[] = [
    ...curriculum.letters.map((l) => l.id),
    ...curriculum.syllables.map((s) => s.id),
    ...curriculum.words.filter((w) => w.role === 'reading').map((w) => w.id),
  ];
  const progress = items.map((id) => ({
    ...newProgress(id, itemKindOf(id), yesterday, 'engine', ctx.params),
    box,
    dueDate: today,
  }));
  const now = Date.now();
  const state = startSession(ctx, {
    id: `${today}#1`,
    kind: 'regular',
    today,
    now,
    seed: 5,
    length: 'normal',
    progress: Object.fromEntries(progress.map((p) => [p.id, p])),
    attempts: [],
    sessions: [],
  });
  const built = buildTask(
    {
      item: target,
      exercise,
      source: 'review',
      sessionId: state.id,
      index: 0,
      isNew: false,
      introduces: null,
      step: null,
      scheduled: true,
      optionCount: null,
      blockedCorrectIndex: null,
      exclude: new Set(),
    },
    planningView(ctx, state),
    createRng(3),
  );
  if (built === null) throw new Error(`cannot build ${exercise} for ${target}`);
  const task = options === undefined ? built : withOptions(built, options);
  const withTask = { ...state, tasks: [{ task, result: null }] };
  return { task, progress, sessionState: withTask, session: sessionRecordOf(withTask, null) };
}

function withOptions(task: Task, ids: readonly ItemId[]): Task {
  const text = (id: ItemId) => id.slice(id.indexOf(':') + 1).toUpperCase();
  const list = ids.map((item) => ({ item, text: text(item), image: null, audio: null }));
  const fields = { options: list, correctIndex: ids.indexOf(task.target) };
  if (task.exercise === 'E4_BLEND' && task.question !== null) {
    return { ...task, question: { ...task.question, ...fields } };
  }
  return { ...task, ...fields };
}

/**
 * Opens the app once (it creates the database), stores a short tone as the parent's recording of
 * every key and, when given, a session that waits in `seeded`; then reloads so the app reads it.
 */
export async function seedApp(page: Page, seeded?: SeededTask): Promise<Task | null> {
  await page.goto('./');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.waitForFunction(async () => {
    const dbs = await indexedDB.databases();
    return dbs.some((db) => db.name === 'czytam-z-sowka');
  });
  const records = seeded === undefined ? null : recordsFor(seeded);
  await page.evaluate(
    async ({ keys, records }) => {
      // 150 ms of a 440 Hz tone, mono 16-bit WAV at 24 kHz
      const rate = 24000;
      const samples = Math.round(rate * 0.15);
      const buffer = new ArrayBuffer(44 + samples * 2);
      const view = new DataView(buffer);
      const text = (offset: number, value: string) => {
        for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
      };
      text(0, 'RIFF');
      view.setUint32(4, 36 + samples * 2, true);
      text(8, 'WAVEfmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, rate, true);
      view.setUint32(28, rate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      text(36, 'data');
      view.setUint32(40, samples * 2, true);
      for (let i = 0; i < samples; i++) {
        view.setInt16(
          44 + i * 2,
          Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8000),
          true,
        );
      }
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('czytam-z-sowka');
        open.onerror = () => reject(open.error ?? new Error('open'));
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            ['recordings', 'progress', 'sessions', 'sessionState'],
            'readwrite',
          );
          for (const key of keys) {
            tx.objectStore('recordings').put({
              key,
              bytes: buffer.slice(0),
              mimeType: 'audio/wav',
              durationMs: 150,
              recordedAt: Date.now(),
            });
          }
          if (records !== null) {
            for (const item of records.progress) tx.objectStore('progress').put(item);
            tx.objectStore('sessions').put(records.session);
            tx.objectStore('sessionState').put(records.sessionState, 'current');
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error ?? new Error('tx'));
        };
      });
    },
    { keys: RECORDED, records },
  );
  await page.reload();
  return records?.task ?? null;
}

/** Seeds one task and starts the session: the app shows exactly this task. */
export async function openTask(page: Page, seeded: SeededTask): Promise<Task> {
  const task = await seedApp(page, seeded);
  if (task === null) throw new Error('no task');
  // force: ▶ and other hints pulse without end, so Playwright never sees them as stable
  await expect(page.getByTestId('play-button')).toBeEnabled();
  await page.getByTestId('play-button').click({ force: true });
  const exercise = page.getByTestId('exercise');
  await expect(exercise).toHaveAttribute('data-exercise', seeded.exercise, { timeout: 20_000 });
  await expect(exercise).toHaveAttribute('data-target', seeded.target);
  return task;
}
