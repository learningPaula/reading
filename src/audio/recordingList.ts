import type {
  Content,
  LetterDef,
  PhonemeAudioKey,
  StepId,
  SyllableAudioKey,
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
}

export interface SyllableGroup {
  step: StepId;
  /** The consonant introduced by the step; null for closed-syllable steps. */
  letter: string | null;
  entries: SyllableEntry[];
}

export interface RecordingList {
  phonemes: PhonemeEntry[];
  syllables: SyllableGroup[];
  /** Every key on the list, child's name first, in list order. */
  allKeys: RecordingKey[];
}

/**
 * What the parent records (SPEC §7.2): every phoneme and every syllable of the MVP program, in
 * the order the program introduces them, plus the child's name. Words are generated files.
 */
export function recordingList(content: Content): RecordingList {
  const letters = new Map(content.letters.map((letter) => [letter.id, letter]));
  const ordered: LetterDef[] = [];
  for (const step of content.steps) {
    const letter = step.letter === null ? undefined : letters.get(step.letter);
    if (letter !== undefined && !ordered.includes(letter)) ordered.push(letter);
  }
  for (const letter of content.letters) if (!ordered.includes(letter)) ordered.push(letter);

  const phonemes: PhonemeEntry[] = ordered.map((letter) => ({
    key: `ph:${letter.phoneme}`,
    label: letter.glyph,
    hint: letter.continuant ? 'stretch' : 'short',
  }));
  const seen = new Set<string>(phonemes.map((p) => p.key));
  for (const phoneme of content.phonemes) {
    const key: PhonemeAudioKey = `ph:${phoneme.phoneme}`;
    if (seen.has(key)) continue;
    seen.add(key);
    phonemes.push({ key, label: phoneme.phoneme.toUpperCase(), hint: 'short' });
  }

  const syllableText = new Map(content.syllables.map((s) => [s.id, s.text]));
  const syllables: SyllableGroup[] = content.steps
    .filter((step) => step.syllables.length > 0)
    .map((step) => ({
      step: step.id,
      letter: step.letter === null ? null : (letters.get(step.letter)?.glyph ?? null),
      entries: step.syllables.map((id) => ({ key: id, label: syllableText.get(id) ?? id })),
    }));

  return {
    phonemes,
    syllables,
    allKeys: [
      CHILD_NAME_KEY,
      ...phonemes.map((p) => p.key),
      ...syllables.flatMap((group) => group.entries.map((e) => e.key)),
    ],
  };
}
