import { asciiSlug, inSmall, soundAlike, withoutSoftI } from '../content/graphemes';
import { landOf } from '../content/index';
import { sameKind } from './eligibility';
import { isLetterId, isPhonemeId, isSmallId, isSyllableId, itemText } from './ids';
import { itemState } from './leitner';
import { availableWords, knowsSmall } from './program';
import { itemAudioKey } from './prompts';
import { shuffle } from './rng';
import type {
  ItemId,
  OptionRequest,
  PlanningView,
  Rng,
  SentenceDef,
  SyllableDef,
  TextCase,
  WordDef,
  WordId,
} from './types';

const NO_ITEMS: ReadonlySet<ItemId> = new Set<ItemId>();

/** Graphemes of a tile with text (a letter or a syllable). */
function graphemesOf(view: PlanningView, id: ItemId): readonly string[] {
  if (isSyllableId(id)) return view.index.tiles.get(id)?.graphemes ?? [];
  const text = isLetterId(id) || isSmallId(id) ? itemText(view.index, id) : null;
  return text === null ? [] : [text];
}

/** What the child masters to know a sign in small letters: ł has no item, but Ł and the small l do. */
function smallItemsOf({ index }: PlanningView, sign: string): ItemId[] {
  const own = `small:${inSmall(sign)}` as const;
  if (index.smallLetters.has(own)) return [own];
  const letter = index.lettersByGlyph.get(sign.toLocaleUpperCase('pl-PL'));
  const inside = [...asciiSlug(sign)].map((x): ItemId => `small:${x}`);
  return letter === undefined ? inside : [letter.id, ...inside];
}

/**
 * G12: signs easily taken for each other (C/G, O/Ó, Ś/SZ; b/d in small letters), and syllables that
 * differ only by such signs or by an I that only softens (PIE/PE). The result: what the child must
 * have mastered to see both tiles in one task; [] when something else sets them apart. BA and DA are
 * easy to tell apart, ba and da only for a child who has mastered the small b and d. Phonemes (E0)
 * have no sign.
 */
function lookAlikes(
  view: PlanningView,
  a: ItemId,
  b: ItemId,
  textCase: TextCase,
): readonly ItemId[] {
  const one = withoutSoftI(graphemesOf(view, a));
  const other = withoutSoftI(graphemesOf(view, b));
  if (a === b || one.length === 0 || one.length !== other.length) return [];
  const alike = (x: string, y: string): boolean => view.index.similar.get(x)?.has(y) === true;
  const small: ItemId[] = [];
  let inCapitals = true;
  for (const [i, sign] of one.entries()) {
    const match = other[i] ?? '';
    if (sign === match) continue;
    if (!alike(sign, match)) {
      if (textCase === 'upper' || !alike(inSmall(sign), inSmall(match))) return [];
      inCapitals = false;
    }
    if (textCase === 'lower') small.push(...smallItemsOf(view, sign), ...smallItemsOf(view, match));
  }
  return inCapitals ? [a, b, ...small] : small;
}

/** Two tiles that are said the same (Ó and U, RZA and ŻA): the child cannot tell which is meant. */
function saidAlike(view: PlanningView, a: ItemId, b: ItemId): boolean {
  const [one, other] = [a, b].map((id) => itemText(view.index, id)?.toLocaleUpperCase('pl-PL'));
  return one !== undefined && other !== undefined && soundAlike(one, other);
}

/** Similar items never appear together until both are mastered (G12). */
export function tooSimilar(view: PlanningView, a: ItemId, b: ItemId, textCase: TextCase): boolean {
  return lookAlikes(view, a, b, textCase).some(
    (id) => itemState(view.progress[id], view.params) !== 'mastered',
  );
}

/** Introduced in this session, or a syllable written with a small letter that was. */
function isNewHere({ index, newInSession }: PlanningView, id: ItemId, textCase: TextCase): boolean {
  if (newInSession.has(id)) return true;
  if (textCase === 'upper' || !isSyllableId(id)) return false;
  return [...asciiSlug(itemText(index, id) ?? '')].some((x) => newInSession.has(`small:${x}`));
}

/** The child can read the tile as the task writes it. */
function legible(view: PlanningView, id: ItemId, textCase: TextCase): boolean {
  return textCase === 'upper' || knowsSmall(view.progress, itemText(view.index, id) ?? '');
}

/** Syllables sharing the consonant or the vowel (the blend parts) are harder to tell apart. */
function sharesPart(a: SyllableDef, b: SyllableDef): boolean {
  return a.blend[0] === b.blend[0] || a.blend[1] === b.blend[1];
}

