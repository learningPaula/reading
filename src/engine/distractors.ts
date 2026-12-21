import { isLetterId, isPhonemeId, isSyllableId, itemText } from './ids';
import { itemState } from './leitner';
import { availableWords } from './program';
import { itemAudioKey } from './prompts';
import { shuffle } from './rng';
import type {
  ItemId,
  OptionRequest,
  PlanningView,
  Rng,
  SyllableDef,
  WordDef,
  WordId,
} from './types';

const NO_ITEMS: ReadonlySet<ItemId> = new Set<ItemId>();

/** G12: C/G (content visualPairs) and syllables differing only by C/G look alike. */
function lookAlike(view: PlanningView, a: ItemId, b: ItemId): boolean {
  if (isLetterId(a) && isLetterId(b)) {
    return view.index.content.visualPairs.some(
      ([x, y]) => (x === a && y === b) || (x === b && y === a),
    );
  }
  if (isSyllableId(a) && isSyllableId(b)) {
    const ta = itemText(view.index, a);
    const tb = itemText(view.index, b);
    if (ta === null || tb === null || ta === tb) return false;
    return ta.replaceAll('C', 'G') === tb.replaceAll('C', 'G');
  }
  return false;
}

/** Look-alike items never appear together until both are mastered (G12). */
function visualConflict(view: PlanningView, a: ItemId, b: ItemId): boolean {
  if (!lookAlike(view, a, b)) return false;
  const mastered = (id: ItemId) => itemState(view.progress[id], view.params) === 'mastered';
  return !(mastered(a) && mastered(b));
}

/** First grapheme of a word part: the glyph of a letter, the first grapheme of a syllable. */
function firstGrapheme(view: PlanningView, part: ItemId): string | undefined {
  if (isLetterId(part)) return view.index.letters.get(part)?.glyph;
  if (isSyllableId(part)) return view.index.syllables.get(part)?.graphemes[0];
  return undefined;
}

/** Syllables sharing the consonant or the vowel (the blend parts) are harder to tell apart. */
function sharesPart(a: SyllableDef, b: SyllableDef): boolean {
  return a.blend[0] === b.blend[0] || a.blend[1] === b.blend[1];
}

/**
 * Options for E0 / E2 / E3 / E5 and the E4 question, the target first; null when no valid
 * distractor exists (then the exercise is not planned, G8). Pool: introduced items of the
 * target's kind (E0: every recorded phoneme). Never the same text, never look-alikes unless both
 * are mastered (G12), at most one item introduced today among all options counting the target
 * (§4; E0 exempt: its options are sounds). Ranking: confused partners when preferConfused
 * (§5.3), then syllables sharing a part, then random.
 */
export function chooseDistractors(
  req: OptionRequest,
  view: PlanningView,
  rng: Rng,
): ItemId[] | null {
  const { index } = view;
  const target = req.target;
  let pool: ItemId[];
  if (isPhonemeId(target)) {
    pool = index.content.phonemes
      .map((p) => p.id)
      .filter((id) => view.audio.isRecorded(itemAudioKey(id, index)));
  } else if (isLetterId(target)) {
    pool = index.content.letters.map((l) => l.id).filter((id) => view.progress[id] !== undefined);
  } else if (isSyllableId(target)) {
    pool = index.content.syllables.map((s) => s.id).filter((id) => view.progress[id] !== undefined);
  } else {
    return null;
  }
  const exempt = isPhonemeId(target);
  const noNew = !exempt && (req.noNewOptions || view.newToday.has(target));
  const targetText = itemText(index, target);
  pool = pool.filter(
    (id) =>
      id !== target &&
      !req.exclude.has(id) &&
      !(noNew && view.newToday.has(id)) &&
      (exempt || itemText(index, id) !== targetText) &&
      !visualConflict(view, target, id),
  );
  const confused = req.preferConfused && !noNew ? view.confusions.get(target) : undefined;
  const targetSyllable = isSyllableId(target) ? index.syllables.get(target) : undefined;
  const score = (id: ItemId): number => {
    let s = rng.next();
    const count = confused?.get(id);
    if (count !== undefined) s += 10 + count;
    const other = isSyllableId(id) ? index.syllables.get(id) : undefined;
    if (targetSyllable !== undefined && other !== undefined && sharesPart(targetSyllable, other)) {
      s += 1;
    }
    return s;
  };
  const ranked = pool.map((id) => ({ id, s: score(id) })).sort((x, y) => y.s - x.s);
  const out: ItemId[] = [target];
  let newUsed = noNew;
  for (const { id } of ranked) {
    if (out.length >= req.count) break;
    if (!exempt && view.newToday.has(id)) {
      if (newUsed) continue;
      newUsed = true;
    }
    out.push(id);
  }
  return out.length >= 2 ? out : null;
}

