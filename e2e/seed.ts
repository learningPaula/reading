import { expect, type Page } from '@playwright/test';
import { recordingList } from '../src/audio/recordingList';
import { curriculum } from '../src/content/curriculum';
import { indexContent, itemKindOf } from '../src/content/index';
import { withPersonalWords, type PersonalWord } from '../src/content/personalWords';
import { sessionRecordOf, startSession } from '../src/engine/session';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/params';
import { planningView } from '../src/engine/planner';
import { createRng } from '../src/engine/rng';
import { buildTask } from '../src/engine/taskBuilder';
import type {
  AttemptLog,
  Box,
  EngineContext,
  ExerciseId,
  ItemId,
  Task,
  WordId,
} from '../src/engine/types';
import { addDays } from '../src/engine/dates';
import { newProgress } from '../src/engine/leitner';
import { localToday } from '../src/platform/clock';
import type { Settings } from '../src/storage/types';

/** Every key of the parent's recording list (phonemes, syllables, the name). */
const RECORDED = recordingList(curriculum).allKeys;

const program: EngineContext = {
  index: indexContent(curriculum),
  params: DEFAULT_ENGINE_PARAMS,
  audio: { has: () => true, isRecorded: () => true },
  letterCase: 'lower',
  tracing: true,
};

export interface SeededTask {
  exercise: ExerciseId;
  target: ItemId;
  /** Box of every item: decides the number of options and the extra E6 tile. */
  box?: Box;
  /** Replaces the options (E2, E3, E5, the E4 question) with exactly these items. */
  options?: readonly ItemId[];
  /** The child knows the small letters too: syllables and words are written with them (Z5). */
  small?: boolean;
  /** Words of the parent, recorded; the page paints a photo for each that has one. */
  own?: readonly PersonalWord[];
  /** The word that E3 says. */
  cue?: WordId;
}

