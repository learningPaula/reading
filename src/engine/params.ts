import type { EngineParams } from './types';

/**
 * Every tunable number of the engine (D5: one object, checked by the 30-day simulation).
 * Owner defaults (easy to change): D5 one new step per day, unlock at >= 80% of the last 5 first
 * attempts with correct answers on >= 2 days, brake at > 2 items in box 0, extra session = reviews
 * only; G5 Leitner day ledger. R3 additions are marked.
 */
export const DEFAULT_ENGINE_PARAMS: EngineParams = {
  leitner: {
    intervalDays: [0, 1, 2, 4, 7, 14],
    settled: { factor: 2, maxDays: 60 }, // 470 items by level 7: every 14 days would be 33 a day
    up: 1,
    down: 2,
    afterWrongDueDays: 1,
    retryDueDays: 1,
  },
  mastery: { minBox: 3, minCorrectDays: 2 },
  unlock: {
    window: 5, // D5 "last (at least 5)" first attempts; SPEC §5.2 said 10
    minFirstAttempts: 5,
    minAccuracy: 0.8,
    minCorrectDays: 2,
    wordsOfLastStep: 4,
    bootstrapLetters: 3, // R3: no gate before the 3rd letter, so A, U, I start freely (decision 34)
    lateStart: true, // R3: re-check a gate-only refusal later in the same session
    lateStartMinSlots: { short: 5, normal: 7 },
  },
  brake: { maxBox0Items: 2, kinds: ['letter', 'small', 'syllable'] }, // R3: words not counted (decision 35)
  weakDay: { reviewsBeforeCheckpoint: 2, minAnswers: 5, minAccuracy: 0.6 },
  pacing: {
    maxNewStepsPerDay: 1, // a day that went on with a step brings no new one
    familyFirstSession: { short: 2, normal: 3 },
    familyLaterSession: { short: 2, normal: 3 },
    letterlessPerSession: { short: 2, normal: 2 },
    smallPerSession: { short: 2, normal: 3 },
    practice: { vowel: 3, consonant: 2, small: 2, syllable: 2 },
    blockMaxTasks: { short: 6, normal: 10 },
    minSlotsForNewStep: 3,
  },
  session: {
    length: { short: 12, normal: 20 },
    timeLimitMs: { short: 6 * 60_000, normal: 10 * 60_000 },
    endingLeadMs: 45_000,
    warmupTasks: 3,
    maxAppearances: 3,
    maxAppearancesNew: 5,
    minGap: 2,
    maxErrorsPerItem: 2,
    maxSameExerciseInRow: 3,
    maxSamePositionInRow: 2, // decision 33: G13 literally (1) makes 2-option tasks alternate
    maxNewInRow: 2,
    maxExerciseTypes: 4,
    reviewMix: { learning: 1, gate: 1, high: 1 },
    confusionWindowDays: 14,
    maxFirstWords: { short: 1, normal: 2 },
    firstWordsBeforeReviews: { short: 1, normal: 1 },
  },
  options: { newItem: 2, learning: 3, high: 4, easy: 2, e7: 3 },
  e0: {
    tasksPerSession: { short: 1, normal: 2 },
    doneSessions: 3,
    doneAccuracy: 0.8,
    doneMinAnswers: 3,
    options: { few: 2, many: 3 },
    moreOptionsFromBox: 2,
  },
  words: {
    delayDays: 1, // R3: words come the day after their last part (G7 literally: 0; decision 36)
    e6ExtraTileFromBox: 2,
    e6MaxTiles: 4,
    e7PreferredFromBox: 2,
    e7MinMatchingDistractors: 1,
    e7MinWords: 3,
  },
  both: { capitals: 0.5 },
  own: { hearAgainDays: 14 }, // measured: every 7 days ten names slow short sessions down twice as much
  sentences: { perSession: { short: 1, normal: 1 }, options: 3, easyStart: 3 },
  exercises: { e1Touches: 3 },
  // every new letter: b, d and p come last among the small ones of a day
  tracing: { newLetters: { short: 2, normal: 3 }, reviewFromTask: { short: 5, normal: 8 } },
  known: { initialBox: 3 },
  audio: { e4NeedsRecordedSyllable: true },
};

