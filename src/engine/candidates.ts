import { isPersonalWord } from '../content/personalWords';
import { addDays } from './dates';
import { canBeWritten } from './eligibility';
import { isPhonemeId } from './ids';
import { itemState, progressRecords } from './leitner';
import { wordsToHear } from './ownWords';
import {
  appearances,
  askedBefore,
  canAppear,
  isReviewed,
  sessionTasks,
  settledItems,
  tryCandidates,
} from './planner';
import type { Candidate, Planner } from './planner';
import {
  availableSentences,
  availableWords,
  evaluateGate,
  programStatus,
  stepOfWord,
  wordsToMeet,
} from './program';
import { shuffle } from './rng';
import type {
  ItemProgress,
  LocalDate,
  PhonemeDef,
  SentenceId,
  SessionState,
  SessionTaskEntry,
  Task,
  WordId,
} from './types';

/** Box-0 items answered non-correct earlier in this session ("box 0 = same session"). */
export function requeueCandidates(pl: Planner): Candidate[] {
  return pl.state.requeue
    .filter((id) => canAppear(pl, id))
    .map((id) => ({ item: id, source: 'requeue' }));
}

/**
 * Items still to review today: scheduled at the start, not new, without a graded answer today.
 * `learning`: box below mastery.minBox, those just missed (box 0) first, then the most overdue.
 * `high`: the other boxes, the most overdue first.
 */
function dueItems(pl: Planner): { learning: ItemProgress[]; high: ItemProgress[] } {
  const { minBox } = pl.ctx.params.mastery;
  const due = progressRecords(pl.state.progress).filter(
    (p) =>
      isReviewed(p) &&
      pl.scheduled.has(p.id) &&
      !pl.view.newInSession.has(p.id) &&
      p.day?.date !== pl.state.date &&
      canAppear(pl, p.id),
  );
  const missed = (p: ItemProgress): number => (p.box === 0 ? 0 : 1);
  return {
    learning: due
      .filter((p) => p.box < minBox)
      .sort((a, b) => missed(a) - missed(b) || a.dueDate.localeCompare(b.dueDate) || a.box - b.box),
    high: due
      .filter((p) => p.box >= minBox)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.box - a.box),
  };
}

/**
 * Reviews, in turns (session.reviewMix): due items in learning, gate items (consolidateCandidates),
 * due items with a high box. So no kind waits for the others to run out: late in the program more
 * items are due every day than a session can hold, and the next step waits for the gate items. An
 * empty turn goes to the others.
 */
export function reviewCandidates(pl: Planner): Candidate[] {
  const due = dueItems(pl);
  const review = (p: ItemProgress): Candidate => ({ item: p.id, source: 'review' });
  const learning = due.learning.map(review);
  const high = due.high.map(review);
  const gate = consolidateCandidates(pl);
  const mix = pl.ctx.params.session.reviewMix;
  const reviews = pl.state.tasks.filter(
    ({ task }) => task.source === 'review' || task.source === 'consolidate',
  ).length;
  const turn = reviews % (mix.learning + mix.gate + mix.high);
  if (turn < mix.learning) return [...learning, ...gate, ...high];
  if (turn < mix.learning + mix.gate) return [...gate, ...learning, ...high];
  return [...high, ...learning, ...gate];
}

/** Gate items of the current level that do not pass yet, the fewest first attempts first. */
export function consolidateCandidates(pl: Planner): Candidate[] {
  const { index, params } = pl.ctx;
  const status = programStatus(index, pl.state.progress);
  return evaluateGate(index, pl.state.progress, status.currentLevel, params)
    .items.filter((g) => !g.pass && !pl.view.newInSession.has(g.id) && canAppear(pl, g.id))
    .sort((a, b) => a.firstAttempts - b.firstAttempts || a.accuracy - b.accuracy)
    .map((g) => ({ item: g.id, source: 'consolidate' }));
}