/**
 * G13: the target at a random position other than `blockedIndex` (the position of the last
 * session.maxSamePositionInRow correct answers, see blockedCorrectIndex), the other options
 * shuffled around it.
 */
export function placeCorrect<T>(
  target: T,
  others: readonly T[],
  blockedIndex: number | null,
  rng: Rng,
): { list: T[]; correctIndex: number } {
  const size = others.length + 1;
  const positions = Array.from({ length: size }, (_, i) => i).filter((i) => i !== blockedIndex);
  const correctIndex = positions[rng.int(positions.length)] ?? 0;
  const list = shuffle(others, rng);
  list.splice(correctIndex, 0, target);
  return { list, correctIndex };
}

/**
 * G29: the extra (wrong) E6 tile from word box e6ExtraTileFromBox on: an introduced open syllable
 * that is not new today, not one of the word's parts and not excluded; syllables starting like
 * one of the parts are preferred. None when the word's own parts already fill e6MaxTiles.
 */
export function chooseExtraTile(
  word: WordId,
  view: PlanningView,
  rng: Rng,
  exclude: ReadonlySet<ItemId> = NO_ITEMS,
): ItemId | null {
  const progress = view.progress[word];
  const def = view.index.words.get(word);
  if (progress === undefined || def === undefined) return null;
  if (progress.box < view.params.words.e6ExtraTileFromBox) return null;
  if (def.parts.length >= view.params.words.e6MaxTiles) return null;
  const partTexts = new Set(def.parts.map((p) => itemText(view.index, p)));
  const partStarts = new Set(def.parts.map((p) => firstGrapheme(view, p)));
  const pool = view.index.content.syllables.filter(
    (s) =>
      s.kind === 'open' &&
      view.progress[s.id] !== undefined &&
      !view.newToday.has(s.id) &&
      !exclude.has(s.id) &&
      !partTexts.has(s.text),
  );
  const similar = pool.filter((s) => partStarts.has(s.graphemes[0]));
  const list = similar.length > 0 ? similar : pool;
  if (list.length === 0) return null;
  return list[rng.int(list.length)]?.id ?? null;
}

/** G14: two words whose pictures could both answer either of them (content pictureConflicts). */
function pictureConflict(view: PlanningView, a: WordId, b: WordId): boolean {
  return view.index.content.pictureConflicts.some(
    ([x, y]) => (x === a && y === b) || (x === b && y === a),
  );
}

/**
 * G13: the E7 picture distractors (options.e7 - 1 of them), or null when the word must skip E7
 * today. Candidates: available e7Eligible words with another picture and another stem than the
 * target and each other, no picture conflict (G14), not excluded, at most one of all options
 * introduced today (§4). Ranked by same first part (+2) and same first grapheme (+1). At least
 * words.e7MinMatchingDistractors of them must match, but only when another e7Eligible word of the
 * curriculum matches the target; a target that no word matches (DOM, JAJO, HIPOPOTAM, ...) takes
 * the best non-matching ones (G13: "gdzie to możliwe").
 */
export function chooseE7Distractors(
  word: WordId,
  view: PlanningView,
  rng: Rng,
  exclude: ReadonlySet<ItemId> = NO_ITEMS,
): WordId[] | null {
  const target = view.index.words.get(word);
  if (target?.e7Eligible !== true) return null;
  const count = view.params.options.e7 - 1;
  const targetNew = view.newToday.has(word) || view.progress[word] === undefined;
  const apart = (a: WordDef, b: WordDef): boolean =>
    a.id !== b.id && a.image !== b.image && a.stem !== b.stem && !pictureConflict(view, a.id, b.id);
  const matchScore = (w: WordDef): number =>
    (w.parts[0] === target.parts[0] ? 2 : 0) + (w.graphemes[0] === target.graphemes[0] ? 1 : 0);
  const candidates = availableWords(view.index, view.progress, view.today, view.params)
    .map((id) => view.index.words.get(id))
    .filter(
      (w): w is WordDef =>
        w !== undefined && w.e7Eligible && !exclude.has(w.id) && apart(target, w),
    );
  const ranked = shuffle(candidates, rng).sort((a, b) => matchScore(b) - matchScore(a));
  const picked: WordDef[] = [];
  let newUsed = targetNew;
  for (const w of ranked) {
    if (picked.length === count) break;
    if (picked.some((p) => !apart(p, w))) continue;
    if (view.newToday.has(w.id)) {
      if (newUsed) continue;
      newUsed = true;
    }
    picked.push(w);
  }
  if (picked.length < count) return null;
  const canMatch = view.index.content.words.some(
    (w) => w.role === 'reading' && w.e7Eligible && apart(target, w) && matchScore(w) > 0,
  );
  const required = canMatch ? view.params.words.e7MinMatchingDistractors : 0;
  if (picked.filter((w) => matchScore(w) > 0).length < required) return null;
  return picked.map((w) => w.id);
}
