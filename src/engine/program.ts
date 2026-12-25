import { SOFT_I, asciiSlug, inSmall, softens } from '../content/graphemes';
import type { StepDef } from '../content/types';
import { addDays } from './dates';
import { isLetterId, isSmallId, itemLevel } from './ids';
import { itemState, progressRecords } from './leitner';
import {
  canPlay,
  dedupeNeeds,
  itemAudioKey,
  letterIntroNeeds,
  smallIntroNeeds,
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
  SentenceId,
  SmallId,
  StepStatus,
  SyllableId,
  WordId,
} from './types';

const introduced = (progress: ProgressMap, id: ItemId): boolean => progress[id] !== undefined;

/** What a step introduces next to its letter: syllables or small letters, never both. */
const ownItems = (step: StepDef): readonly (SyllableId | SmallId)[] =>
  step.small.length > 0 ? step.small : step.syllables;

/**
 * Step status (§6.1). A letter alone (the first vowels): started = complete = letter introduced. A
 * step with syllables or small letters: started once the program has introduced one of them (what the
 * parent marked as known does not start it), complete with the letter, if it has one, and all of them.
 */
export function programStatus(index: ContentIndex, progress: ProgressMap): ProgramStatus {
  const steps: StepStatus[] = index.content.steps.map((step) => {
    const own = ownItems(step);
    const met = own.filter((id) => introduced(progress, id));
    const letterIn = step.letter === null || introduced(progress, step.letter);
    return {
      step,
      complete: letterIn && met.length === own.length,
      started:
        own.length === 0 ? letterIn : met.some((id) => progress[id]?.introducedBy === 'engine'),
      introduced: met,
    };
  });
  const nextStep = steps.find((s) => !s.complete) ?? null;
  let currentLevel: LevelId | null = null;
  for (const s of steps) {
    if (s.started) currentLevel = s.step.level;
    if (s === nextStep) break;
  }
  return {
    steps,
    nextStep,
    continuation: nextStep?.started ?? false,
    currentLevel,
    adventureComplete: nextStep === null,
  };
}

/**
 * D5 unlock gate. Gate items: introduced letters (small ones too) and syllables of `level`. An item
 * passes with >= minFirstAttempts first attempts in the window, >= minAccuracy of them correct and
 * >= minCorrectDays correct days; a parent-known item passes until it has minFirstAttempts graded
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
    .filter((p) => itemLevel(index, p.id) === level)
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
 * The child knows every small shape that this text is made of. A letter of levels 6 and 7 has no small
 * item: ł is the small l with the stroke known from Ł, sz is s and z.
 */
export function knowsSmall(progress: ProgressMap, text: string): boolean {
  return [...asciiSlug(text)].every((letter) => introduced(progress, `small:${letter}`));
}

/**
 * What the child may see (13.4), "A" and "a" apart: the graphemes of introduced letters, and each
 * spelling that a step teaches with its syllables (NI, SOFT_I) once the first syllable written with it
 * is introduced; the small letters, and those spellings in small letters.
 */
export function introducedGlyphs(index: ContentIndex, progress: ProgressMap): ReadonlySet<string> {
  const glyphs = new Set<string>();
  const add = (spelling: string): void => {
    glyphs.add(spelling);
    if (spelling !== SOFT_I && knowsSmall(progress, spelling)) glyphs.add(inSmall(spelling));
  };
  for (const letter of index.content.letters) {
    if (introduced(progress, letter.id)) add(letter.glyph);
  }
  for (const small of index.content.smallLetters) {
    if (introduced(progress, small.id)) glyphs.add(small.glyph);
  }
  for (const { teaches, syllables } of index.content.steps) {
    for (const spelling of teaches) {
      const known = syllables.some((id) => {
        const syllable = introduced(progress, id) ? index.syllables.get(id) : undefined;
        if (syllable === undefined) return false;
        return spelling === SOFT_I ? softens(syllable.text) : syllable.graphemes.includes(spelling);
      });
      if (known) add(spelling);
    }
  }
  return glyphs;
}

/** The texts with everything they need introduced, the latest of it words.delayDays before today. */
function decodable<Id extends ItemId>(
  textNeeds: ReadonlyMap<Id, readonly ItemId[]>,
  progress: ProgressMap,
  today: LocalDate,
  params: EngineParams,
): Id[] {
  const out: Id[] = [];
  const lastDay = addDays(today, -params.words.delayDays);
  for (const [text, needs] of textNeeds) {
    let latest: LocalDate | null = null;
    for (const id of needs) {
      const day = progress[id]?.introducedAt;
      if (day === undefined) {
        latest = null;
        break;
      }
      if (latest === null || day > latest) latest = day;
    }
    if (latest !== null && latest <= lastDay) out.push(text);
  }
  return out;
}