/**
 * E0 side path (G8) until it is done: e0.tasksPerSession per session; due phonemes first, then
 * unseen ones (regular sessions only: an extra session introduces nothing), then the rest.
 */
export function e0Candidates(pl: Planner): Candidate[] {
  const { params, index } = pl.ctx;
  const state = pl.state;
  if (pl.view.e0Done) return [];
  const done = state.tasks.filter(({ task }) => task.exercise === 'E0_FIRST_SOUND_PIC').length;
  if (done >= params.e0.tasksPerSession[state.length]) return [];
  const phonemes = index.content.phonemes.filter(
    (p) => canAppear(pl, p.id) && (state.kind === 'regular' || state.progress[p.id] !== undefined),
  );
  const isPending = (p: PhonemeDef): boolean => {
    const record = state.progress[p.id];
    return record !== undefined && record.dueDate <= state.date && record.day?.date !== state.date;
  };
  const due = phonemes.filter(isPending);
  const unseen = phonemes.filter((p) => state.progress[p.id] === undefined);
  const rest = phonemes.filter((p) => !due.includes(p) && !unseen.includes(p));
  return [...shuffle(due, pl.rng), ...unseen, ...shuffle(rest, pl.rng)].map((p) => ({
    item: p.id,
    source: 'e0',
  }));
}

/**
 * New words and sentences: none in extra sessions, and none after a checkpoint that found a weak day
 * or the brake (G6: no new material in that session, decision 27).
 */
function mayReadNew({ ctx, state }: Planner): boolean {
  const { checkpoint } = state;
  const braked = (checkpoint?.box0Items ?? 0) > ctx.params.brake.maxBox0Items;
  return state.kind === 'regular' && checkpoint?.weakDay !== true && !braked;
}

/**
 * First words (G7): available words never seen, `limit` in a session. A word of the parent comes before
 * all others, once a session and on top of the words of the program: ten names must not hold it up. A
 * second one needs a place, and none of the program that could come. While the next step waits for words
 * of the last one, those come next: the child reads the new letter in words right away. Then the words
 * that have waited the longest have their turn.
 */
function newWords(pl: Planner, limit: number): Candidate[] {
  const { index, params } = pl.ctx;
  const state = pl.state;
  const met = state.tasks.filter(({ task }) => task.source === 'firstWord');
  const own = index.content.words.filter((w) => w.own !== undefined).map((w) => w.id);
  const hadOwn = own.some((w) => met.some(({ task }) => task.target === w));
  const places = limit - met.length;
  if (!mayReadNew(pl) || places + Number(hadOwn) <= 0) return [];
  const words = availableWords(index, state.progress, state.date, params).filter(
    (w) => state.progress[w] === undefined && canAppear(pl, w),
  );
  const { progress, date } = state;
  if (wordsToMeet({ index, progress, audio: pl.ctx.audio, params }, date) === 0) {
    words.sort((a, b) => stepOfWord(index, a) - stepOfWord(index, b));
  }
  const ofProgram = words.filter((w) => !own.includes(w));
  const ofParent = places > 0 ? own.filter((w) => words.includes(w)) : [];
  const order = hadOwn ? [...ofProgram, ...ofParent] : [...ofParent, ...ofProgram];
  return order.map((w) => ({ item: w, source: 'firstWord' }));
}

/** New words that wait for a place after the reviews: up to session.maxFirstWords. */
export function firstWordCandidates(pl: Planner): Candidate[] {
  return newWords(pl, pl.ctx.params.session.maxFirstWords[pl.state.length]);
}

/**
 * Whether something to read may come before the reviews. Not when more items in learning are due than
 * the session has tasks left: they would wait longer still, in short sessions for weeks.
 */
export function readingBeforeReviews(pl: Planner): boolean {
  return dueItems(pl).learning.length <= sessionTasks(pl.ctx.params, pl.state) - pl.i;
}

