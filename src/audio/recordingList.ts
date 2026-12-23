import { SOFT_I } from '../content/graphemes';
import { LAND_LEVELS, indexContent, levelIndex } from '../content/index';
import type {
  Content,
  LetterDef,
  PhonemeAudioKey,
  StepDef,
  StepId,
  SyllableAudioKey,
  SyllableId,
} from '../content/types';
import type { RecordingKey } from '../storage/types';

/** The child's name, recorded by the parent only (G30): never TTS, never in the repository. */
export const CHILD_NAME_KEY: RecordingKey = 'rec:child_name';

/** Keys the parent can record; phrases and words always come from the generated files. */
export function isRecordable(key: RecordingKey): boolean {
  return /^(ph|syl|rec):/.test(key);
}

export interface PhonemeEntry {
  key: PhonemeAudioKey;
  /** Uppercase glyph, for the parent's eyes only. */
  label: string;
  /** SPEC §7.2: vowels and continuants stretched for about 1 s, stops short and without "y". */
  hint: 'stretch' | 'short';
}

export interface SyllableEntry {
  key: SyllableAudioKey;
  label: string;
  /** Its first word: how to say ZĘ or CIA is clearer from ZĘBY and BABCIA. Null without one. */
  word: string | null;
}

export interface SyllableGroup {
  step: StepId;
  /** What the syllables have in common: a letter or a soft group (NI), or their kind. */
  title: { letter: string } | 'closed' | 'cluster' | 'softI';
  entries: SyllableEntry[];
}

/** What to record for one land of the adventure map: the later ones can wait for months. */
export interface RecordingPart {
  phonemes: PhonemeEntry[];
  syllables: SyllableGroup[];
  keys: RecordingKey[];
}

export interface RecordingList {
  /** One per land (LAND_LEVELS); the child's name belongs to the first. */
  parts: RecordingPart[];
  /** Every key on the list, child's name first, in list order. */
  allKeys: RecordingKey[];
}

/**
 * What the parent records (SPEC §7.2): every phoneme and every syllable the program teaches, in the
 * order it introduces them, plus the child's name. Words, and the loose syllables inside them, are
 * generated files. Two spellings of one sound (Ż and RZ, GU and GÓ) are one recording, listed under
 * the one that comes first.
 */
export function recordingList(content: Content): RecordingList {
  const letters = new Map(content.letters.map((letter) => [letter.id, letter]));
  const syllables = new Map(content.syllables.map((syllable) => [syllable.id, syllable]));
  const { syllableAudio } = indexContent(content);
  /** What is on the list already: the second spelling of a sound needs no second recording. */
  const listed = new Set<RecordingKey>();
  const once = <T extends { key: RecordingKey }>(entry: T): T[] => {
    if (listed.has(entry.key)) return [];
    listed.add(entry.key);
    return [entry];
  };

  const phonemeOf = ({ phoneme, glyph, continuant }: LetterDef): PhonemeEntry[] =>
    once({ key: `ph:${phoneme}`, label: glyph, hint: continuant ? 'stretch' : 'short' });
  const wordOf = (id: SyllableId): string | null =>
    content.words.find(
      ({ role, parts }) => role === 'reading' && parts.length > 1 && parts.includes(id),
    )?.text ?? null;
  const entriesOf = (step: StepDef): SyllableEntry[] =>
    step.syllables.flatMap((id) =>
      once({
        key: syllableAudio.get(id) ?? id,
        label: syllables.get(id)?.text ?? id,
        word: wordOf(id),
      }),
    );
  const titleOf = (step: StepDef): SyllableGroup['title'] => {
    const glyph = step.letter === null ? undefined : letters.get(step.letter)?.glyph;
    if (glyph !== undefined) return { letter: glyph };
    const [spelling] = step.teaches;
    if (spelling !== undefined) return spelling === SOFT_I ? 'softI' : { letter: spelling };
    const [first] = step.syllables;
    return first !== undefined && syllables.get(first)?.kind === 'open' ? 'cluster' : 'closed';
  };

  const parts = LAND_LEVELS.flatMap((from, land): RecordingPart[] => {
    const next = LAND_LEVELS[land + 1];
    const steps = content.steps.filter(
      ({ level }) =>
        levelIndex(level) >= levelIndex(from) &&
        (next === undefined || levelIndex(level) < levelIndex(next)),
    );
    const sounds = steps.flatMap(({ letter }) => {
      const def = letter === null ? undefined : letters.get(letter);
      return def === undefined ? [] : phonemeOf(def);
    });
    const groups = steps
      .map((step) => ({ step: step.id, title: titleOf(step), entries: entriesOf(step) }))
      .filter((group) => group.entries.length > 0);
    const keys = [
      ...sounds.map((p) => p.key),
      ...groups.flatMap((group) => group.entries.map((e) => e.key)),
    ];
    return keys.length === 0 ? [] : [{ phonemes: sounds, syllables: groups, keys }];
  });
  parts[0]?.keys.unshift(CHILD_NAME_KEY);
  return { parts, allKeys: parts.flatMap((part) => part.keys) };
}
