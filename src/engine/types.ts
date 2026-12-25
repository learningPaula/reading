/**
 * Engine data model and module interfaces (Etap 2, research R3 contracts §3–7).
 * Type-only: no runtime code. Content types come from src/content/types.ts and are re-exported
 * so engine modules import everything from './types'.
 *
 * Conventions: displayed text is Polish in Unicode NFC, in one task all in capitals or all in small
 * letters; dates are local calendar days "YYYY-MM-DD" injected by the caller ("today"); time is
 * injected epoch ms; randomness only through an injected seeded Rng. Engine functions never read Date.now(), Math.random(), IndexedDB or the
 * audio module, and never mutate their arguments.
 */
import type {
  AudioKey,
  Box,
  ContentIndex,
  EpochMs,
  ImageId,
  ItemId,
  ItemKind,
  LetterCase,
  LetterId,
  LevelId,
  LocalDate,
  SessionId,
  SmallId,
  StepDef,
  StepId,
  SyllableId,
  WordId,
} from '../content/types';

export type {
  AudioKey,
  Box,
  Content,
  ContentIndex,
  EpochMs,
  ImageId,
  ItemId,
  ItemKind,
  LetterCase,
  LetterDef,
  LetterId,
  LevelId,
  LocalDate,
  PhonemeAudioKey,
  PhonemeDef,
  PhonemeId,
  PhraseKey,
  SentenceDef,
  SentenceId,
  SessionId,
  SfxKey,
  SmallId,
  SmallLetterDef,
  StepDef,
  StepId,
  SyllableAudioKey,
  SyllableDef,
  SyllableId,
  WordAudioKey,
  WordDef,
  WordId,
  WordPart,
} from '../content/types';

/* ---------------------------------------------------------------- 3. Parameters (D5: one object) */

export type SessionLength = 'short' | 'normal';
export type SessionKind = 'regular' | 'extra';
export type PerLength<T> = Readonly<Record<SessionLength, T>>;

