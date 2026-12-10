/**
 * Shared identifiers and the content model (Etap 2 contracts, sections 1-2). Types only.
 * Conventions: displayed text is UPPERCASE Polish in Unicode NFC; dates are local calendar days
 * "YYYY-MM-DD" injected by the caller; time is injected epoch ms.
 */

/* ---------------------------------------------------------------------------------------------
 * Identifiers, dates, keys
 * ------------------------------------------------------------------------------------------- */

/** Program levels (SPEC §6 "etapy"); "0" is the E0 side path. Order: LEVEL_ORDER. */
export type LevelId = '0' | '1' | '2' | '2b' | '3' | '3b' | '4' | '5';

/** `letter:<lower>`, e.g. `letter:m`. One item per letter (MVP: uppercase glyph only, D4). */
export type LetterId = `letter:${string}`;
/** `syl:<lower>`, e.g. `syl:ma`; closed syllables too, e.g. `syl:kot`. */
export type SyllableId = `syl:${string}`;
/** `word:<ascii slug>`, e.g. `word:lody`, `word:mis` for MIŚ. */
export type WordId = `word:${string}`;
/** `phon:<lower>`, e.g. `phon:k`: E0 "first sound" item (G16 ItemKind "phoneme"). */
export type PhonemeId = `phon:${string}`;
export type ItemId = LetterId | SyllableId | WordId | PhonemeId;
export type ItemKind = 'letter' | 'syllable' | 'word' | 'phoneme';

/** `step:<slug>`, e.g. `step:a`, `step:m`, `step:closed-1`: one entry of introductionSequence. */
export type StepId = `step:${string}`;
/** OpenMoji hexcode of the picture, e.g. `1F98A`. */
export type ImageId = string;

/** Audio keys (G19). ph = parent-recorded phoneme, phr = generated phrase, sfx = sound effect. */
export type PhonemeAudioKey = `ph:${string}`;
export type SyllableAudioKey = `syl:${string}`;
export type WordAudioKey = `word:${string}`;
export type PhraseKey = `phr:${string}`;
export type SfxKey = `sfx:${string}`;
export type AudioKey = PhonemeAudioKey | SyllableAudioKey | WordAudioKey | PhraseKey | SfxKey;

/** Local calendar day "YYYY-MM-DD" (never a Date, never UTC-derived inside the engine). */
export type LocalDate = string;
/** Milliseconds since the epoch, injected by the caller. */
export type EpochMs = number;
export type SessionId = string;
export type Box = 0 | 1 | 2 | 3 | 4 | 5;

/* ---------------------------------------------------------------------------------------------
 * Content model (data in src/content/curriculum.ts)
 * ------------------------------------------------------------------------------------------- */

export interface LetterDef {
  id: LetterId;
  /** Uppercase NFC glyph shown to the child, e.g. "M". */
  glyph: string;
  /** Lowercase phoneme symbol; the audio key is `ph:${phoneme}`. */
  phoneme: string;
  vowel: boolean;
  /** G10: stretchable ("mmm") - vowels and M L S W Z F R N J H. E4 plays the phoneme only then. */
  continuant: boolean;
  level: LevelId;
  step: StepId;
  /** E1 "Mmm jak miś": a word whose first sound is this phoneme; null when none (Y). */
  cueWord: WordId | null;
}

export interface SyllableDef {
  id: SyllableId;
  /** Displayed text, e.g. "MA", "KOT". */
  text: string;
  /** toGraphemes(text). */
  graphemes: readonly string[];
  kind: 'open' | 'closed';
  /**
   * E4 blend parts, left to right: open = [consonant letter, vowel letter];
   * closed = [open syllable, final consonant letter], e.g. KOT = [syl:ko, letter:t].
   */
  blend: readonly [ItemId, ItemId];
  level: LevelId;
  step: StepId;
}

/** A syllable slot of a reading word: a syllable item, or the vowel's letter item (G11: O in O-KO). */
export type WordPart = SyllableId | LetterId;

export interface WordDef {
  id: WordId;
  /** Uppercase NFC text; displayed only when role is "reading". */
  text: string;
  /** G3: "cue" = heard + picture only (E0, E1, E3), never displayed; "reading" = displayed, validated. */
  role: 'cue' | 'reading';
  /** Reading words: hand-written syllable split (G11), joins back to `text`. Cue words: []. */
  parts: readonly WordPart[];
  graphemes: readonly string[];
  /** "To jest" (sg) / "To są" (pl) in E3 and E6 prompts (G19). */
  number: 'sg' | 'pl';
  image: ImageId;
  /** Phoneme of the first sound ("l" for LIS), null when unusable for E0/E3 (CHOMIK, SIANO). */
  firstSound: string | null;
  /** Reading: first level where it is decodable (validated). Cue: level where it is first used. */
  level: LevelId;
  /** G14: the picture alone names the word for a 5-year-old (E7 uses pictures as answers). */
  e7Eligible: boolean;
  /** G13 stem group: KOT and KOTY share "kot"; never two options of one stem in E7. */
  stem: string;
}

/** E0 side-path item: one phoneme heard at the start of its cue words. */
export interface PhonemeDef {
  id: PhonemeId;
  phoneme: string;
  cueWords: readonly WordId[];
}

/** One entry of introductionSequence (G7, D5): a vowel, a consonant with its family, or closed syllables. */
export interface StepDef {
  id: StepId;
  level: LevelId;
  kind: 'vowel' | 'consonant' | 'closed';
  /** The letter introduced by E1; null for closed-syllable steps. */
  letter: LetterId | null;
  /** Family syllables in introduction order ([] for vowels). */
  syllables: readonly SyllableId[];
}

export interface Content {
  levelOrder: readonly LevelId[];
  letters: readonly LetterDef[];
  syllables: readonly SyllableDef[];
  words: readonly WordDef[];
  /** E0 side path (level 0). */
  phonemes: readonly PhonemeDef[];
  /** introductionSequence: the engine always takes the first incomplete step. */
  steps: readonly StepDef[];
  /** G12 visually similar letters (C/G): never distractors for each other until both mastered. */
  visualPairs: readonly (readonly [LetterId, LetterId])[];
  /**
   * G13/G14 reading words whose pictures could both answer either word (a shark is a fish):
   * never two pictures of one E7 task.
   */
  pictureConflicts: readonly (readonly [WordId, WordId])[];
}

/** Lookup tables built once from Content (pure). */
export interface ContentIndex {
  content: Content;
  letters: ReadonlyMap<LetterId, LetterDef>;
  /** Uppercase glyph -> letter. */
  lettersByGlyph: ReadonlyMap<string, LetterDef>;
  syllables: ReadonlyMap<SyllableId, SyllableDef>;
  words: ReadonlyMap<WordId, WordDef>;
  phonemes: ReadonlyMap<PhonemeId, PhonemeDef>;
  steps: ReadonlyMap<StepId, StepDef>;
  /** Position of each step in content.steps. */
  stepOrder: ReadonlyMap<StepId, number>;
  /** E3 cue candidates per letter: words whose firstSound is the letter's phoneme and text starts with its glyph. */
  e3CueWords: ReadonlyMap<LetterId, readonly WordId[]>;
}

/**
 * How the UI draws a word's picture (addition to the R3 contracts; the engine does not read it).
 * `copies` > 1 draws the emoji 2-3 times for a plural (G13).
 */
export interface WordPicture {
  hexcode: ImageId;
  /** OpenMoji 17.0.0 `annotation` of the hexcode (a test compares it with openmoji.json). */
  annotation: string;
  copies: 1 | 2 | 3;
}
