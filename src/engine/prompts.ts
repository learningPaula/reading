import { soundsOf } from '../content/graphemes';
import type { EnginePhraseKey } from '../content/phrases';
import { isLetterId, isPhonemeId, isSmallId, isSyllableId, itemText } from './ids';
import type {
  AudioAvailability,
  AudioKey,
  AudioNeed,
  ContentIndex,
  EngineParams,
  ItemId,
  LetterDef,
  SmallLetterDef,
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

/** The capital of a small letter: it has the sound and the cue words. */
export function capitalOf(small: SmallLetterDef, index: ContentIndex): LetterDef {
  const letter = index.letters.get(small.letter);
  if (letter === undefined) throw new Error(`unknown letter ${small.letter}`);
  return letter;
}

/**
 * Audio key of an item's own sound: letter / small letter / phoneme -> ph:x, syllable -> syl:x (GÓ ->
 * syl:gu, the same sound), word -> word:x, sentence -> sent:x.
 */
export function itemAudioKey(item: ItemId, index: ContentIndex): AudioKey {
  if (isSmallId(item)) {
    const small = index.smallLetters.get(item);
    if (small === undefined) throw new Error(`unknown small letter ${item}`);
    return `ph:${capitalOf(small, index).phoneme}`;
  }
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
 * TA + M: ta, m, tam; K + RO: ro, kro). Where an I softens (S + I is SI, PI + E is PIE) the parts do
 * not add up to what the syllable says, so only the syllable is heard.
 */
export function e4Demo(syllable: SyllableDef, index: ContentIndex): AudioKey[] {
  const { blend } = syllable;
  const all = blend.map((part) => itemAudioKey(part, index));
  const whole = itemAudioKey(syllable.id, index);
  const apart = blend.map((part) => soundsOf(itemText(index, part) ?? '')).join(' ');
  if (apart !== soundsOf(syllable.text)) return [whole];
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

/** SZ, CZ…: one sound written with two letters. */
export function isDigraph(letter: LetterDef): boolean {
  return letter.glyph.length > 1;
}

/** Ó, CH, RZ: the child already knows the sound from another letter of the program. */
function isSecondSpelling(letter: LetterDef, index: ContentIndex): boolean {
  return index.content.letters.find((l) => l.phoneme === letter.phoneme)?.id !== letter.id;
}

/**
 * E1: "To jest literka" + ph:m; "Te dwie literki razem to" + ph:sz for a digraph; "To też jest" +
 * ph:u (Ó) or "Te dwie literki razem to też" + ph:h (CH) for another way to write a known sound.
 * Then "jak" + the cue word, when one is given, or "jak w słowie" + a word that has the sound inside
 * (KOŃ for Ń).
 */
export function e1Prompt(letter: LetterDef, cue: WordDef | null, index: ContentIndex): AudioKey[] {
  const again = isSecondSpelling(letter, index);
  const thisIsLetter: EnginePhraseKey = isDigraph(letter)
    ? again
      ? 'phr:te_dwie_literki_razem_to_tez'
      : 'phr:te_dwie_literki_razem_to'
    : again
      ? 'phr:to_tez_jest'
      : 'phr:to_jest_literka';
  const intro: AudioKey[] = [thisIsLetter, `ph:${letter.phoneme}`];
  if (cue === null) return intro;
  return [...intro, cue.firstSound === letter.phoneme ? 'phr:jak' : 'phr:jak_w_slowie', cue.id];
}

/** E1 of a small letter, shown next to its capital: "To jest mała literka" + ph:a. */
export function smallPrompt(small: SmallLetterDef, index: ContentIndex): AudioKey[] {
  return ['phr:to_jest_mala_literka', itemAudioKey(small.id, index)];
}

/** The reward for a mastered small letter: "Znasz już małą literkę" + ph:a. */
export function smallPrizePrompt(small: SmallLetterDef, index: ContentIndex): AudioKey[] {
  return ['phr:znasz_juz_mala_literke', itemAudioKey(small.id, index)];
}

/**
 * The reward for a mastered letter: "Znasz już literkę" + ph:m, or "Umiesz już czytać" + ph:sz for a
 * digraph and for another way to write a known sound (the U of Ó is no new letter to the ear).
 */
export function letterPrizePrompt(letter: LetterDef, index: ContentIndex): AudioKey[] {
  const now: EnginePhraseKey =
    isDigraph(letter) || isSecondSpelling(letter, index)
      ? 'phr:umiesz_juz_czytac'
      : 'phr:znasz_juz_literke';
  return [now, `ph:${letter.phoneme}`];
}

/** E2, E5 and the E4 question: "Gdzie jest" + the target's sound. */
export function findPrompt(target: AudioKey): AudioKey[] {
  return ['phr:gdzie_jest', target];
}

/**
 * E3: "To jest / To są" + the cue word + "Na jaką literkę zaczyna się to słowo?". A child who knows a
 * digraph hears "Od czego zaczyna się to słowo?": SZALIK begins with two letters.
 */
export function e3Prompt(cue: WordDef, knowsDigraph: boolean): AudioKey[] {
  const question: EnginePhraseKey = knowsDigraph
    ? 'phr:od_czego_zaczyna_sie_to_slowo'
    : 'phr:na_jaka_literke_zaczyna_sie_to_slowo';
  return [thisIs(cue), cue.id, question];
}

export const E4_PROMPT: readonly AudioKey[] = ['phr:polacz_literki'];

/** E6: "To jest / To są" + the word + "Ułóż to słowo." */
export function e6Prompt(word: WordDef): AudioKey[] {
  return [thisIs(word), word.id, 'phr:uloz_to_slowo'];
}

/** E7 and E8: no audio of the word or the sentence before the answer (SPEC §4). */
export const E7_PROMPT: readonly AudioKey[] = ['phr:przeczytaj_i_pokaz_obrazek'];

/** E9: "Popatrz, jak się pisze" + the letter's sound, while a paw shows it... */
export function e9Prompt(letter: AudioKey): AudioKey[] {
  return ['phr:popatrz_jak_sie_pisze', letter];
}
/** ...then "Teraz ty! Prowadź kłębek palcem." */
export const E9_TURN: readonly AudioKey[] = ['phr:teraz_ty'];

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
    case 'E8_READ_SENTENCE':
      needs.push(...task.hint.map(need), ...task.reward.map(need));
      break;
    case 'E9_TRACE_LETTER':
      needs.push(...E9_TURN.map(need));
      break;
    case 'E1_INTRO_LETTER':
    case 'E2_FIND_LETTER':
    case 'E5_FIND_SYLLABLE':
      break;
  }
  return dedupeNeeds(needs);
}

/** Audio the E6 needs that introduces a word: its prompt and every tile. */
export function wordIntroNeeds(word: WordDef, index: ContentIndex): AudioNeed[] {
  return [...e6Prompt(word), ...word.parts.map((part) => itemAudioKey(part, index))].map(need);
}

/** Audio the E1 intro of a letter needs (§6.5: a step never selects a letter it cannot introduce). */
export function letterIntroNeeds(letter: LetterDef, index: ContentIndex): AudioNeed[] {
  return e1Prompt(letter, null, index).map(need);
}

export function smallIntroNeeds(small: SmallLetterDef, index: ContentIndex): AudioNeed[] {
  return smallPrompt(small, index).map(need);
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
