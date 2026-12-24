/**
 * Words the parent adds: the child's name, a grandparent, the dog (SPEC §6, G30). They join the
 * content after the program's own words, so the engine treats them as words to read. Pure functions;
 * docs/superpowers/plans/2026-12-23-slowa-osobiste.md has the reasons.
 */
import { wordPictures } from './curriculum';
import {
  SOFT_I,
  VOWELS,
  asciiSlug,
  firstSoundOf,
  hasCluster,
  inSmall,
  softens,
  toGraphemes,
} from './graphemes';
import { splitWord } from './syllables';
import type {
  Content,
  EpochMs,
  ImageId,
  LetterDef,
  LooseSyllableDef,
  StepDef,
  StepId,
  WordDef,
  WordId,
  WordPart,
} from './types';

export type PersonalPicture =
  | { kind: 'drawing'; hexcode: ImageId }
  /** Bytes, not a Blob: WebKit loses Blobs in IndexedDB. */
  | { kind: 'photo'; bytes: ArrayBuffer; mimeType: string };

export interface PersonalWord {
  id: WordId;
  /** Uppercase NFC, like the content. */
  text: string;
  /** The tiles, left to right; they join to the text. */
  parts: readonly string[];
  /** Written with a capital among small letters. */
  name: boolean;
  /** "To jest" or "To są". */
  number: 'sg' | 'pl';
  picture: PersonalPicture;
  createdAt: EpochMs;
}

export const MAX_LETTERS = 12;
/** As many as E6 shows (words.e6MaxTiles). */
export const MAX_PARTS = 4;
/** The longest syllable of the program: DŹWIEDŹ. */
const MAX_PART_LETTERS = 7;
/** Words of the program that are also first names. A child called so has its own, with its photo. */
const NAMES_TOO: ReadonlySet<string> = new Set(['MIKOŁAJ', 'RÓŻA']);

export type TextProblem =
  'empty' | 'foreign' | 'letters' | 'length' | 'noVowel' | 'inProgram' | 'twice';
export type PartsProblem = 'tooFew' | 'tooMany' | 'noVowel' | 'tooLong';

/** The typed text as the content writes it. */
export function cleanWord(typed: string): string {
  return typed.trim().normalize('NFC').toLocaleUpperCase('pl-PL');
}

/** Polish letters stay in the id: a recording belongs to one word only. */
export function personalWordId(text: string): WordId {
  return `word:my-${inSmall(text)}`;
}

export function isPersonalWord(id: string): id is WordId {
  return id.startsWith('word:my-');
}

/** Why the parent cannot add this word, or null. */
export function textProblem(
  text: string,
  content: Content,
  others: readonly PersonalWord[],
): TextProblem | null {
  if (text === '') return 'empty';
  if (/^[A-ZĄĆĘŁŃÓŚŹŻ]*[QVX][A-ZĄĆĘŁŃÓŚŹŻ]*$/u.test(text)) return 'foreign';
  if (!/^[A-ZĄĆĘŁŃÓŚŹŻ]+$/u.test(text)) return 'letters';
  if (text.length < 2 || text.length > MAX_LETTERS) return 'length';
  if (!hasVowel(text)) return 'noVowel';
  const taught = content.words.some((w) => w.role === 'reading' && !w.own && w.text === text);
  if (taught && !NAMES_TOO.has(text)) return 'inProgram';
  return others.some((word) => word.text === text) ? 'twice' : null;
}

/** Why these tiles cannot make a task, or null. */
export function partsProblem(parts: readonly string[]): PartsProblem | null {
  if (parts.length < 2) return 'tooFew';
  if (parts.length > MAX_PARTS) return 'tooMany';
  // the T of KO + T is a tile, KRZ is not
  if (parts.some((part) => toGraphemes(part).length > 1 && !hasVowel(part))) return 'noVowel';
  return parts.some((part) => part.length > MAX_PART_LETTERS) ? 'tooLong' : null;
}

const hasVowel = (text: string): boolean => [...text].some((letter) => VOWELS.has(letter));

/** Damaged or no longer allowed (the program has got the word since): it is left out of the tasks. */
function isUsable(word: PersonalWord, content: Content, others: readonly PersonalWord[]): boolean {
  const { id, text, parts, picture } = word;
  return (
    textProblem(text, content, others) === null &&
    partsProblem(parts) === null &&
    parts.join('') === text &&
    parts.flatMap((part) => toGraphemes(part)).join(' ') === toGraphemes(text).join(' ') &&
    id === personalWordId(text) &&
    (picture.kind === 'photo' || DRAWINGS.has(picture.hexcode))
  );
}

const DRAWINGS: ReadonlySet<ImageId> = new Set([...wordPictures.values()].map((p) => p.hexcode));

function sameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
  if (a.byteLength !== b.byteLength) return false;
  const [one, other] = [new Uint8Array(a), new Uint8Array(b)];
  return one.every((byte, i) => byte === other[i]);
}

