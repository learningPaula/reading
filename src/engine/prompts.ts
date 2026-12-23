import type { EnginePhraseKey } from '../content/phrases';
import { isLetterId, isPhonemeId, isSyllableId, itemText } from './ids';
import type {
  AudioAvailability,
  AudioKey,
  AudioNeed,
  ContentIndex,
  EngineParams,
  ItemId,
  LetterDef,
  SyllableDef,
  Task,
  WordDef,
} from './types';

/**
 * Phrase keys and the G19 text rule live with the phrase texts in src/content/phrases.ts (one
 * module that a Node script can read in Etap 3). The engine only ever puts keys into prompts.
 */
export { phraseTextViolations } from '../content/phrases';
export type { EnginePhraseKey } from '../content/phrases';

/**
 * Audio key of an item's own sound: letter / phoneme -> ph:x, syllable -> syl:x (GÓ -> syl:gu, the
 * same sound), word -> word:x.
 */
export function itemAudioKey(item: ItemId, index: ContentIndex): AudioKey {
  if (isLetterId(item)) {
    const letter = index.letters.get(item);
    if (letter === undefined) throw new Error(`unknown letter ${item}`);
    return `ph:${letter.phoneme}`;
  }
  if (isPhonemeId(item)) {
    const phoneme = index.phonemes.get(item);
    if (phoneme === undefined) throw new Error(`unknown phoneme ${item}`);
    return `ph:${phoneme.phoneme}`;
  }
  return isSyllableId(item) ? (index.syllableAudio.get(item) ?? item) : item;
}

/**
 * E4 demo (G10): the parts that have a sound of their own, left to right, then the syllable. A stop
 * (P T K B D G C CZ…) has none: „p” alone would be heard as „py”. Two letters sound both or not at
 * all (MA: m, a, ma; TA: ta); next to a syllable the letter that can sound does (KO + T: ko, kot;
 * TA + M: ta, m, tam; K + RO: ro, kro). Parts that are written in another way inside the syllable
 * (Ć + A is CIA) always sound, also a short one: only the ear tells what CI stands for.
 */
export function e4Demo(syllable: SyllableDef, index: ContentIndex): AudioKey[] {
  const { blend } = syllable;
  const all = blend.map((part) => itemAudioKey(part, index));
  const whole = itemAudioKey(syllable.id, index);
  const respelled = blend.map((part) => itemText(index, part)).join('') !== syllable.text;
  if (respelled) return [...all, whole];
  const heard = all.filter((_, i) => {
    const part = blend[i];
    return part === undefined || !isLetterId(part) || index.letters.get(part)?.continuant === true;
  });
  return blend.every(isLetterId) && heard.length < all.length ? [whole] : [...heard, whole];
}

const thisIs = (word: WordDef): EnginePhraseKey =>
  word.number === 'pl' ? 'phr:to_sa' : 'phr:to_jest';

/** E0: "Posłuchaj." + the cue word + "Na jaką głoskę zaczyna się to słowo?" */
export function e0Prompt(cue: WordDef): AudioKey[] {
  return ['phr:posluchaj', cue.id, 'phr:na_jaka_gloske_zaczyna_sie_to_slowo'];
}

/** E1: "To jest literka" + ph:x, then "jak" + the cue word when a cue is given. */
export function e1Prompt(letter: LetterDef, cue: WordDef | null): AudioKey[] {
  const intro: AudioKey[] = ['phr:to_jest_literka', `ph:${letter.phoneme}`];
  return cue === null ? intro : [...intro, 'phr:jak', cue.id];
}

/** E2, E5 and the E4 question: "Gdzie jest" + the target's sound. */
export function findPrompt(target: AudioKey): AudioKey[] {
  return ['phr:gdzie_jest', target];
}

/** E3: "To jest / To są" + the cue word + "Na jaką literkę zaczyna się to słowo?" */
export function e3Prompt(cue: WordDef): AudioKey[] {
  return [thisIs(cue), cue.id, 'phr:na_jaka_literke_zaczyna_sie_to_slowo'];
}

export const E4_PROMPT: readonly AudioKey[] = ['phr:polacz_literki'];

/** E6: "To jest / To są" + the word + "Ułóż to słowo." */
export function e6Prompt(word: WordDef): AudioKey[] {
  return [thisIs(word), word.id, 'phr:uloz_to_slowo'];
}

/** E7: no word audio before the answer (SPEC §4). */
export const E7_PROMPT: readonly AudioKey[] = ['phr:przeczytaj_i_pokaz_obrazek'];

/** Every ph:* key needs a parent recording (G9); everything else may be a generated file. */
function need(key: AudioKey): AudioNeed {
  return { key, recordedOnly: key.startsWith('ph:') };
}

/** Removes repeated keys, keeping the first position and the stricter flag. */
export function dedupeNeeds(needs: readonly AudioNeed[]): AudioNeed[] {
  const out = new Map<AudioKey, AudioNeed>();
  for (const n of needs) {
    const seen = out.get(n.key);
    if (seen === undefined || (n.recordedOnly && !seen.recordedOnly)) out.set(n.key, n);
  }
  return [...out.values()];
}

/** M4: with audio.e4NeedsRecordedSyllable every syllable of the slide is a parent recording. */
function demoNeeds(demo: readonly AudioKey[], params: EngineParams): AudioNeed[] {
  return demo.map((key) =>
    key.startsWith('syl:')
      ? { key, recordedOnly: params.audio.e4NeedsRecordedSyllable }
      : need(key),
  );
}

/** Everything a task needs to be playable (13.7), deduplicated, in first-use order. */
export function requiredAudio(task: Task, index: ContentIndex, params: EngineParams): AudioNeed[] {
  const needs = task.prompt.map(need);
  switch (task.exercise) {
    case 'E0_FIRST_SOUND_PIC':
      for (const option of task.options) if (option.audio !== null) needs.push(need(option.audio));
      break;
    case 'E3_FIRST_LETTER':
      needs.push(need(itemAudioKey(task.target, index)));
      break;
    case 'E4_BLEND':
      needs.push(...demoNeeds(task.demo, params));
      if (task.question !== null) needs.push(...task.question.prompt.map(need));
      break;
    case 'E6_BUILD_WORD':
      for (const tile of task.tiles) if (tile.audio !== null) needs.push(need(tile.audio));
      break;
    case 'E7_READ_MATCH':
      needs.push(...task.hint.map(need), ...task.reward.map(need));
      break;
    case 'E1_INTRO_LETTER':
    case 'E2_FIND_LETTER':
    case 'E5_FIND_SYLLABLE':
      break;
  }
  return dedupeNeeds(needs);
}

/** Audio the E1 intro of a letter needs (§6.5: a step never selects a letter it cannot introduce). */
export function letterIntroNeeds(letter: LetterDef): AudioNeed[] {
  return e1Prompt(letter, null).map(need);
}

/** Audio the E4 intro of a syllable needs: the prompt and the demo (§6.5, M4). */
export function syllableIntroNeeds(
  syllable: SyllableDef,
  index: ContentIndex,
  params: EngineParams,
): AudioNeed[] {
  return dedupeNeeds([...E4_PROMPT.map(need), ...demoNeeds(e4Demo(syllable, index), params)]);
}

export function canPlay(needs: readonly AudioNeed[], audio: AudioAvailability): boolean {
  return needs.every((n) => (n.recordedOnly ? audio.isRecorded(n.key) : audio.has(n.key)));
}