export interface EngineParams {
  leitner: {
    /** Days until due per box; index = box. Box 0 = "same session" (stored due = tomorrow). */
    intervalDays: readonly [number, number, number, number, number, number];
    /**
     * An item right again in the last box waits `factor` times as long as since its last correct
     * day, at least the box's interval and at most `maxDays`. Missed since that day, or later on it
     * in another session: the interval.
     */
    settled: { factor: number; maxDays: number };
    /** Box change of the decisive answer: +up when correct. */
    up: number;
    /** A wrong answer sets box = max(0, dayStartBox - down) (at most one drop per day). */
    down: number;
    /** dueDate after a day with a wrong answer: today + this. */
    afterWrongDueDays: number;
    /** dueDate when a due item gets a hinted / second-try answer: today + this. */
    retryDueDays: number;
  };
  mastery: { minBox: Box; minCorrectDays: number };
  unlock: {
    /** First attempts considered: the last `window` ones. */
    window: number;
    /** ...of which at least this many must exist. */
    minFirstAttempts: number;
    minAccuracy: number;
    minCorrectDays: number;
    /**
     * A new step also waits until the child has met this many words of the step before it (all of
     * them when it has fewer): a letter is learned by reading it in words.
     */
    wordsOfLastStep: number;
    /** Gate passes while fewer letters than this are introduced (nothing is gradable yet). */
    bootstrapLetters: number;
    /** Re-check a gate-only refusal before later tasks of the same session (late start). */
    lateStart: boolean;
    /** Late start only while at least this many task slots remain (incl. the ending task). */
    lateStartMinSlots: PerLength<number>;
  };
  brake: { maxBox0Items: number; kinds: readonly ItemKind[] };
  weakDay: { reviewsBeforeCheckpoint: number; minAnswers: number; minAccuracy: number };
  pacing: {
    /**
     * New steps in the sessions of one day; one that only went on with a started step counts too. The
     * step itself may go on in every session, and before unlock.bootstrapLetters nothing is counted.
     */
    maxNewStepsPerDay: number;
    /** Family syllables introduced in the session that starts a consonant step. */
    familyFirstSession: PerLength<number>;
    /** Family syllables introduced per later session (continuation, not a new step). */
    familyLaterSession: PerLength<number>;
    /** Syllables per session in a step without a letter: closed, with a cluster, or soft. */
    letterlessPerSession: PerLength<number>;
    /** Small letters per session: the child already knows their sounds. */
    smallPerSession: PerLength<number>;
    /** Practice tasks per new item after its intro, by item kind (cap: session.maxAppearancesNew - 1). */
    practice: { vowel: number; consonant: number; small: number; syllable: number };
    /** Cap on intro + practice tasks of new items in one session. */
    blockMaxTasks: PerLength<number>;
    /** No new step / continuation when fewer task slots than this remain (incl. the ending task). */
    minSlotsForNewStep: number;
  };
  session: {
    length: PerLength<number>;
    /** G25 active (visible) time limit. */
    timeLimitMs: PerLength<number>;
    /** From limit - endingLeadMs on, the next task is the easy ending task. */
    endingLeadMs: number;
    warmupTasks: number;
    maxAppearances: number;
    maxAppearancesNew: number;
    /** Minimum number of other tasks between two appearances of one item. */
    minGap: number;
    /** Errors (wrong taps) on one item after which it leaves the session. */
    maxErrorsPerItem: number;
    /** Soft: avoid a 4th task of one exercise type in a row. */
    maxSameExerciseInRow: number;
    /** G13 (decision 33): the correct answer at one position in at most this many tasks in a row. */
    maxSamePositionInRow: number;
    /** New-block tasks in a row before a review is inserted (when one is available). */
    maxNewInRow: number;
    /**
     * G27 (soft): once this many practice types (E2-E6) are used in the session, an item's
     * exercise is chosen among the used types when it has one. E1, E0 and E7 are not counted
     * and never deferred.
     */
    maxExerciseTypes: number;
    /**
     * Turns of the reviews: due items in learning (box <= 2), items the gate still waits for, due
     * items with a high box (>= 3). An empty turn goes to the others.
     */
    reviewMix: { learning: number; gate: number; high: number };
    confusionWindowDays: number;
    /** First appearances of words per session. */
    maxFirstWords: PerLength<number>;
    /** ...of which this many go before the reviews: late in the program they fill the session. */
    firstWordsBeforeReviews: PerLength<number>;
  };
  options: { newItem: number; learning: number; high: number; easy: number; e7: number };
  e0: {
    tasksPerSession: PerLength<number>;
    /** Side path done when the last `doneSessions` sessions with E0 reach `doneAccuracy` together. */
    doneSessions: number;
    doneAccuracy: number;
    /** ...over at least this many E0 answers (must be <= doneSessions * tasksPerSession.short). */
    doneMinAnswers: number;
    /** E0 sound buttons, the target's included: `few` below moreOptionsFromBox, `many` from it. */
    options: { few: number; many: number };
    moreOptionsFromBox: Box;
  };
  words: {
    /** A word becomes available this many days after its last part was introduced. */
    delayDays: number;
    /** E6 gets one extra (wrong) syllable tile from this word box on (G29). */
    e6ExtraTileFromBox: Box;
    /**
     * E6 shows at most this many tiles (SPEC §4: 2-4 options): a word with as many parts gets no
     * extra tile, a longer one is never built and starts with E7.
     */
    e6MaxTiles: number;
    /** E7 comes before E6 from this word box on; below it E7 is the second choice. */
    e7PreferredFromBox: Box;
    /**
     * E7: at least this many of the options.e7 - 1 distractors share the target's first grapheme
     * or syllable (G13), when some other e7Eligible word of the curriculum does.
     */
    e7MinMatchingDistractors: number;
    /** E7 needs at least this many available e7Eligible words with distinct pictures. */
    e7MinWords: number;
  };
  /** With „na zmianę” (Z5) this share of the tasks that could be in small letters is in capitals. */
  both: { capitals: number };
  /** A word of the parent that the child cannot read yet is heard again (E3) after so many days (G30). */
  own: { hearAgainDays: number };
  /** E8 (SPEC §6, level 8): sentences of words the child has mastered. */
  sentences: {
    /** So many tasks per session: no step waits for sentences, they only take the place of a task. */
    perSession: PerLength<number>;
    /** Pictures to choose from, the right one included; the first `easyStart` sentences have 2. */
    options: 2 | 3;
    easyStart: number;
  };
  /** E1: the child touches the letter this many times (SPEC §4). */
  exercises: { e1Touches: number };
  /** E9: writing a letter with a finger. */
  tracing: {
    /** New letters of a session that the child writes right after their intro. */
    newLetters: PerLength<number>;
    /** A session without one has a known letter to write, from this task on. */
    reviewFromTask: PerLength<number>;
  };
  known: { initialBox: Box };
  audio: { e4NeedsRecordedSyllable: boolean };
}