/** One photo given to two words is one image: E7 never shows the same picture twice. */
function imageOf({ id, picture }: PersonalWord, words: readonly PersonalWord[]): ImageId {
  if (picture.kind === 'drawing') return picture.hexcode;
  const first = words.find(
    (word) => word.picture.kind === 'photo' && sameBytes(word.picture.bytes, picture.bytes),
  );
  return first?.id ?? id;
}

const CLOSED: StepId = 'step:closed-1';
const CLUSTERS: StepId = 'step:clusters';

/** The program with the parent's words and with the syllables that only they have. */
export function withPersonalWords(content: Content, words: readonly PersonalWord[]): Content {
  const added = words.filter((word, i) => isUsable(word, content, words.slice(0, i)));
  if (added.length === 0) return content;

  const letters = new Map(content.letters.map((letter) => [letter.glyph, letter]));
  const order = new Map(content.steps.map((step, position) => [step.id, position]));
  const taught = new Map(content.syllables.map((syllable) => [syllable.text, syllable.step]));
  const loose = new Map(content.looseSyllables.map((syllable) => [syllable.text, syllable]));

  const last = (steps: readonly StepId[]): StepDef | undefined =>
    content.steps[Math.max(...steps.map((step) => order.get(step) ?? -1))];
  const stepWith = (spelling: string): StepId[] => {
    const letter = letters.get(spelling)?.step;
    if (letter !== undefined) return [letter];
    const step = content.steps.find(({ teaches }) => teaches.includes(spelling));
    return step === undefined ? [] : [step.id];
  };
  const stepsOf = (text: string): StepId[] => [
    ...toGraphemes(text).flatMap(stepWith),
    ...(softens(text) ? stepWith(SOFT_I) : []),
  ];
  /**
   * The step after which a child reads a syllable that no step teaches. The program's own ones wait at
   * least for level 6; a name comes as soon as the child can read it: DAM after the first closed
   * syllables, BRU after the first ones with two consonants side by side.
   */
  const waitsFor = (text: string): StepId[] => {
    const steps = stepsOf(text);
    if (hasCluster(text)) steps.push(CLUSTERS);
    else if (!/[AĄEĘIOÓUY]$/u.test(text)) steps.push(CLOSED);
    const step = last(steps);
    return step === undefined ? [] : [step.id];
  };

  const isLetter = (part: string): LetterDef | undefined => letters.get(part);
  /** What the child reads, however the parent cut it: the syllables, TOM as one and not as TO + M. */
  const syllablesOf = (text: string): readonly string[] => {
    const syllables = splitWord(text);
    return syllables.some((part) => isLetter(part)?.vowel === false) ? [text] : syllables;
  };
  const defOf = (word: PersonalWord): WordDef => {
    const { id, text, name, number, picture } = word;
    const syllables = syllablesOf(text);
    const untaught = [...word.parts, ...syllables].filter(
      (part) => !isLetter(part) && !taught.has(part),
    );
    // WE-R-KA: WER is a syllable of the program, but none of the tiles
    const cut = syllables.filter((part) => part !== text && !word.parts.includes(part));
    // MA-RI-A: no tile shows it, but the whole word has the I that only softens
    const softI = softens(text) ? stepWith(SOFT_I) : [];
    const steps = [
      ...untaught.flatMap(waitsFor),
      ...cut.flatMap((part) => taught.get(part) ?? []),
      ...softI,
    ];
    const waits = [...new Set(steps)];
    // PAN is a syllable of the program: like KOT it comes with its step
    const parts = [text, ...word.parts].flatMap((part) => taught.get(part) ?? []);
    return {
      id,
      text,
      role: 'reading',
      parts: word.parts.map(
        (part): WordPart => isLetter(part)?.id ?? (`syl:${inSmall(part)}` as const),
      ),
      graphemes: toGraphemes(text),
      number,
      image: imageOf(word, added),
      firstSound: firstSoundOf(text),
      level: last([...stepsOf(text), ...parts, ...waits])?.level ?? '7d',
      // a drawing the parent picks can fit other words too: a dog is AZOR and PIES
      e7Eligible: picture.kind === 'photo',
      stem: asciiSlug(text),
      own: { name, waitsFor: waits },
    };
  };

  for (const part of added.flatMap((word) => word.parts)) {
    if (isLetter(part) || taught.has(part) || loose.has(part)) continue;
    const [after = CLOSED] = waitsFor(part);
    const def: LooseSyllableDef = {
      id: `syl:${inSmall(part)}`,
      text: part,
      graphemes: toGraphemes(part),
      after,
      own: true,
    };
    loose.set(part, def);
  }
  return {
    ...content,
    looseSyllables: [...loose.values()],
    words: [...content.words, ...added.map(defOf)],
  };
}
