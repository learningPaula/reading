/**
 * Shared identifiers and the content model (Etap 2 contracts, sections 1-2). Types only.
 * Conventions: the content is written in UPPERCASE Polish in Unicode NFC (tasks turn it into small
 * letters once the child knows them); dates are local calendar days "YYYY-MM-DD" injected by the
 * caller; time is injected epoch ms.
 */

/* ---------------------------------------------------------------------------------------------
 * Identifiers, dates, keys
 * ------------------------------------------------------------------------------------------- */

/**
 * Program levels (SPEC §6 "etapy"); "0" is the E0 side path. Order: LEVEL_ORDER. The gate waits for
 * everything on the current level, so the long SPEC levels 6 and 7 are split into short ones. 5b-5e
 * are the small letters.
 */
export type LevelId =
  | ('0' | '1' | '2' | '2b' | '3' | '3b' | '4' | '5')
  | ('5b' | '5c' | '5d' | '5e')
  | ('6' | '6b' | '6c' | '6d' | '6e')
  | ('7' | '7b' | '7c' | '7d');

/**
 * `letter:<lower>`, e.g. `letter:m`, `letter:ł`, `letter:sz`: one item per letter or digraph that
 * stands for one sound. On levels 1-5 it is the capital shape only (the small one is a SmallId).
 */
export type LetterId = `letter:${string}`;
/** `small:<lower>`, e.g. `small:a`: the small shape of a letter of levels 1-5 (G12). */
export type SmallId = `small:${string}`;
/** `syl:<lower>`, e.g. `syl:ma`; closed syllables too, e.g. `syl:kot`. */
export type SyllableId = `syl:${string}`;
/** `word:<ascii slug>`, e.g. `word:lody`, `word:mis` for MIŚ; a word of the parent: `word:my-zosia`. */
export type WordId = `word:${string}`;
/** `sent:<ascii slug>`, e.g. `sent:kot_je_rybe`: a sentence to read (SPEC §6, level 8). */
export type SentenceId = `sent:${string}`;
/** `phon:<lower>`, e.g. `phon:k`: E0 "first sound" item (G16 ItemKind "phoneme"). */
export type PhonemeId = `phon:${string}`;
export type ItemId = LetterId | SmallId | SyllableId | WordId | SentenceId | PhonemeId;
export type ItemKind = 'letter' | 'small' | 'syllable' | 'word' | 'sentence' | 'phoneme';

/**
 * The parent's choice (Z5). 'lower': syllables and words in small letters as soon as the child knows
 * them all in that text; 'upper': capitals only, the steps of the small letters are left out;
 * 'both': once like this, once like that.
 */
export type LetterCase = 'lower' | 'upper' | 'both';

/** `step:<slug>`, e.g. `step:a`, `step:l-stroke`, `step:closed-1`: one entry of introductionSequence. */
export type StepId = `step:${string}`;
/** OpenMoji hexcode of the picture, e.g. `1F98A`. */
export type ImageId = string;

/** Audio keys (G19). ph = parent-recorded phoneme, phr = generated phrase, sfx = sound effect. */
export type PhonemeAudioKey = `ph:${string}`;
export type SyllableAudioKey = `syl:${string}`;
export type WordAudioKey = `word:${string}`;
/** A word as it stands only in sentences: `form:rybę`, `form:jest`. */
export type FormAudioKey = `form:${string}`;
export type SentenceAudioKey = `sent:${string}`;
export type PhraseKey = `phr:${string}`;
export type SfxKey = `sfx:${string}`;
export type AudioKey =
  | (PhonemeAudioKey | SyllableAudioKey | WordAudioKey)
  | (FormAudioKey | SentenceAudioKey)
  | (PhraseKey | SfxKey);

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
  /** Uppercase NFC grapheme shown to the child, e.g. "M", "Ł", "SZ". */
  glyph: string;
  /**
   * Lowercase phoneme symbol; the audio key is `ph:${phoneme}`. Two spellings of one sound share it
   * (U and Ó, Ż and RZ, H and CH), so the parent records it once.
   */
  phoneme: string;
  vowel: boolean;
  /** G10: stretchable ("mmm") - vowels and M L S W Z F R N J H. E4 plays the phoneme only then. */
  continuant: boolean;
  level: LevelId;
  step: StepId;
  /**
   * E1 "Mmm jak miś": a word that starts with this letter, or one that only contains it when no word
   * starts with it (Ń: KOŃ); null when there is none.
   */
  cueWord: WordId | null;
}