/* ---------------------------------------------------------------- 4. Persisted data model */

/** "Correct" here = first attempt right without a hint (grade "correct"). */
export interface FirstAttempt {
  date: LocalDate;
  correct: boolean;
}

/** Leitner bookkeeping for the latest day with a graded answer (G5). */
export interface DayLedger {
  date: LocalDate;
  /** Box before that day's first graded answer. */
  startBox: Box;
  /** Graded answers that day. */
  graded: number;
  rose: boolean;
  dropped: boolean;
}

/** One record per introduced item. `state` is NOT stored: itemState() derives it (G5). */
export interface ItemProgress {
  id: ItemId;
  kind: ItemKind;
  box: Box;
  dueDate: LocalDate;
  introducedAt: LocalDate;
  /** "parent" = knownLetters (Z4) applied by the parent. */
  introducedBy: 'engine' | 'parent';
  /** Unique days with a "correct" graded answer, ascending. */
  correctDays: readonly LocalDate[];
  /** Last unlock.window first attempts, oldest first. */
  recent: readonly FirstAttempt[];
  gradedCount: number;
  day: DayLedger | null;
  /** First day the derived state became "mastered"; never cleared (G16 sticker). */
  masteredAt: LocalDate | null;
}

export type ProgressMap = Readonly<Partial<Record<ItemId, ItemProgress>>>;
export type ItemState = 'new' | 'learning' | 'mastered';

export type ExerciseId =
  | 'E0_FIRST_SOUND_PIC'
  | 'E1_INTRO_LETTER'
  | 'E2_FIND_LETTER'
  | 'E3_FIRST_LETTER'
  | 'E4_BLEND'
  | 'E5_FIND_SYLLABLE'
  | 'E6_BUILD_WORD'
  | 'E7_READ_MATCH'
  | 'E8_READ_SENTENCE'
  | 'E9_TRACE_LETTER';

/**
 * One attempt of the child (SPEC §8 AttemptLog, amended): at most one entry per task and
 * attemptNo, the key of the attempts store. A choice task logs the tap; E6 logs the slot that
 * decided the attempt: the first slot holding a wrong tile, or the first slot when all are right.
 */
export interface AttemptLog {
  at: EpochMs;
  date: LocalDate;
  sessionId: SessionId;
  taskIndex: number;
  exercise: ExerciseId;
  target: ItemId;
  /** E6: the syllable expected in the slot; confusion pairs use (expected ?? target, chosen). */
  expected: ItemId | null;
  chosen: ItemId;
  options: readonly ItemId[];
  correct: boolean;
  attemptNo: 1 | 2;
  hintUsed: boolean;
  responseMs: number;
  /** Copied from the task: due today (or new) when planned (Leitner rule G5). */
  scheduled: boolean;
}

export type NewMaterialRefusal =
  | 'extraSession'
  | 'alreadyToday'
  | 'adventureComplete'
  | 'brake'
  | 'weakDay'
  | 'gate'
  | 'words'
  | 'missingAudio'
  | 'noRoom';

export type NewMaterialDecision =
  | { kind: 'newStep'; step: StepId; items: readonly ItemId[] }
  | { kind: 'continueStep'; step: StepId; items: readonly ItemId[] }
  | { kind: 'none'; reason: NewMaterialRefusal };

export type StartDecision = Extract<NewMaterialDecision, { kind: 'newStep' | 'continueStep' }>;

export interface GateItemReport {
  id: ItemId;
  firstAttempts: number;
  accuracy: number;
  correctDays: number;
  pass: boolean;
}