/**
 * G7: the reading words that can be shown (index.wordNeeds: letters, parts, a loose part's step). A word
 * of the parent waits until its letters are mastered (SPEC §6); a later mistake does not take it away.
 */
export function availableWords(
  index: ContentIndex,
  progress: ProgressMap,
  today: LocalDate,
  params: EngineParams,
): WordId[] {
  const mastered = (id: ItemId): boolean => !isLetterId(id) || progress[id]?.masteredAt != null;
  return decodable(index.wordNeeds, progress, today, params).filter(
    (id) =>
      index.words.get(id)?.own === undefined || index.wordNeeds.get(id)?.every(mastered) === true,
  );
}

/**
 * The sentences that can be shown (level 8), the easiest first: all their spelling is taught, and the
 * child has mastered the words they are about, so only putting them together is new.
 */
export function availableSentences(
  index: ContentIndex,
  progress: ProgressMap,
  today: LocalDate,
  params: EngineParams,
): SentenceId[] {
  return decodable(index.sentenceNeeds, progress, today, params).filter((id) =>
    index.sentences.get(id)?.scene.every((w) => itemState(progress[w], params) === 'mastered'),
  );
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
 * every sound): the program never waits for a word that cannot come. Nor for a word of the parent.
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
      word.own === undefined &&
      stepOfWord(index, id) === next - 1 &&
      word.parts.length >= 2 &&
      word.parts.length <= params.words.e6MaxTiles &&
      canPlay(wordIntroNeeds(word, index), audio)
    );
  });
  const met = words.filter((id) => introduced(progress, id)).length;
  return Math.max(0, Math.min(params.unlock.wordsOfLastStep, words.length) - met);
}

/** The sounds that introducing a syllable or a small letter needs; null for an unknown item. */
function introNeeds(
  { index, params }: Pick<SoundCheck, 'index' | 'params'>,
  id: SyllableId | SmallId,
): AudioNeed[] | null {
  if (isSmallId(id)) {
    const small = index.smallLetters.get(id);
    return small === undefined ? null : smallIntroNeeds(small, index);
  }
  const syllable = index.syllables.get(id);
  return syllable === undefined ? null : syllableIntroNeeds(syllable, index, params);
}

/**
 * What a step can introduce now: its letter, unless known, and its next syllables or small letters (at
 * most `max`). Null when a sound is missing for that: a step with syllables never starts or continues
 * on its letter alone.
 */
function playableItems(input: SoundCheck, step: StepDef, max: number): ItemId[] | null {
  const { index, progress, audio } = input;
  const items: ItemId[] = [];
  if (step.letter !== null && !introduced(progress, step.letter)) {
    const letter = index.letters.get(step.letter);
    if (letter === undefined || !canPlay(letterIntroNeeds(letter, index), audio)) return null;
    items.push(step.letter);
  }
  const own = ownItems(step);
  let count = 0;
  for (const id of own) {
    if (count >= max) break;
    if (introduced(progress, id)) continue;
    // keep the family order: stop at the first item whose intro cannot be played
    const needs = introNeeds(input, id);
    if (needs === null || !canPlay(needs, audio)) break;
    items.push(id);
    count += 1;
  }
  return items.length === 0 || (own.length > 0 && count === 0) ? null : items;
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
    ({ id, pass }) =>
      !pass && (isLetterId(id) || isSmallId(id)) && !audio.isRecorded(itemAudioKey(id, index)),
  );
}

/**
 * G6 / D5 checkpoint decision (§6.5). The first refusal wins: extra session, new material already
 * today (new steps only, and not in the bootstrap: with one or two letters there is hardly anything to
 * practise in the next session of the day), end of the adventure, brake, weak day, gate and words (new
 * steps only), missing audio, no room.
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
  const paced = !status.continuation && !gate.bootstrap;
  if (paced && withNewMaterial >= params.pacing.maxNewStepsPerDay) return none('alreadyToday');
  const next = status.nextStep;
  if (next === null) return none('adventureComplete');
  if (box0Items > params.brake.maxBox0Items) return none('brake');
  if (weakDay) return none('weakDay');
  if (!status.continuation && !gate.passed) return none('gate');
  if (!status.continuation && wordsToMeet(input, input.today) > 0) return none('words');

  const step = next.step;
  const pacing = params.pacing;
  const perSession =
    step.small.length > 0
      ? pacing.smallPerSession
      : step.letter === null
        ? pacing.letterlessPerSession
        : status.continuation
          ? pacing.familyLaterSession
          : pacing.familyFirstSession;
  const items = playableItems(input, step, perSession[input.length]);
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
    for (const id of ownItems(step)) {
      if (!introduced(progress, id)) needs.push(...(introNeeds({ index, params }, id) ?? []));
    }
  }
  return dedupeNeeds(needs).filter((n) => !canPlay([n], audio));
}
