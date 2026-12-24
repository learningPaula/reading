import { phonemeOf, soundsOf } from './graphemes';
import type {
  Content,
  ContentIndex,
  ItemId,
  ItemKind,
  LetterId,
  LevelId,
  SentenceId,
  SyllableAudioKey,
  SyllableId,
  WordDef,
  WordId,
} from './types';

/** Program levels in teaching order. Compare levels with levelIndex(), never as strings. */
export const LEVEL_ORDER: readonly LevelId[] = [
  ...(['0', '1', '2', '2b', '3', '3b', '4', '5'] as const),
  ...(['5b', '5c', '5d', '5e'] as const),
  ...(['6', '6b', '6c', '6d', '6e'] as const),
  ...(['7', '7b', '7c', '7d'] as const),
];

/**
 * The map (SPEC §3.2) is a sea with a land for each part of the program, so its islands stay big
 * enough: a land begins with the first step on one of these levels.
 */
export const LAND_LEVELS: readonly LevelId[] = ['1', '5b', '7'];

/** Position of a level in LEVEL_ORDER ("2b" comes after "2" and before "3"). */
export function levelIndex(level: LevelId): number {
  return LEVEL_ORDER.indexOf(level);
}

/** The land (its index in LAND_LEVELS) a level belongs to. */
export function landOf(level: LevelId): number {
  return LAND_LEVELS.filter((first) => levelIndex(first) <= levelIndex(level)).length - 1;
}

/** Kind of an item from its id prefix (`letter:`, `small:`, `syl:`, `word:`, `sent:`, `phon:`). */
export function itemKindOf(id: ItemId): ItemKind {
  if (id.startsWith('letter:')) return 'letter';
  if (id.startsWith('small:')) return 'small';
  if (id.startsWith('syl:')) return 'syllable';
  if (id.startsWith('word:')) return 'word';
  if (id.startsWith('sent:')) return 'sentence';
  if (id.startsWith('phon:')) return 'phoneme';
  throw new Error(`Unknown item id: ${id}`);
}

type Need = LetterId | SyllableId;

/** See ContentIndex.wordNeeds. */
function wordNeeds(content: Content): ReadonlyMap<WordId, readonly Need[]> {
  const letters = new Map(content.letters.map((letter) => [letter.glyph, letter.id]));
  const taught = new Set(content.steps.flatMap((step) => step.teaches));
  const loose = new Map(content.looseSyllables.map((syllable) => [syllable.id as Need, syllable]));
  const steps = new Map(content.steps.map((step) => [step.id, step]));
  const order = new Map<Need, number>();
  content.steps.forEach((step, position) => {
    for (const id of step.letter === null ? step.syllables : [step.letter, ...step.syllables]) {
      order.set(id, position);
    }
  });

  const syllables = new Map(content.syllables.map(({ text, id }) => [text, id]));
  const needsOf = (word: WordDef): Need[] | null => {
    const needs = new Set<Need>();
    const whole = syllables.get(word.text);
    if (whole !== undefined) needs.add(whole);
    for (const grapheme of word.graphemes) {
      const letter = letters.get(grapheme);
      if (letter !== undefined) needs.add(letter);
      else if (!taught.has(grapheme)) return null;
    }
    const waitsFor = new Set(word.own?.waitsFor);
    for (const part of word.parts) {
      const untaught = loose.get(part);
      if (untaught === undefined) needs.add(part);
      else if (word.own === undefined) waitsFor.add(untaught.after);
    }
    for (const id of waitsFor) {
      const step = steps.get(id);
      if (step === undefined) return null;
      if (step.letter !== null) needs.add(step.letter);
      for (const syllable of step.syllables) needs.add(syllable);
    }
    // the latest first: a word that cannot be shown yet is dropped at the first look
    return [...needs].sort((a, b) => (order.get(b) ?? 0) - (order.get(a) ?? 0));
  };
  const entries = content.words.flatMap((word): [WordId, readonly Need[]][] => {
    const needs = word.role === 'reading' ? needsOf(word) : null;
    return needs === null ? [] : [[word.id, needs]];
  });
  const last = ([, [need]]: (typeof entries)[number]) =>
    need === undefined ? -1 : (order.get(need) ?? -1);
  return new Map(entries.sort((a, b) => last(b) - last(a)));
}