/**
 * The small shape of a letter: an item of its own with the same sound (G12), so its box, its gate and
 * its look-alikes (b, d, p) are its own.
 */
export interface SmallLetterDef {
  id: SmallId;
  /** Lowercase, e.g. "a". */
  glyph: string;
  /** The capital, which gives the sound and the cue words. */
  letter: LetterId;
  level: LevelId;
  step: StepId;
}

export interface SyllableDef {
  id: SyllableId;
  /** Displayed text, e.g. "MA", "KOT". */
  text: string;
  /** toGraphemes(text). */
  graphemes: readonly string[];
  /** Open: ends in a vowel. */
  kind: 'open' | 'closed';
  /**
   * What slides together in E4, left to right: MA = M + A, KOT = KO + T, KRO = K + RO, PIE = PI + E,
   * SI = S + I, SIE = SI + E. The two always join into the text: what the child slides stays as it is.
   */
  blend: readonly [ItemId, ItemId];
  level: LevelId;
  step: StepId;
}

/**
 * A syllable that stands only inside words (the DYL of KROKODYL): an E6 tile and an E7 hint. The
 * child sees it and hears its generated file, but it is no item of the program: never asked for,
 * never recorded by the parent, never in the way of the gate.
 */
export interface LooseSyllableDef {
  id: SyllableId;
  text: string;
  /** toGraphemes(text). */
  graphemes: readonly string[];
  /** The last step the child needs to read it: a word with it waits until this step is complete. */
  after: StepId;
  /** Only in words of the parent, who records it (G30). */
  own?: true;
}

/** A tile of a reading word: a syllable, or a letter's item (G11: the O of O-KO, the T of KO + T). */
export type WordPart = SyllableId | LetterId;

export interface WordDef {
  id: WordId;
  /** Uppercase NFC text; displayed only when role is "reading". */
  text: string;
  /** G3: "cue" = heard + picture only (E0, E1, E3), never displayed; "reading" = displayed, validated. */
  role: 'cue' | 'reading';
  /**
   * Reading words: what the child joins in E6 and hears as the E7 hint, written by hand (G11): the
   * syllables, or the two parts of a one-syllable word (KO + T, SMO + K). Joins back to `text`. Cue
   * words: [].
   */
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
  /** Set on a word the parent added (G30), see personalWords.ts. */
  own?: OwnWord;
}

/** What a word of the parent has that the program's words do not. */
export interface OwnWord {
  /** A name keeps its capital among small letters: „Zosia”. */
  name: boolean;
  /** The steps after which the child can read its syllables that no step teaches. */
  waitsFor: readonly StepId[];
}

/** A word as it stands in a sentence: RYBA is RYBĘ in KOT JE RYBĘ. */
export interface SentenceWord {
  /** Uppercase NFC, without the full stop. */
  text: string;
  /** What the hint says: the same reading word, the same syllable (MA), or a file of its own. */
  audio: WordAudioKey | SyllableAudioKey | FormAudioKey;
}

/**
 * A short sentence that the child reads and finds among pictures (SPEC §6, level 8). It is no step of
 * the program: it comes along with it, once the child has mastered the words it is about.
 */
export interface SentenceDef {
  id: SentenceId;
  /** Uppercase NFC with a full stop: "KOT JE RYBĘ." */
  text: string;
  words: readonly SentenceWord[];
  /** The reading words whose pictures show it: who, and with what ("TO JEST KOT.": only who). */
  scene: readonly WordId[];
  /** Every step that teaches something of its spelling. It waits until they are all complete. */
  steps: readonly StepId[];
}

