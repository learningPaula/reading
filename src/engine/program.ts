import { SOFT_I, softens } from '../content/graphemes';
import type { StepDef } from '../content/types';
import { addDays } from './dates';
import { isLetterId, itemLevel } from './ids';
import { progressRecords } from './leitner';
import {
  canPlay,
  dedupeNeeds,
  itemAudioKey,
  letterIntroNeeds,
  syllableIntroNeeds,
  wordIntroNeeds,
} from './prompts';
import { firstAttemptStats } from './stats';
import type {
  AudioAvailability,
  AudioNeed,
  CheckpointInput,
  CheckpointResult,
  ContentIndex,
  EngineParams,
  GateItemReport,
  GateReport,
  ItemId,
  LevelId,
  LocalDate,
  NewMaterialRefusal,
  ProgramStatus,
  ProgressMap,
  StepStatus,
  WordId,
} from './types';

const introduced = (progress: ProgressMap, id: ItemId): boolean => progress[id] !== undefined;

/**
 * Step status (§6.1). A letter alone (the first vowels): started = complete = letter introduced. A
 * step with syllables: started once one of them is introduced (a parent-known letter alone does not
 * start it), complete with the letter, if it has one, and every syllable.
 */
export function programStatus(index: ContentIndex, progress: ProgressMap): ProgramStatus {
  const steps: StepStatus[] = index.content.steps.map((step) => {
    const introducedSyllables = step.syllables.filter((s) => introduced(progress, s));
    const letterIn = step.letter === null || introduced(progress, step.letter);
    return {
      step,
      complete: letterIn && introducedSyllables.length === step.syllables.length,
      started: step.syllables.length === 0 ? letterIn : introducedSyllables.length > 0,
      introducedSyllables,
    };
  });
  const nextStep = steps.find((s) => !s.complete) ?? null;
  let currentLevel: LevelId | null = null;
  for (const s of steps) if (s.started) currentLevel = s.step.level;
  return {
    steps,
    nextStep,
    continuation: nextStep?.started ?? false,
    currentLevel,
    adventureComplete: nextStep === null,
  };
}

/**
 * D5 unlock gate. Gate items: introduced letters and syllables of `level`. An item passes with
 * >= minFirstAttempts first attempts in the window, >= minAccuracy of them correct and >=
 * minCorrectDays correct days; a parent-known item passes until it has minFirstAttempts graded
 * answers. Bootstrap: passes while fewer than bootstrapLetters letters are introduced.
 */
export function evaluateGate(
  index: ContentIndex,
  progress: ProgressMap,
  level: LevelId | null,
  params: EngineParams,
): GateReport {
  const records = progressRecords(progress);
  const letters = records.filter((p) => p.kind === 'letter').length;
  if (level === null || letters < params.unlock.bootstrapLetters) {
    return { level, passed: true, bootstrap: true, items: [] };
  }
  const u = params.unlock;
  const items: GateItemReport[] = records
    .filter(
      (p) => (p.kind === 'letter' || p.kind === 'syllable') && itemLevel(index, p.id) === level,
    )
    .map((p) => {
      const stats = firstAttemptStats(p, params);
      const exempt = p.introducedBy === 'parent' && p.gradedCount < u.minFirstAttempts;
      const pass =
        exempt ||
        (stats.count >= u.minFirstAttempts &&
          stats.accuracy >= u.minAccuracy &&
          p.correctDays.length >= u.minCorrectDays);
      return {
        id: p.id,
        firstAttempts: stats.count,
        accuracy: stats.accuracy,
        correctDays: p.correctDays.length,
        pass,
      };
    });
  return { level, passed: items.every((i) => i.pass), bootstrap: false, items };
}

/** D5 brake: introduced items of brake.kinds in box 0 that have at least one graded answer. */
export function countBrakeItems(progress: ProgressMap, params: EngineParams): number {
  return progressRecords(progress).filter(
    (p) => params.brake.kinds.includes(p.kind) && p.box === 0 && p.gradedCount > 0,
  ).length;
}

/**
 * What the child may see (13.4): the graphemes of introduced letters, and each spelling that a step
 * teaches with its syllables (NI, SOFT_I) once the first syllable written with it is introduced.
 */