/** New words that come before the reviews: up to session.firstWordsBeforeReviews. */
export function wordsBeforeReviews(pl: Planner): Candidate[] {
  const limit = pl.ctx.params.session.firstWordsBeforeReviews[pl.state.length];
  return readingBeforeReviews(pl) ? newWords(pl, limit) : [];
}

/**
 * The sentence of the session (level 8), up to sentences.perSession: one that went wrong the last time,
 * then a new one, the easiest first, then the most overdue. Reading something new is worth more than
 * reading the same again, and no step of the program waits for sentences. A sentence that needed help
 * the first time comes once more, then new ones do: with the light bulb it would stay in box 0, and a
 * child who always takes the hint would never read another.
 */
export function sentenceCandidates(pl: Planner): Candidate[] {
  const { index, params } = pl.ctx;
  const { state } = pl;
  const read = state.tasks.filter(({ task }) => task.source === 'sentence').length;
  if (read >= params.sentences.perSession[state.length]) return [];
  const recordOf = (id: SentenceId) => state.progress[id];
  const readable = availableSentences(index, state.progress, state.date, params).filter((id) =>
    canAppear(pl, id),
  );
  const unseen = mayReadNew(pl) ? readable.filter((id) => recordOf(id) === undefined) : [];
  const due = readable
    .filter((id) => pl.scheduled.has(id) && recordOf(id)?.day?.date !== state.date)
    .sort((a, b) => (recordOf(a)?.dueDate ?? '').localeCompare(recordOf(b)?.dueDate ?? ''));
  const wentWrong = (id: SentenceId): boolean => {
    const last = recordOf(id)?.day?.date;
    return state.attempts.some((a) => a.target === id && a.date === last && !a.correct);
  };
  const missed = due.filter((id) => {
    const record = recordOf(id);
    return wentWrong(id) || (record?.box === 0 && record.gradedCount === 1);
  });
  return [...new Set([...missed, ...unseen, ...due])].map((item) => ({ item, source: 'sentence' }));
}

/** The words of the parent that these tasks said (E3). */
export function heardWords(tasks: readonly SessionTaskEntry[]): WordId[] {
  return tasks.flatMap(({ task }) =>
    task.exercise === 'E3_FIRST_LETTER' && isPersonalWord(task.cueWord) ? [task.cueWord] : [],
  );
}

/**
 * A word of the parent that the child cannot read yet, to hear in the task about its first letter: one a
 * session, first those never heard, then the one heard the longest ago, but not before
 * own.hearAgainDays. Left to chance a name would hardly ever come: K has thirty words, and a letter the
 * child knows comes back mostly in the warm-up, which has no words.
 */
export function wordToHearCandidates(pl: Planner): Candidate[] {
  const { state, ctx, view } = pl;
  if (heardWords(state.tasks).length > 0) return [];
  const last = new Map<WordId, LocalDate>();
  for (const { date, heard = [] } of state.sessions) {
    for (const word of heard) if (date > (last.get(word) ?? '')) last.set(word, date);
  }
  const lastOf = (word: WordId): LocalDate => last.get(word) ?? '';
  const again = addDays(state.date, -ctx.params.own.hearAgainDays);
  return wordsToHear(view)
    .filter(({ word, letter }) => lastOf(word) <= again && canAppear(pl, letter))
    .sort((a, b) => lastOf(a.word).localeCompare(lastOf(b.word)))
    .map(({ word, letter }) => ({ item: letter, source: 'ownWord', cue: word }));
}

/**
 * A known letter to write (E9), from task tracing.reviewFromTask on, when the session has no new one to
 * write: first those confused lately (the hand feels what tells b from d), then those in learning.
 */