export interface GateReport {
  /** null before the first step (bootstrap). */
  level: LevelId | null;
  passed: boolean;
  bootstrap: boolean;
  items: readonly GateItemReport[];
}

export interface CheckpointResult {
  /** Index of the first task planned after the checkpoint. */
  atTaskIndex: number;
  answers: number;
  correct: number;
  weakDay: boolean;
  box0Items: number;
  gate: GateReport;
  decision: NewMaterialDecision;
}

export type SessionEndReason = 'complete' | 'timeLimit' | 'noMaterial' | 'needsParent';

export interface SessionRecord {
  id: SessionId;
  date: LocalDate;
  kind: SessionKind;
  length: SessionLength;
  startedAt: EpochMs;
  /** null while unfinished; a session counts as done only with endedAt (G25). */
  endedAt: EpochMs | null;
  /**
   * `replaced`: it could not go on (changed content or letter case), so a new session took its place.
   * It gives no sticker and is not counted.
   */
  endReason: SessionEndReason | 'replaced' | null;
  tasks: number;
  graded: number;
  correct: number;
  /** Step started in this session (counts against maxNewStepsPerDay). */
  newStep: StepId | null;
  /** Step whose family continued in this session (not a new step). */
  continuedStep: StepId | null;
  /** Items introduced in this session (letters, syllables, first words, phonemes). */
  introduced: readonly ItemId[];
  /** Words of the parent (G30) heard in E3; sessions from before there were any do not have it. */
  heard?: readonly WordId[];
  e0: { total: number; correct: number };
  checkpoint: CheckpointResult | null;
  /**
   * Items whose masteredAt was set in this session. Once it is finished, also the letters of
   * earlier sessions that its reward named; empty when it was replaced and had no reward.
   */
  mastered: readonly ItemId[];
}

/** Engine-relevant subset of Settings (SPEC §8 + G16). */
export interface EngineSettings {
  sessionLength: SessionLength;
  /** Letters and small letters the child knew before the program came to them (Z4). */
  knownLetters: readonly (LetterId | SmallId)[];
  letterCase: LetterCase;
  /** The child writes letters with a finger (E9). */
  tracing: boolean;
  /** SPEC §3.1: one session a day, and an extra one only when the parent allows it; else no limit. */
  oneSessionADay: boolean;
  /**
   * G16: replaces extraSessionToday; with one session a day an extra one is allowed only when this
   * equals today.
   */
  extraSessionDate: LocalDate | null;
}

/* ---------------------------------------------------------------- 5. Tasks */

export interface AudioNeed {
  key: AudioKey;
  /** Only a parent recording will do (every ph:*, and E4 demo syllables under M4). */
  recordedOnly: boolean;
}

/** Injected: what can be played right now (Etap 3 implements it over recordings + bundled files). */
export interface AudioAvailability {
  has(key: AudioKey): boolean;
  isRecorded(key: AudioKey): boolean;
}

export interface TaskOption {
  item: ItemId;
  /** Text on the tile (null for E0 sound buttons and E7 pictures). */
  text: string | null;
  image: ImageId | null;
  /** Sound of the option when it must be playable (E0 buttons, E6 tiles); otherwise null. */
  audio: AudioKey | null;
  /** E8: the words whose pictures stand on the tile, side by side. */
  scene?: readonly WordId[];
}

/** Why the task is in the session (also drives Leitner "scheduled" and tests). */
export type TaskSource =
  | 'warmup'
  | 'review'
  | 'requeue'
  | 'new'
  | 'e0'
  | 'consolidate'
  | 'firstWord'
  | 'sentence'
  | 'ownWord'
  | 'trace'
  | 'confused'
  | 'fill'
  | 'easy'
  | 'ending';