/** Records for IndexedDB: everything introduced yesterday, today's session waiting in one task. */
function recordsFor(seeded: SeededTask) {
  const { exercise, target, box = 3, options, small = false, own = [], cue } = seeded;
  const content = withPersonalWords(curriculum, own);
  const ctx = { ...program, index: indexContent(content) };
  const today = localToday();
  const yesterday = addDays(today, -1);
  const items: ItemId[] = [
    ...curriculum.letters.map((l) => l.id),
    ...curriculum.syllables.map((s) => s.id),
    ...content.words.filter((w) => w.role === 'reading').map((w) => w.id),
    ...(small ? curriculum.smallLetters.map((s) => s.id) : []),
    // no beginner: three pictures to choose from (sentences.easyStart)
    ...(exercise === 'E8_READ_SENTENCE' ? curriculum.sentences.map((s) => s.id) : []),
  ];
  const progress = items.map((id) => ({
    ...newProgress(id, itemKindOf(id), yesterday, 'engine', ctx.params),
    // a word of the parent waits until its letters are mastered
    masteredAt: own.length > 0 ? yesterday : null,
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
  const build = (seed: number) =>
    buildTask(
      {
        item: target,
        exercise,
        source: exercise === 'E9_TRACE_LETTER' ? 'trace' : 'review',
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
      createRng(seed),
    );
  let built = build(3);
  const says = (task: Task | null) => task?.exercise === 'E3_FIRST_LETTER' && task.cueWord === cue;
  for (let i = 4; cue !== undefined && !says(built) && i < 300; i++) built = build(i);
  if (built === null || (cue !== undefined && !says(built)))
    throw new Error(`cannot build ${exercise} for ${target}`);
  const task = options === undefined ? built : withOptions(built, options, small);
  const withTask = { ...state, tasks: [{ task, result: null }] };
  return {
    task,
    progress,
    sessionState: withTask,
    sessions: [sessionRecordOf(withTask, null)],
    attempts: [],
    own: withoutPhotos(own),
    settings: null,
  };
}

/** The page paints the photos: bytes do not travel into it. */
const withoutPhotos = (own: readonly PersonalWord[]) =>
  own.map(({ picture, ...word }) => ({
    ...word,
    picture: picture.kind === 'photo' ? null : picture,
  }));

export interface SeededHistory {
  /** Finished sessions, one a day, the last one yesterday (or today). */
  sessions: number;
  /** The program's first steps, introduced whole. */
  steps: number;
  /** How many of their letters, small ones too, have a sticker. */
  won: number;
  doneToday?: boolean;
  /** Tries stored for each session, every fifth one wrong; without them no try is stored. */
  tries?: number;
  /** Words of the parent, recorded. */
  own?: readonly PersonalWord[];
  /** Nothing waits for a review today, so a session begins with what is new. */
  reviewed?: boolean;
  /** What the parent has changed. */
  settings?: Partial<Settings>;
}

/** Records of a child who has been playing for a while. */
function historyFor(history: SeededHistory) {
  const { sessions, steps, won, doneToday = false, tries = 0, own = [], reviewed } = history;
  const today = localToday();
  const last = doneToday ? today : addDays(today, -1);
  const known = curriculum.steps.slice(0, steps);
  const letters = known.flatMap((s): ItemId[] => (s.letter === null ? [...s.small] : [s.letter]));
  const day = addDays(today, -10);
  const progress = [...letters, ...known.flatMap((s) => s.syllables)].map((id) => ({
    ...newProgress(id, itemKindOf(id), day, 'engine', program.params),
    masteredAt: letters.slice(0, won).includes(id) ? day : null,
    ...(reviewed === true && { box: 4, dueDate: addDays(today, 3) }),
  }));
  const records = Array.from({ length: sessions }, (_, i) => {
    const date = addDays(last, i + 1 - sessions);
    const state = startSession(program, {
      id: `${date}#1`,
      kind: 'regular',
      today: date,
      now: i + 1,
      seed: 1,
      length: 'normal',
      progress: {},
      attempts: [],
      sessions: [],
    });
    return { ...sessionRecordOf(state, i + 2), endReason: 'complete' as const };
  });
  const syllables = known.flatMap((s) => s.syllables);
  const attempts = records.flatMap(({ id, date }, session) =>
    Array.from({ length: tries }, (_, taskIndex): AttemptLog => {
      const target = syllables[(session + taskIndex) % 7] ?? letters[0] ?? 'letter:a';
      const correct = (session + taskIndex) % 5 !== 0;
      return {
        at: session * 100 + taskIndex,
        date,
        sessionId: id,
        taskIndex,
        exercise: 'E5_FIND_SYLLABLE',
        target,
        expected: null,
        chosen: correct ? target : (syllables[(session + taskIndex + 1) % 7] ?? target),
        options: [],
        correct,
        attemptNo: 1,
        hintUsed: false,
        responseMs: 900,
        scheduled: true,
      };
    }),
  );
  return {
    task: null,
    progress,
    sessionState: null,
    sessions: records,
    attempts,
    own: withoutPhotos(own),
    settings: history.settings ?? null,
  };
}

function withOptions(task: Task, ids: readonly ItemId[], small: boolean): Task {
  const text = (id: ItemId) => {
    const glyphs = id.slice(id.indexOf(':') + 1);
    return small ? glyphs : glyphs.toUpperCase();
  };
  const list = ids.map((item) => ({ item, text: text(item), image: null, audio: null }));
  const fields = { options: list, correctIndex: ids.indexOf(task.target) };
  if (task.exercise === 'E4_BLEND' && task.question !== null) {
    return { ...task, question: { ...task.question, ...fields } };
  }
  return { ...task, ...fields };
}

/** Like seedApp, with finished sessions and learned letters (map, album). */
export async function seedHistory(page: Page, history: SeededHistory): Promise<void> {
  await store(page, historyFor(history));
}

/**
 * Opens the app once (it creates the database), stores a short tone as the parent's recording of
 * every key and, when given, a session that waits in `seeded`; then reloads so the app reads it.
 */
export async function seedApp(page: Page, seeded?: SeededTask): Promise<Task | null> {
  return store(page, seeded === undefined ? null : recordsFor(seeded));
}

async function store(
  page: Page,
  records: ReturnType<typeof recordsFor> | ReturnType<typeof historyFor> | null,
): Promise<Task | null> {
  await page.goto('./');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await page.waitForFunction(async () => {
    const dbs = await indexedDB.databases();
    return dbs.some((db) => db.name === 'czytam-z-sowka');
  });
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
      // a face on a ground of another colour for each word, upright and lying by turns
      const paint = async (i: number): Promise<ArrayBuffer> => {
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = i % 2 === 0 ? [384, 512] : [512, 384];
        const c = canvas.getContext('2d');
        if (c === null) throw new Error('no canvas');
        c.fillStyle = `hsl(${String(i * 77)} 60% 75%)`;
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.fillStyle = '#7a4a2b';
        c.arc(canvas.width / 2, canvas.height / 2, 120, 0, 7);
        c.fill();
        const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg'));
        return (jpeg ?? new Blob()).arrayBuffer();
      };
      const words = await Promise.all(
        (records?.own ?? []).map(async (word, i) => ({
          ...word,
          picture: word.picture ?? { kind: 'photo', bytes: await paint(i), mimeType: 'image/jpeg' },
        })),
      );
      const spoken = words.flatMap(({ id, parts }) => [
        id,
        ...parts.map((part) => `syl:${part.toLowerCase()}`),
      ]);
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('czytam-z-sowka');
        open.onerror = () => reject(open.error ?? new Error('open'));
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            [
              'recordings',
              'progress',
              'sessions',
              'sessionState',
              'attempts',
              'personalWords',
              'settings',
            ],
            'readwrite',
          );
          for (const word of words) tx.objectStore('personalWords').put(word);
          for (const key of [...keys, ...spoken]) {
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
            for (const s of records.sessions) tx.objectStore('sessions').put(s);
            for (const a of records.attempts) tx.objectStore('attempts').put(a);
            if (records.sessionState !== null) {
              tx.objectStore('sessionState').put(records.sessionState, 'current');
            }
            if (records.settings !== null) {
              tx.objectStore('settings').put(records.settings, 'settings');
            }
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

/** The attempts stored so far: every wrong tap at once, the right one with the answer. */
export async function storedAttempts(page: Page): Promise<unknown[]> {
  return page.evaluate(
    () =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open('czytam-z-sowka');
        open.onerror = () => reject(open.error ?? new Error('open'));
        open.onsuccess = () => {
          const db = open.result;
          const all = db.transaction('attempts').objectStore('attempts').getAll();
          all.onerror = () => reject(all.error ?? new Error('read'));
          all.onsuccess = () => {
            db.close();
            resolve(all.result);
          };
        };
      }),
  );
}