export function introducedGlyphs(index: ContentIndex, progress: ProgressMap): ReadonlySet<string> {
  const glyphs = new Set<string>();
  for (const letter of index.content.letters) {
    if (introduced(progress, letter.id)) glyphs.add(letter.glyph);
  }
  for (const { teaches, syllables } of index.content.steps) {
    for (const spelling of teaches) {
      const known = syllables.some((id) => {
        const syllable = introduced(progress, id) ? index.syllables.get(id) : undefined;
        if (syllable === undefined) return false;
        return spelling === SOFT_I ? softens(syllable.text) : syllable.graphemes.includes(spelling);
      });
      if (known) glyphs.add(spelling);
    }
  }
  return glyphs;
}

/**
 * G7: reading words with everything they need introduced (index.wordNeeds: letters, parts, the step
 * of a loose part), the latest of it at least words.delayDays days before today.
 */
export function availableWords(
  index: ContentIndex,
  progress: ProgressMap,
  today: LocalDate,
  params: EngineParams,
): WordId[] {
  const out: WordId[] = [];
  const lastDay = addDays(today, -params.words.delayDays);
  for (const [word, needs] of index.wordNeeds) {
    let latest: LocalDate | null = null;
    for (const id of needs) {
      const day = progress[id]?.introducedAt;
      if (day === undefined) {
        latest = null;
        break;
      }
      if (latest === null || day > latest) latest = day;
    }
    if (latest !== null && latest <= lastDay) out.push(word);
  }
  return out;
}

/** Position of the step after which a word can be read (the last of index.wordNeeds). */
export function stepOfWord(index: ContentIndex, word: WordId): number {
  const [last] = index.wordNeeds.get(word) ?? [];
  if (last === undefined) return -1;
  const def = isLetterId(last) ? index.letters.get(last) : index.syllables.get(last);
  return def === undefined ? -1 : (index.stepOrder.get(def.step) ?? -1);
}

type SoundCheck = Pick<CheckpointInput, 'index' | 'progress' | 'audio' | 'params'>;

/**
 * How many words of the step before the next one (after the last step: of that one) the child has
 * yet to meet (unlock.wordsOfLastStep). Only words that a session can bring today count (E6 with
 * every sound): the program never waits for a word that cannot come.
 */
export function wordsToMeet(
  { index, progress, audio, params }: SoundCheck,
  today: LocalDate,
): number {
  const { nextStep, steps } = programStatus(index, progress);
  const next = nextStep === null ? steps.length : steps.indexOf(nextStep);
  const words = availableWords(index, progress, today, params).filter((id) => {
    const word = index.words.get(id);
    return (
      word !== undefined &&
      stepOfWord(index, id) === next - 1 &&
      word.parts.length >= 2 &&
      word.parts.length <= params.words.e6MaxTiles &&
      canPlay(wordIntroNeeds(word, index), audio)
    );
  });
  const met = words.filter((id) => introduced(progress, id)).length;
  return Math.max(0, Math.min(params.unlock.wordsOfLastStep, words.length) - met);
}

/**
 * What a step can introduce now: its letter, unless known, and its next syllables (at most
 * `maxSyllables`). Null when a sound is missing for that: a step with syllables never starts or
 * continues on its letter alone.
 */
function playableItems(
  { index, progress, audio, params }: SoundCheck,
  step: StepDef,
  maxSyllables: number,
): ItemId[] | null {
  const items: ItemId[] = [];
  if (step.letter !== null && !introduced(progress, step.letter)) {
    const letter = index.letters.get(step.letter);
    if (letter === undefined || !canPlay(letterIntroNeeds(letter, index), audio)) return null;
    items.push(step.letter);
  }
  let syllables = 0;
  for (const id of step.syllables) {
    if (syllables >= maxSyllables) break;
    if (introduced(progress, id)) continue;
    const syllable = index.syllables.get(id);
    // keep the family order: stop at the first syllable whose E4 cannot be played
    if (syllable === undefined || !canPlay(syllableIntroNeeds(syllable, index, params), audio)) {
      break;
    }
    items.push(id);
    syllables += 1;
  }
  return items.length === 0 || (step.syllables.length > 0 && syllables === 0) ? null : items;
}

/**
 * G9: the next step of the program waits for the parent's recordings, so sessions bring only
 * reviews. Start tells the parent before the checkpoint has to refuse. The step waits also when the
 * gate needs a letter whose recording was deleted: it is not practised, so it never passes.
 */