export interface TaskBase {
  /** `${sessionId}#${index}`. */
  id: string;
  index: number;
  exercise: ExerciseId;
  /** Item whose progress the answer updates (G16 table); E1: the letter being introduced. */
  target: ItemId;
  /** false for E1, E9 and for an E4 without a question; such tasks never change a box. */
  graded: boolean;
  /** Target introduced in this session (by this task or an earlier one). */
  isNew: boolean;
  /** The item this task introduces (E1, first E4 of a syllable, first word / phoneme task), else null. */
  introduces: ItemId | null;
  /** Step whose new material this task belongs to (new-step block), else null. */
  step: StepId | null;
  /** Leitner: target due when the session started (dueDate <= today), or new in it. */
  scheduled: boolean;
  source: TaskSource;
  /** Spoken automatically when the task appears. */
  prompt: readonly AudioKey[];
  /** Every key the task needs (prompt, target, options that sound, demo, hint, reward). */
  requiredAudio: readonly AudioNeed[];
  /** Every string shown to the child (13.4 invariant). */
  display: readonly string[];
}

export interface ChoiceFields {
  options: readonly TaskOption[];
  correctIndex: number;
}

export interface E0Task extends TaskBase, ChoiceFields {
  exercise: 'E0_FIRST_SOUND_PIC';
  cueWord: WordId;
  image: ImageId;
}

export interface E1Task extends TaskBase {
  exercise: 'E1_INTRO_LETTER';
  /** Whose sound it is; the target may be its small shape. */
  letter: LetterId;
  /** The capital, e.g. "A". */
  glyph: string;
  /**
   * The small shape next to it: what a small letter's intro is about, and the second half of „Ł ł”.
   * Missing (null, or no field in a session stored by an older version): the child knows only capitals.
   */
  small?: string | null;
  cueWord: WordId | null;
  image: ImageId | null;
  /** The child touches the letter this many times (each plays the phoneme). */
  touches: number;
}

export interface E2Task extends TaskBase, ChoiceFields {
  exercise: 'E2_FIND_LETTER';
}

export interface E3Task extends TaskBase, ChoiceFields {
  exercise: 'E3_FIRST_LETTER';
  cueWord: WordId;
  image: ImageId;
}

export interface E4Question extends ChoiceFields {
  prompt: readonly AudioKey[];
}

export interface E4Task extends TaskBase {
  exercise: 'E4_BLEND';
  parts: readonly [TaskOption, TaskOption];
  /** What the two parts become; missing in a session stored by an older version (then capitals). */
  text?: string;
  /** Played on the arrow tap: e.g. [ph:m, ph:a, syl:ma]; stops (G10): [syl:ta]. */
  demo: readonly AudioKey[];
  /** "Gdzie jest MA?"; null when no valid distractor exists (then graded = false). */
  question: E4Question | null;
}

export interface E5Task extends TaskBase, ChoiceFields {
  exercise: 'E5_FIND_SYLLABLE';
}

export interface E6Task extends TaskBase {
  exercise: 'E6_BUILD_WORD';
  image: ImageId;
  /** Shuffled tiles: the word's parts (repeats as separate tiles) + optional extra tile. */
  tiles: readonly TaskOption[];
  /** Tile index for each slot, left to right. */
  solution: readonly number[];
}

export interface E7Task extends TaskBase, ChoiceFields {
  exercise: 'E7_READ_MATCH';
  /** The word shown (no word audio before the answer). */
  text: string;
  /** Hint button: the word's parts read one by one. Using it grades the task "hinted". */
  hint: readonly AudioKey[];
  /** Played after the correct picture is chosen. */
  reward: readonly AudioKey[];
}

/**
 * A wrong option's `item` is the word on its picture that is not in the sentence, so the log tells
 * which word was misread. The right one is the sentence itself.
 */
export interface E8Task extends TaskBase, ChoiceFields {
  exercise: 'E8_READ_SENTENCE';
  /** The words as they stand on the card, the last one with the full stop. */
  words: readonly string[];
  /** Hint button: the sentence word by word, one key for each of `words`. */
  hint: readonly AudioKey[];
  /** Played after the correct picture is chosen. */
  reward: readonly AudioKey[];
}

export interface E9Task extends TaskBase {
  exercise: 'E9_TRACE_LETTER';
  /** The letter as the child reads it, "A" or "a"; its strokes are in src/content/strokes.ts. */
  glyph: string;
}

export type Task =
  (E0Task | E1Task | E2Task | E3Task | E4Task) | (E5Task | E6Task | E7Task | E8Task | E9Task);

