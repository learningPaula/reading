import { SOFT_I } from '../content/graphemes';
import { indexContent } from '../content/index';
import type {
  Content,
  LetterDef,
  PhonemeAudioKey,
  StepDef,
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
  /** Uppercase glyph, for the parent's eyes only; every spelling of the sound („Ż, RZ”). */
  label: string;
  /** SPEC §7.2: vowels and continuants stretched for about 1 s, stops short and without "y". */
  hint: 'stretch' | 'short';
}

export interface SyllableEntry {
  key: SyllableAudioKey;
  /** Every spelling of the sound („GU, GÓ”). */
  label: string;
}

export interface SyllableGroup {
  step: StepId;
  /** What the syllables have in common: a letter or a soft group (NI), or their kind. */
  title: { letter: string } | 'closed' | 'cluster' | 'softI';
  entries: SyllableEntry[];
}

export interface RecordingList {
  phonemes: PhonemeEntry[];
  syllables: SyllableGroup[];
  /** Every key on the list, child's name first, in list order. */
  allKeys: RecordingKey[];
}

/**
 * What the parent records (SPEC §7.2): every phoneme and every syllable the program teaches, in the
 * order it introduces them, plus the child's name. Words, and the loose syllables inside them, are
 * generated files. Two spellings of one sound (Ż and RZ, GU and GÓ) are one recording.
 */
export function recordingList(content: Content): RecordingList {
  const letters = new Map(content.letters.map((letter) => [letter.id, letter]));
  const ordered: LetterDef[] = [];
  for (const step of content.steps) {
    const letter = step.letter === null ? undefined : letters.get(step.letter);
    if (letter !== undefined && !ordered.includes(letter)) ordered.push(letter);
  }
  for (const letter of content.letters) if (!ordered.includes(letter)) ordered.push(letter);

  const byKey = new Map<PhonemeAudioKey, PhonemeEntry>();
  for (const letter of ordered) {
    const key: PhonemeAudioKey = `ph:${letter.phoneme}`;
    const known = byKey.get(key);
    if (known !== undefined) known.label += `, ${letter.glyph}`;
    else {
      byKey.set(key, { key, label: letter.glyph, hint: letter.continuant ? 'stretch' : 'short' });
    }
  }
  for (const { phoneme } of content.phonemes) {
    const key: PhonemeAudioKey = `ph:${phoneme}`;
    if (!byKey.has(key)) byKey.set(key, { key, label: phoneme.toUpperCase(), hint: 'short' });
  }
  const phonemes = [...byKey.values()];

  const defs = new Map(content.syllables.map((s) => [s.id, s]));
  const titleOf = (step: StepDef): SyllableGroup['title'] => {
    const glyph = step.letter === null ? undefined : letters.get(step.letter)?.glyph;
    if (glyph !== undefined) return { letter: glyph };
    const [spelling] = step.teaches;
    if (spelling !== undefined) return spelling === SOFT_I ? 'softI' : { letter: spelling };
    const [first] = step.syllables;
    return first !== undefined && defs.get(first)?.kind === 'open' ? 'cluster' : 'closed';
  };
  const { syllableAudio } = indexContent(content);
  const said = new Map<SyllableAudioKey, SyllableEntry>();
  const entriesOf = (step: StepDef): SyllableEntry[] =>
    step.syllables.flatMap((id) => {
      const key = syllableAudio.get(id) ?? id;
      const label = defs.get(id)?.text ?? id;
      const known = said.get(key);
      if (known !== undefined) {
        known.label += `, ${label}`;
        return [];
      }
      const entry = { key, label };
      said.set(key, entry);
      return [entry];
    });
  const syllables: SyllableGroup[] = content.steps
    .map((step) => ({ step: step.id, title: titleOf(step), entries: entriesOf(step) }))
    .filter((group) => group.entries.length > 0);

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