/**
 * Consistency rules between parameters. Each returned message names a combination under which
 * a rule of the engine could never fire (or would deadlock). Empty = consistent.
 */
export function paramsProblems(p: EngineParams): string[] {
  const problems: string[] = [];
  const days = p.leitner.intervalDays;
  if (days[0] !== 0 || days.some((d, i) => i > 0 && d < (days[i - 1] ?? 0))) {
    problems.push('leitner.intervalDays must start at 0 and never decrease');
  }
  if (p.leitner.settled.factor < 1 || p.leitner.settled.maxDays < days[5]) {
    problems.push('leitner.settled must not bring an item of the last box back sooner');
  }
  const o = p.options;
  if (!(2 <= o.newItem && o.newItem <= o.learning && o.learning <= o.high && o.high <= 4)) {
    problems.push('options must satisfy 2 <= newItem <= learning <= high <= 4');
  }
  if (o.easy < 2) problems.push('options.easy must be at least 2');
  if (o.e7 < 2 || o.e7 > 4) problems.push('options.e7 must lie between 2 and 4');
  if (p.words.e7MinMatchingDistractors > o.e7 - 1) {
    problems.push('words.e7MinMatchingDistractors above the E7 distractors (options.e7 - 1)');
  }
  if (p.words.e6MaxTiles < 2) {
    problems.push('words.e6MaxTiles below 2: no word could be built (E6)');
  }
  if (p.session.maxSamePositionInRow < 1) {
    problems.push('session.maxSamePositionInRow must be at least 1');
  }
  const practice = p.pacing.practice;
  if (p.session.maxAppearancesNew < 1 + Math.max(...Object.values(practice))) {
    problems.push('session.maxAppearancesNew must leave room for the intro and every practice');
  }
  const e0 = p.e0.options;
  if (!(2 <= e0.few && e0.few <= e0.many && e0.many <= 4)) {
    problems.push('e0.options must satisfy 2 <= few <= many <= 4');
  }
  if (p.e0.doneMinAnswers > p.e0.doneSessions * p.e0.tasksPerSession.short) {
    problems.push('e0.doneMinAnswers is unreachable in short sessions');
  }
  for (const length of ['short', 'normal'] as const) {
    const slots = p.unlock.lateStartMinSlots[length];
    if (slots < p.pacing.minSlotsForNewStep || slots > p.session.length[length]) {
      problems.push(
        `unlock.lateStartMinSlots.${length} must lie between minSlotsForNewStep and the session length`,
      );
    }
  }
  if (p.session.warmupTasks + p.weakDay.reviewsBeforeCheckpoint < p.weakDay.minAnswers) {
    problems.push('the weak-day rule can never apply: too few answers before the checkpoint');
  }
  for (const length of ['short', 'normal'] as const) {
    const ahead = p.session.firstWordsBeforeReviews[length];
    if (ahead < 1 || ahead > p.session.maxFirstWords[length]) {
      problems.push(
        `session.firstWordsBeforeReviews.${length} must lie between 1 and maxFirstWords: a new step waits for words`,
      );
    }
  }
  for (const length of ['short', 'normal'] as const) {
    if (p.tracing.reviewFromTask[length] >= p.session.length[length] - 1) {
      problems.push(`tracing.reviewFromTask.${length} leaves no place before the ending task`);
    }
  }
  if (p.unlock.bootstrapLetters < 2) {
    problems.push('unlock.bootstrapLetters below 2 deadlocks the program after the first letter');
  }
  if (p.unlock.minFirstAttempts > p.unlock.window) {
    problems.push('unlock.minFirstAttempts above unlock.window: the gate can never pass');
  }
  return problems;
}