/** E0 side-path item: one phoneme heard at the start of its cue words. */
export interface PhonemeDef {
  id: PhonemeId;
  phoneme: string;
  cueWords: readonly WordId[];
}

/**
 * One entry of introductionSequence (G7, D5): a letter alone (the first vowels), a letter with
 * syllables, only syllables built from known letters, or small letters.
 */
export interface StepDef {
  id: StepId;
  level: LevelId;
  /** The letter introduced by E1; null for a step of syllables or small letters. */
  letter: LetterId | null;
  /** Syllables in introduction order; [] for a letter alone. */
  syllables: readonly SyllableId[];
  /** Small letters in introduction order; [] in every other step. */
  small: readonly SmallId[];
  /**
   * Spelling that the syllables themselves teach, known from the first of them on: a soft group that
   * is no letter (NI: KO-NIE) or a rule (SOFT_I: PIES). Mostly [].
   */
  teaches: readonly string[];
}

export interface Content {
  levelOrder: readonly LevelId[];
  letters: readonly LetterDef[];
  smallLetters: readonly SmallLetterDef[];
  syllables: readonly SyllableDef[];
  /** Syllables seen only inside words; `syllables` are the ones the program teaches. */
  looseSyllables: readonly LooseSyllableDef[];
  words: readonly WordDef[];
  /** In the order in which the child meets them: the easiest first. */
  sentences: readonly SentenceDef[];
  /** E0 side path (level 0). */
  phonemes: readonly PhonemeDef[];
  /** introductionSequence: the engine always takes the first incomplete step. */
  steps: readonly StepDef[];
  /** G12 graphemes that look alike: C/G, O/Ó, SZ/S; small letters too: b/d. See ContentIndex.similar. */
  visualPairs: readonly (readonly [string, string])[];
  /** Phonemes that a child easily mixes up by ear: ś/sz, ć/cz. See ContentIndex.similar. */
  soundPairs: readonly (readonly [string, string])[];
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
  smallLetters: ReadonlyMap<SmallId, SmallLetterDef>;
  syllables: ReadonlyMap<SyllableId, SyllableDef>;
  words: ReadonlyMap<WordId, WordDef>;
  sentences: ReadonlyMap<SentenceId, SentenceDef>;
  phonemes: ReadonlyMap<PhonemeId, PhonemeDef>;
  steps: ReadonlyMap<StepId, StepDef>;
  /** Position of each step in content.steps. */
  stepOrder: ReadonlyMap<StepId, number>;
  /** E3 cue candidates per letter: words whose firstSound is the letter's phoneme and text starts with its glyph. */
  e3CueWords: ReadonlyMap<LetterId, readonly WordId[]>;
  /** Every syllable a tile can show: taught or loose. */
  tiles: ReadonlyMap<SyllableId, Pick<SyllableDef, 'text' | 'graphemes'>>;
  /**
   * Audio key of every tile. Syllables that sound the same share the key of the one taught first
   * (GÓ is heard as GU), so the parent records a sound once. RZYN and ŻYN, which only words of the
   * parent have, do not: when one of these words is deleted, the other keeps its recording.
   */
  syllableAudio: ReadonlyMap<SyllableId, SyllableAudioKey>;
  /**
   * G7, 13.4: everything the child must have met before a reading word is shown, the latest first: its
   * letters, its taught parts, the taught syllable that is the whole word (KOT), and for a loose part
   * the whole step it waits for. The words that wait for the latest step come first. No entry: something
   * in it is never taught.
   */
  wordNeeds: ReadonlyMap<WordId, readonly (LetterId | SyllableId)[]>;
  /** The letters and syllables of SentenceDef.steps, the latest first; its words are mastered apart. */
  sentenceNeeds: ReadonlyMap<SentenceId, readonly (LetterId | SyllableId)[]>;
  /**
   * visualPairs and soundPairs in both directions: grapheme -> graphemes easily taken for it. They,
   * and syllables that differ only by them, are no distractors for each other until both are
   * mastered (G12), and good ones afterwards. Capitals and small letters have their own pairs.
   */
  similar: ReadonlyMap<string, ReadonlySet<string>>;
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
