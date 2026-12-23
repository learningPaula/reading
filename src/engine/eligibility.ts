import { strokesOf } from '../content/strokes';
import { isLetterId, isPhonemeId, isSentenceId, isSmallId, isSyllableId, itemText } from './ids';
import { availableWords } from './program';
import type {
  ContentIndex,
  ExerciseId,
  ItemId,
  LetterId,
  PlanningView,
  SmallId,
  TaskSource,
  WordDef,
  WordId,
} from './types';

/** Warm-up, easy and ending tasks: E2 / E5 only (SPEC §5.1: success first, easy end). */
const EASY_SOURCES: ReadonlySet<TaskSource> = new Set(['warmup', 'easy', 'ending']);

/** G4: number of distinct pictures that can stand next to this word's: of available e7Eligible words. */
export function e7PictureCount(view: PlanningView, { own }: Pick<WordDef, 'own'> = {}): number {
  const pictures = new Set<string>();
  for (const id of availableWords(view.index, view.progress, view.today, view.params)) {
    const word = view.index.words.get(id);
    if (word?.e7Eligible === true && sameKind(word, { own })) pictures.add(word.image);
  }
  return pictures.size;
}

/** Photos of the parent's words stand only next to each other: among drawings one would be the answer. */
export function sameKind(a: Pick<WordDef, 'own'>, b: Pick<WordDef, 'own'>): boolean {
  return (a.own === undefined) === (b.own === undefined);
}

/** E3 words of a letter; a small letter has those of its capital. */
export function cueWordsOf(index: ContentIndex, id: LetterId | SmallId): readonly WordId[] {
  const letter = isSmallId(id) ? index.smallLetters.get(id)?.letter : id;
  return letter === undefined ? [] : (index.e3CueWords.get(letter) ?? []);
}

/** E9: a single letter, capital or small. SZ is written as S and Z, which the child knows. */
export function canBeWritten(index: ContentIndex, id: ItemId): boolean {
  return (isLetterId(id) || isSmallId(id)) && strokesOf(itemText(index, id) ?? '') !== null;
}

/**
 * G4 / G8 / G16: exercises that can target an introduced item now, best first. Intros do not
 * come through here (E1 for a letter, E4 for a syllable). Whether a task can really be built
 * (distractors, pictures, audio) is decided by buildTask.
 */
export function exercisesFor(item: ItemId, view: PlanningView, purpose: TaskSource): ExerciseId[] {
  const progress = view.progress[item];
  const easy = EASY_SOURCES.has(purpose);
  if (purpose === 'trace') return canBeWritten(view.index, item) ? ['E9_TRACE_LETTER'] : [];
  if (isPhonemeId(item)) return view.e0Done ? [] : ['E0_FIRST_SOUND_PIC'];
  if (isLetterId(item) || isSmallId(item)) {
    const e3 = !easy && cueWordsOf(view.index, item).some((cue) => view.audio.has(cue));
    return e3 ? ['E2_FIND_LETTER', 'E3_FIRST_LETTER'] : ['E2_FIND_LETTER'];
  }
  if (isSyllableId(item)) {
    const e4 = progress !== undefined && progress.box <= 1 && !easy && purpose !== 'new';
    return e4 ? ['E5_FIND_SYLLABLE', 'E4_BLEND'] : ['E5_FIND_SYLLABLE'];
  }
  if (isSentenceId(item)) return easy ? [] : ['E8_READ_SENTENCE'];
  const word = view.index.words.get(item);
  if (word === undefined || word.role !== 'reading' || easy) return [];
  // E6 introduces every word it can show; the others (one part, or too many tiles) start with E7
  const buildable = word.parts.length >= 2 && word.parts.length <= view.params.words.e6MaxTiles;
  const seenBefore = progress !== undefined && progress.introducedAt < view.today;
  const e7 =
    word.e7Eligible &&
    (seenBefore || !buildable) &&
    e7PictureCount(view, word) >= view.params.words.e7MinWords;
  const out: ExerciseId[] = [];
  const preferE7 = progress !== undefined && progress.box >= view.params.words.e7PreferredFromBox;
  if (e7 && preferE7) out.push('E7_READ_MATCH');
  if (buildable) out.push('E6_BUILD_WORD');
  if (e7 && !out.includes('E7_READ_MATCH')) out.push('E7_READ_MATCH');
  return out;
}