export function traceCandidates(pl: Planner): Candidate[] {
  const { ctx, state } = pl;
  const { index, params, tracing } = ctx;
  if (!tracing || pl.i < params.tracing.reviewFromTask[state.length]) return [];
  const written = state.tasks.some(({ task }) => task.source === 'trace');
  if (written || state.block?.queue.some(({ trace }) => trace)) return [];
  const confused = new Set(
    [...pl.view.confusions].flatMap(([id, partners]) => [id, ...partners.keys()]),
  );
  const rank = (p: ItemProgress): number => {
    if (confused.has(p.id)) return 0;
    return itemState(p, params) === 'mastered' ? 2 : 1;
  };
  const letters = progressRecords(state.progress).filter(
    ({ id }) => canBeWritten(index, id) && canAppear(pl, id, Infinity),
  );
  return shuffle(letters, pl.rng)
    .sort((a, b) => rank(a) - rank(b))
    .map(({ id }) => ({ item: id, source: 'trace' }));
}

/** Confusion pairs of the last confusionWindowDays days, the most confused item first (§5.3). */
export function confusedCandidates(pl: Planner): Candidate[] {
  return [...pl.view.confusions.entries()]
    .map(([id, partners]) => ({ id, count: [...partners.values()].reduce((a, b) => a + b, 0) }))
    .filter(
      ({ id }) =>
        pl.state.progress[id] !== undefined &&
        !pl.view.newInSession.has(id) &&
        !isPhonemeId(id) &&
        canAppear(pl, id),
    )
    .sort((a, b) => b.count - a.count)
    .map(({ id }) => ({ item: id, source: 'confused' }));
}

/**
 * Fill: mastered items in random order, then the least practised in this session; in both those that
 * earlier sessions of the day asked least go ahead.
 */
export function fillCandidates(pl: Planner): Candidate[] {
  const { params } = pl.ctx;
  const items = settledItems(pl).filter((p) => canAppear(pl, p.id));
  const asked = (a: ItemProgress, b: ItemProgress) =>
    askedBefore(pl.state, a) - askedBefore(pl.state, b);
  const mastered = items.filter((p) => itemState(p, params) === 'mastered');
  const others = items
    .filter((p) => itemState(p, params) !== 'mastered')
    .sort(
      (a, b) =>
        appearances(pl.state, a.id) - appearances(pl.state, b.id) || asked(a, b) || a.box - b.box,
    );
  return [...shuffle(mastered, pl.rng).sort(asked), ...others].map((p) => ({
    item: p.id,
    source: 'fill',
  }));
}

/** New-material tasks at the end of the session so far; writing one of them is no task to read. */
function blockRun(state: SessionState): number {
  const read = state.tasks.filter(({ task }) => task.source !== 'trace');
  const before = read.findLastIndex(({ task }) => task.source !== 'new');
  return read.length - 1 - before;
}

/**
 * The next task of the new-material block (§6.6), consuming its queue: intros in order (an intro
 * that cannot be built is dropped, and with it the writing of its letter), practice entries once their
 * item is introduced and may appear (dropped when no task can be built). At most session.maxNewInRow
 * block tasks in a row, unless `ignoreRun` (nothing else can be planned); but the child always writes a
 * letter right after its intro.
 */
export function blockTask(pl: Planner, ignoreRun: boolean): Task | null {
  const block = pl.state.block;
  if (block === null) return null;
  // the parent may switch writing off during the session
  const queue = block.queue.filter(({ trace }) => !trace || pl.ctx.tracing);
  const enough = !ignoreRun && blockRun(pl.state) >= pl.ctx.params.session.maxNewInRow;
  if (enough && !queue[0]?.trace) return null;
  const step = block.decision.step;
  let task: Task | null = null;
  for (let q = 0; q < queue.length && task === null; q++) {
    const entry = queue[q];
    if (entry === undefined) continue;
    const { item, intro, trace } = entry;
    const met = pl.state.progress[item] !== undefined;
    if (trace) {
      if (met) task = tryCandidates(pl, [{ item, source: 'trace', step }]);
    } else {
      if (!intro && (!met || !canAppear(pl, item))) continue;
      task = tryCandidates(pl, [{ item, source: 'new', introduces: intro, step }]);
    }
    queue.splice(q, 1);
    q -= 1;
  }
  pl.state = { ...pl.state, block: { ...block, queue } };
  return task;
}