/* ---------------------------------------------------------------- 6. Answers, session state, I/O */

/**
 * Task-level outcome the UI reports (one per task):
 * correct = first attempt right, no hint; hinted = right after a hint (E7 button or idle highlight);
 * secondTry = first attempt wrong, second right; wrong = both attempts wrong; ungraded = E1 / E9 /
 * demo-only E4.
 */
export type TaskGrade = 'correct' | 'hinted' | 'secondTry' | 'wrong';
export type TaskAnswer = TaskGrade | 'ungraded';

export interface TaskResult {
  taskId: string;
  answer: TaskAnswer;
  /** 0 entries for ungraded tasks, 1-2 otherwise. */
  attempts: readonly AttemptLog[];
  at: EpochMs;
}

export interface Rng {
  /** Uniform float in [0, 1); advances the state. */
  next(): number;
  /** Uniform integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
  /** Serializable state; createRng(rng.state()) continues the same sequence. */
  state(): number;
}

/** Static inputs of every engine call (not stored in SessionState). */
export interface EngineContext {
  index: ContentIndex;
  params: EngineParams;
  audio: AudioAvailability;
  /** Z5; with 'upper' the index has no small letters (capitalsOnly). */
  letterCase: LetterCase;
  tracing: boolean;
}

export interface SessionStartInput {
  id: SessionId;
  kind: SessionKind;
  today: LocalDate;
  now: EpochMs;
  seed: number;
  length: SessionLength;
  progress: ProgressMap;
  /** At least the wrong ones of the last session.confusionWindowDays days; right ones are not read. */
  attempts: readonly AttemptLog[];
  /**
   * At least today's sessions, the last e0.doneSessions sessions that had E0 tasks, and those that said
   * a word of the parent (`heard`) or mastered something (`unannounced`).
   */
  sessions: readonly SessionRecord[];
}

export interface SessionTaskEntry {
  task: Task;
  result: TaskResult | null;
  /** A hint was given while the task was pending: an interruption must not erase it. */
  hinted?: true;
}

export interface BlockEntry {
  item: ItemId;
  intro: boolean;
  /** The child writes the letter it has just met (E9). */
  trace?: true;
}

/** New-step block planned at the checkpoint. */
export interface NewBlock {
  decision: StartDecision;
  /** Planned appearances in preference order; consumed as they are scheduled. */
  queue: readonly BlockEntry[];
}

/** Serializable (JSON) - persisted after every answer so an interrupted session resumes the same day. */
export interface SessionState {
  version: 1;
  id: SessionId;
  kind: SessionKind;
  date: LocalDate;
  length: SessionLength;
  startedAt: EpochMs;
  /**
   * Active (visible) time of the session so far (G25): the largest SessionClock.activeMs nextTask
   * was given. After a reload the UI counts on from it; nextTask never counts less.
   */
  activeMs: number;
  rngState: number;
  /** Working copy, updated by answerTask. */
  progress: ProgressMap;
  /** Input history + this session's attempts. */
  attempts: readonly AttemptLog[];
  /** Sessions before this one (input). */
  sessions: readonly SessionRecord[];
  /** Items due at session start: their answers may raise the box. */
  scheduledAtStart: readonly ItemId[];
  tasks: readonly SessionTaskEntry[];
  /** Wrong taps per item in this session. */
  errors: Readonly<Partial<Record<ItemId, number>>>;
  /** Left the session after maxErrorsPerItem errors (back in the next one at the earliest). */
  removed: readonly ItemId[];
  /** Box-0 items to ask again later in this session ("box 0 = same session"). */
  requeue: readonly ItemId[];
  /** Items whose masteredAt was set by an answer in this session (SessionRecord.mastered). */
  masteredInSession: readonly ItemId[];
  forceEasy: boolean;
  warmupTarget: number;
  checkpoint: CheckpointResult | null;
  block: NewBlock | null;
  /** Set when a gate-only refusal may still turn into a late start. */
  lateStartPending: boolean;
  end: { reason: SessionEndReason } | null;
}