/**
 * Options for E0 / E2 / E3 / E5 and the E4 question, the target first; null when no valid
 * distractor exists (then the exercise is not planned, G8). Pool: introduced items of the
 * target's kind (E0: every recorded phoneme). No two options have the same text or sound, or are
 * similar before both are mastered (G12); at most one is new in this session, counting the target
 * (§4; E0 exempt: its options are sounds). Ranking: confused partners when preferConfused (§5.3),
 * then similar items (now the best exercise), then syllables sharing a part, then random.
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
  } else if (isSmallId(target)) {
    pool = index.content.smallLetters
      .map((s) => s.id)
      .filter((id) => view.progress[id] !== undefined);
  } else if (isSyllableId(target)) {
    pool = index.content.syllables.map((s) => s.id).filter((id) => view.progress[id] !== undefined);
  } else {
    return null;
  }
  const exempt = isPhonemeId(target);
  const isNew = (id: ItemId): boolean => isNewHere(view, id, req.textCase);
  const noNew = !exempt && (req.noNewOptions || isNew(target));
  pool = pool.filter(
    (id) =>
      id !== target &&
      !req.exclude.has(id) &&
      !(noNew && isNew(id)) &&
      (exempt || legible(view, id, req.textCase)),
  );
  const confused = req.preferConfused && !noNew ? view.confusions.get(target) : undefined;
  const targetSyllable = isSyllableId(target) ? index.syllables.get(target) : undefined;
  const score = (id: ItemId): number => {
    let s = rng.next();
    const count = confused?.get(id);
    if (count !== undefined) s += 10 + count;
    if (lookAlikes(view, target, id, req.textCase).length > 0) s += 2;
    const other = isSyllableId(id) ? index.syllables.get(id) : undefined;
    if (targetSyllable !== undefined && other !== undefined && sharesPart(targetSyllable, other)) {
      s += 1;
    }
    return s;
  };
  const ranked = pool.map((id) => ({ id, s: score(id) })).sort((x, y) => y.s - x.s);
  const out: ItemId[] = [target];
  let newUsed = noNew;
  const clash = (a: ItemId, b: ItemId): boolean =>
    saidAlike(view, a, b) || tooSimilar(view, a, b, req.textCase);
  for (const { id } of ranked) {
    if (out.length >= req.count) break;
    if (out.some((other) => clash(other, id))) continue;
    if (!exempt && isNew(id)) {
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
 * that is not new in this session, not excluded, and neither sounds nor looks like one of the word's parts;
 * syllables starting like one of them are preferred. None when the word's own parts already fill
 * e6MaxTiles.
 */