export function waitsForRecordings(
  index: ContentIndex,
  progress: ProgressMap,
  audio: AudioAvailability,
  params: EngineParams,
): boolean {
  const { nextStep, continuation, currentLevel } = programStatus(index, progress);
  if (nextStep === null) return false;
  if (playableItems({ index, progress, audio, params }, nextStep.step, 1) === null) return true;
  if (continuation) return false; // the gate holds only new steps
  return evaluateGate(index, progress, currentLevel, params).items.some(
    ({ id, pass }) => !pass && isLetterId(id) && !audio.isRecorded(itemAudioKey(id, index)),
  );
}

/**
 * G6 / D5 checkpoint decision (§6.5). The first refusal wins: extra session, new material already
 * today, end of the adventure, brake, weak day, gate and words (new steps only), missing audio, no
 * room.
 */
export function decideNewMaterial(input: CheckpointInput): CheckpointResult {
  const { index, params, progress } = input;
  const status = programStatus(index, progress);
  const gate = evaluateGate(index, progress, status.currentLevel, params);
  const box0Items = countBrakeItems(progress, params);
  const weakDay =
    input.answers >= params.weakDay.minAnswers &&
    input.correct / input.answers < params.weakDay.minAccuracy;
  const base = {
    atTaskIndex: input.atTaskIndex,
    answers: input.answers,
    correct: input.correct,
    weakDay,
    box0Items,
    gate,
  };
  const none = (reason: NewMaterialRefusal): CheckpointResult => ({
    ...base,
    decision: { kind: 'none', reason },
  });
  if (input.kind === 'extra') return none('extraSession');
  const withNewMaterial = input.todaySessions.filter(
    (s) => s.newStep !== null || s.continuedStep !== null,
  ).length;
  if (withNewMaterial >= params.pacing.maxNewStepsPerDay) return none('alreadyToday');
  const next = status.nextStep;
  if (next === null) return none('adventureComplete');
  if (box0Items > params.brake.maxBox0Items) return none('brake');
  if (weakDay) return none('weakDay');
  if (!status.continuation && !gate.passed) return none('gate');
  if (!status.continuation && wordsToMeet(input, input.today) > 0) return none('words');

  const step = next.step;
  const pacing = params.pacing;
  const maxSyllables =
    step.letter === null
      ? pacing.letterlessPerSession[input.length]
      : status.continuation
        ? pacing.familyLaterSession[input.length]
        : pacing.familyFirstSession[input.length];
  const items = playableItems(input, step, maxSyllables);
  if (items === null) return none('missingAudio');
  if (input.slotsLeft < pacing.minSlotsForNewStep) return none('noRoom');
  return {
    ...base,
    decision: {
      kind: status.continuation ? 'continueStep' : 'newStep',
      step: step.id,
      items,
    },
  };
}

/**
 * G9 parent panel: what is missing now, in program order, to run the E0 side path (while it is
 * not done) and to introduce the next `steps` incomplete steps: the E1 needs of each letter and
 * the E4 needs of each syllable not introduced yet (the same needs decideNewMaterial checks).
 */
export function missingAudioForNextSteps(
  index: ContentIndex,
  progress: ProgressMap,
  audio: AudioAvailability,
  params: EngineParams,
  e0Done: boolean,
  steps: number,
): AudioNeed[] {
  const needs: AudioNeed[] = [];
  if (!e0Done) {
    for (const phoneme of index.content.phonemes) {
      needs.push({ key: `ph:${phoneme.phoneme}`, recordedOnly: true });
      for (const cue of phoneme.cueWords) needs.push({ key: cue, recordedOnly: false });
    }
  }
  const pending = programStatus(index, progress)
    .steps.filter((s) => !s.complete)
    .slice(0, steps);
  for (const { step } of pending) {
    const letter = step.letter === null ? undefined : index.letters.get(step.letter);
    if (letter !== undefined && !introduced(progress, letter.id)) {
      needs.push(...letterIntroNeeds(letter, index));
    }
    for (const id of step.syllables) {
      const syllable = index.syllables.get(id);
      if (syllable !== undefined && !introduced(progress, id)) {
        needs.push(...syllableIntroNeeds(syllable, index, params));
      }
    }
  }
  return dedupeNeeds(needs).filter((n) => !canPlay([n], audio));
}