export interface SessionClock {
  /**
   * Active (visible) session time so far (G25), measured by the UI. A resumed session counts on
   * from SessionState.activeMs: the engine does not see the time between the reload and its call.
   */
  activeMs: number;
}

export type NextTaskResult =
  | { state: SessionState; kind: 'task'; task: Task }
  | { state: SessionState; kind: 'end'; reason: SessionEndReason };

export type EngineEvent =
  | { type: 'introduced'; item: ItemId; step: StepId | null }
  | { type: 'mastered'; item: ItemId }
  | { type: 'leftSession'; item: ItemId }
  | { type: 'boxChanged'; item: ItemId; from: Box; to: Box };

export interface AnswerResult {
  state: SessionState;
  /** Progress records to persist now (introduced or changed by this answer). */
  changed: readonly ItemProgress[];
  /** Attempts to append to the log. */
  logged: readonly AttemptLog[];
  events: readonly EngineEvent[];
}

/* ---------------------------------------------------------------- 7. Module interfaces */

export interface StepStatus {
  step: StepDef;
  /** Letter (if any) and every syllable or small letter introduced. */
  complete: boolean;
  /** Vowel: letter introduced; any other step: the program introduced a syllable or small letter. */
  started: boolean;
  /** Introduced syllables or small letters of the step, in its order. */
  introduced: readonly (SyllableId | SmallId)[];
}

export interface ProgramStatus {
  steps: readonly StepStatus[];
  /** First incomplete step, null at the end of the adventure (M6). */
  nextStep: StepStatus | null;
  /** nextStep is started: its remaining family continues (no gate, not a new step). */
  continuation: boolean;
  /**
   * Level of the last started step, not looking past nextStep; null before the first step. Later
   * steps can be started only when an update of the app put new steps before them.
   */
  currentLevel: LevelId | null;
  adventureComplete: boolean;
}

export interface CheckpointInput {
  index: ContentIndex;
  params: EngineParams;
  audio: AudioAvailability;
  kind: SessionKind;
  length: SessionLength;
  today: LocalDate;
  progress: ProgressMap;
  /** Sessions earlier today. */
  todaySessions: readonly SessionRecord[];
  answers: number;
  correct: number;
  /** Task slots left in this session, including the ending task. */
  slotsLeft: number;
  atTaskIndex: number;
}

export interface PlanningView {
  index: ContentIndex;
  params: EngineParams;
  audio: AudioAvailability;
  letterCase: LetterCase;
  today: LocalDate;
  progress: ProgressMap;
  /** Items this session has introduced (never two of them among one task's options). */
  newInSession: ReadonlySet<ItemId>;
  confusions: ReadonlyMap<ItemId, ReadonlyMap<ItemId, number>>;
  e0Done: boolean;
}

/** How the texts of one task are written: all in capitals or all in small letters. */
export type TextCase = 'upper' | 'lower';

export interface OptionRequest {
  target: ItemId;
  /** 'lower': only items whose small shapes the child knows, and b and d look alike. */
  textCase: TextCase;
  /**
   * No option may be new in this session: true when the target is new or introduced by this very
   * task, and for warm-up / easy / ending tasks (SPEC §5.1: success at the start, easy end).
   */
  noNewOptions: boolean;
  /** Total options wanted including the target (2-4); fewer when not enough valid candidates. */
  count: number;
  /** Prefer confused partners (reviews only: never for a new target, warm-up, easy or ending task). */
  preferConfused: boolean;
  /** Items that must not appear (e.g. removed from the session). */
  exclude: ReadonlySet<ItemId>;
}

export interface BuildRequest {
  item: ItemId;
  exercise: ExerciseId;
  source: TaskSource;
  index: number;
  sessionId: SessionId;
  scheduled: boolean;
  isNew: boolean;
  introduces: ItemId | null;
  step: StepId | null;
  /** Override of the option count (easy / ending tasks use options.easy). */
  optionCount: number | null;
  /** G13: the position the correct answer must not take (see blockedCorrectIndex), or null. */
  blockedCorrectIndex: number | null;
  exclude: ReadonlySet<ItemId>;
  /** E3 with this word; without it one of all words that begin with the letter. */
  cue?: WordId;
}