export function chooseExtraTile(
  word: WordId,
  view: PlanningView,
  rng: Rng,
  textCase: TextCase = 'upper',
  exclude: ReadonlySet<ItemId> = NO_ITEMS,
): ItemId | null {
  const progress = view.progress[word];
  const def = view.index.words.get(word);
  if (progress === undefined || def === undefined) return null;
  if (progress.box < view.params.words.e6ExtraTileFromBox) return null;
  if (def.parts.length >= view.params.words.e6MaxTiles) return null;
  const partStarts = new Set(def.parts.map((part) => graphemesOf(view, part)[0]));
  const pool = view.index.content.syllables.filter(
    (s) =>
      s.kind === 'open' &&
      view.progress[s.id] !== undefined &&
      !isNewHere(view, s.id, textCase) &&
      !exclude.has(s.id) &&
      legible(view, s.id, textCase) &&
      !def.parts.some(
        (part) => saidAlike(view, part, s.id) || tooSimilar(view, part, s.id, textCase),
      ),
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

/** Two words that can be answers side by side: other pictures and stems, no picture conflict (G14). */
function apart(view: PlanningView, a: WordDef, b: WordDef): boolean {
  return (
    a.id !== b.id &&
    a.image !== b.image &&
    a.stem !== b.stem &&
    sameKind(a, b) &&
    !pictureConflict(view, a.id, b.id)
  );
}

/** G13: how much two words begin alike: the same first part counts 2, the same first grapheme 1. */
function beginAlike(a: WordDef, b: WordDef): number {
  return (a.parts[0] === b.parts[0] ? 2 : 0) + (a.graphemes[0] === b.graphemes[0] ? 1 : 0);
}

/**
 * G13: the E7 picture distractors (options.e7 - 1 of them), or null when the word must skip E7
 * today. Candidates: available e7Eligible words with another picture and another stem than the
 * target and each other, no picture conflict (G14), not excluded, at most one of all options new in
 * this session (§4). Ranked by same first part (+2) and same first grapheme (+1). At least
 * words.e7MinMatchingDistractors of them must match, but only when another e7Eligible word matches
 * the target and comes no later than its land (one of the parent: when the child can read it already);
 * a target that no such word matches (DOM, JAJO, HIPOPOTAM, ...) takes the best non-matching ones
 * (G13: "gdzie to możliwe").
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
  const targetNew = view.newInSession.has(word) || view.progress[word] === undefined;
  const matchScore = (w: WordDef): number => beginAlike(w, target);
  const available = availableWords(view.index, view.progress, view.today, view.params);
  const candidates = available
    .map((id) => view.index.words.get(id))
    .filter(
      (w): w is WordDef =>
        w !== undefined && w.e7Eligible && !exclude.has(w.id) && apart(view, target, w),
    );
  const ranked = shuffle(candidates, rng).sort((a, b) => matchScore(b) - matchScore(a));
  const picked: WordDef[] = [];
  let newUsed = targetNew;
  for (const w of ranked) {
    if (picked.length === count) break;
    if (picked.some((p) => !apart(view, p, w))) continue;
    if (view.newInSession.has(w.id)) {
      if (newUsed) continue;
      newUsed = true;
    }
    picked.push(w);
  }
  if (picked.length < count) return null;
  const canMatch = view.index.content.words.some(
    (w) =>
      w.role === 'reading' &&
      w.e7Eligible &&
      // the program brings its words soon; a name of the parent may have to wait for months
      (w.own === undefined || available.includes(w.id)) &&
      landOf(w.level) <= landOf(target.level) &&
      apart(view, target, w) &&
      matchScore(w) > 0,
  );
  const required = canMatch ? view.params.words.e7MinMatchingDistractors : 0;
  if (picked.filter((w) => matchScore(w) > 0).length < required) return null;
  return picked.map((w) => w.id);
}

/** A picture that is not the one of the sentence; `item` is the word on it that does not belong. */
export interface WrongScene {
  item: ItemId;
  scene: readonly WordId[];
}

/**
 * E8: `count` (1 or 2) wrong pictures of a sentence, or null when there are not enough. Somebody else
 * has the thing, or the same one has another, or both are other. The two of a task are drawn evenly
 * from these three kinds: the right picture is then no more often than any other the one that shares
 * something with both, and only reading finds it. The others are words met before this session,
 * from the same place of other sentences, those that begin like the right one first (G13). A sentence
 * with one picture (TO JEST KOT.) has the distractors of E7.
 */
export function chooseScenes(
  sentence: SentenceDef,
  view: PlanningView,
  rng: Rng,
  count: 1 | 2,
  exclude: ReadonlySet<ItemId> = NO_ITEMS,
): WrongScene[] | null {
  const [who, what] = sentence.scene.flatMap((id) => view.index.words.get(id) ?? []);
  if (who === undefined) return null;
  if (what === undefined) {
    const others = chooseE7Distractors(who.id, view, rng, exclude);
    return others?.slice(0, count).map((id) => ({ item: id, scene: [id] })) ?? null;
  }
  const another = (place: 0 | 1, target: WordDef, taken: readonly WordDef[]) => {
    const ids = new Set(view.index.content.sentences.flatMap(({ scene }) => scene[place] ?? []));
    const words = [...ids]
      .filter((id) => view.progress[id] && !view.newInSession.has(id) && !exclude.has(id))
      .flatMap((id) => view.index.words.get(id) ?? [])
      .filter((w) => apart(view, target, w) && taken.every((t) => apart(view, t, w)));
    return shuffle(words, rng).sort((a, b) => beginAlike(b, target) - beginAlike(a, target))[0];
  };
  const other = another(0, who, [what]);
  const thing = another(1, what, other === undefined ? [who] : [who, other]);
  const somebodyElse = other && { item: other.id, scene: [other.id, what.id] };
  const somethingElse = thing && { item: thing.id, scene: [who.id, thing.id] };
  if (count === 1) {
    const [one] = shuffle([somebodyElse, somethingElse], rng).filter((s) => s !== undefined);
    return one === undefined ? null : [one];
  }
  if (somebodyElse === undefined || somethingElse === undefined) return null;
  const both = [somebodyElse.item, somethingElse.item] as const;
  switch (rng.int(3)) {
    case 0:
      return [somebodyElse, somethingElse];
    case 1:
      return [somebodyElse, { item: both[1], scene: both }];
    default:
      return [somethingElse, { item: both[0], scene: both }];
  }
}