/** See ContentIndex.sentenceNeeds. */
function sentenceNeeds(content: Content): ReadonlyMap<SentenceId, readonly Need[]> {
  const steps = [...content.steps].reverse();
  return new Map(
    content.sentences.map((sentence) => [
      sentence.id,
      steps
        .filter(({ id }) => sentence.steps.includes(id))
        .flatMap(({ letter, syllables }) => [...(letter === null ? [] : [letter]), ...syllables]),
    ]),
  );
}

/** See ContentIndex.syllableAudio. */
function syllableAudio(content: Content): ReadonlyMap<SyllableId, SyllableAudioKey> {
  const first = new Map<string, SyllableAudioKey>();
  return new Map(
    [...content.syllables, ...content.looseSyllables].map((syllable) => {
      const { id, text } = syllable;
      const sounds = soundsOf(text);
      const key = first.get(sounds) ?? id;
      if (!('own' in syllable)) first.set(sounds, key);
      return [id, key];
    }),
  );
}

/** See ContentIndex.similar. */
function similarGraphemes(content: Content): ReadonlyMap<string, ReadonlySet<string>> {
  const graphemes = [
    ...content.letters.map((letter) => letter.glyph),
    ...content.steps.flatMap((step) => step.teaches),
  ];
  const spellings = (phoneme: string) => graphemes.filter((g) => phonemeOf(g) === phoneme);
  const pairs = [
    ...content.visualPairs,
    ...content.soundPairs.flatMap(([a, b]) =>
      spellings(a).flatMap((one) => spellings(b).map((other) => [one, other] as const)),
    ),
  ];
  const similar = new Map<string, Set<string>>();
  for (const [a, b] of pairs) {
    similar.set(a, (similar.get(a) ?? new Set()).add(b));
    similar.set(b, (similar.get(b) ?? new Set()).add(a));
  }
  return similar;
}

/** Lookup tables built once from the content (pure; the content is not copied or changed). */
export function indexContent(content: Content): ContentIndex {
  const e3CueWords = new Map<LetterId, readonly WordId[]>(
    content.letters.map((letter) => [
      letter.id,
      content.words
        .filter((word) => word.firstSound === letter.phoneme && word.text.startsWith(letter.glyph))
        .map((word) => word.id),
    ]),
  );
  return {
    content,
    letters: new Map(content.letters.map((letter) => [letter.id, letter])),
    lettersByGlyph: new Map(content.letters.map((letter) => [letter.glyph, letter])),
    smallLetters: new Map(content.smallLetters.map((small) => [small.id, small])),
    syllables: new Map(content.syllables.map((syllable) => [syllable.id, syllable])),
    words: new Map(content.words.map((word) => [word.id, word])),
    sentences: new Map(content.sentences.map((sentence) => [sentence.id, sentence])),
    phonemes: new Map(content.phonemes.map((phoneme) => [phoneme.id, phoneme])),
    steps: new Map(content.steps.map((step) => [step.id, step])),
    stepOrder: new Map(content.steps.map((step, position) => [step.id, position])),
    e3CueWords,
    tiles: new Map(
      [...content.looseSyllables, ...content.syllables].map((syllable) => [syllable.id, syllable]),
    ),
    syllableAudio: syllableAudio(content),
    wordNeeds: wordNeeds(content),
    sentenceNeeds: sentenceNeeds(content),
    similar: similarGraphemes(content),
  };
}

const CAPITALS_ONLY = new WeakMap<ContentIndex, ContentIndex>();

/** The program without the steps of the small letters, for a parent who wants capitals only (Z5). */
export function capitalsOnly(index: ContentIndex): ContentIndex {
  const known = CAPITALS_ONLY.get(index);
  if (known !== undefined) return known;
  const { content } = index;
  const steps = content.steps.filter(({ small }) => small.length === 0);
  const capitals = indexContent({ ...content, smallLetters: [], steps });
  CAPITALS_ONLY.set(index, capitals);
  return capitals;
}
