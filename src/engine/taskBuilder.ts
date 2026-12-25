import { asciiSlug, inSentenceCase, inSmall } from '../content/graphemes';
import { strokesOf } from '../content/strokes';
import {
  chooseDistractors,
  chooseE7Distractors,
  chooseExtraTile,
  chooseScenes,
  placeCorrect,
  tooSimilar,
} from './distractors';
import { cueWordsOf } from './eligibility';
import {
  isLetterId,
  isPhonemeId,
  isSentenceId,
  isSmallId,
  isSyllableId,
  isWordId,
  itemExists,
  itemText,
  smallOf,
} from './ids';
import { progressRecords } from './leitner';
import { knowsSmall } from './program';
import {
  E4_PROMPT,
  E7_PROMPT,
  canPlay,
  capitalOf,
  e0Prompt,
  e1Prompt,
  e3Prompt,
  e4Demo,
  e6Prompt,
  e9Prompt,
  findPrompt,
  isDigraph,
  itemAudioKey,
  requiredAudio,
  smallPrompt,
} from './prompts';
import { pickOne, shuffle } from './rng';
import type {
  AudioKey,
  BuildRequest,
  E4Question,
  ItemId,
  PlanningView,
  Rng,
  Task,
  TaskBase,
  TaskOption,
  TaskSource,
  TextCase,
  WordDef,
  WordId,
} from './types';

const EASY_SOURCES: ReadonlySet<TaskSource> = new Set(['warmup', 'easy', 'ending']);

/**
 * Z5: how a task about this item is written, the best first. Small letters as soon as the child knows
 * every shape of the text (with 'both' not every time), so the change comes word by word; capitals
 * also when a task in small letters cannot be built yet. `letter:m` stands for the capital M, which has
 * a small shape of its own; Ł and SZ have none, so they follow the texts. A sentence waits a day for
 * every new sign (words.delayDays), and so for every small shape.
 */
function textCases(item: ItemId, view: PlanningView, rng: Rng): readonly TextCase[] {
  if (isSmallId(item)) return ['lower'];
  const { index, letterCase, params, progress, today } = view;
  const text = itemText(index, item);
  if (letterCase === 'upper' || text === null) return ['upper'];
  if (isLetterId(item) && smallOf(index, item) !== undefined) return ['upper'];
  if (!knowsSmall(progress, text)) return ['upper'];
  const cameToday = (x: string): boolean => {
    const small = progress[`small:${x}`];
    return small?.introducedBy === 'engine' && small.introducedAt === today;
  };
  if (isSentenceId(item) && [...asciiSlug(text)].some(cameToday)) return ['upper'];
  return letterCase === 'both' && rng.next() < params.both.capitals
    ? ['upper']
    : ['lower', 'upper'];
}

/** A text of the content as this task writes it. */
const written = (text: string, textCase: TextCase): string =>
  textCase === 'lower' ? inSmall(text) : text;

/** The same for a word, or for its first tile: a name keeps its capital („Zosia”, „Zo”). */
const writtenWord = (word: WordDef, text: string, textCase: TextCase): string =>
  textCase === 'lower' && word.own?.name === true ? inSentenceCase(text) : written(text, textCase);

/** A tile with the item's text (letters, syllables); sound only where the option must play it. */
function textOption(
  view: PlanningView,
  id: ItemId,
  textCase: TextCase,
  audio: AudioKey | null = null,
): TaskOption {
  const text = itemText(view.index, id);
  return { item: id, text: text === null ? null : written(text, textCase), image: null, audio };
}

/** Options including the target: new 2, learning 3, high (box >= mastery.minBox) 4, or the override. */
function optionCount(req: BuildRequest, view: PlanningView): number {
  if (req.optionCount !== null) return req.optionCount;
  if (req.isNew) return view.params.options.newItem;
  const box = view.progress[req.item]?.box ?? 0;
  return box >= view.params.mastery.minBox
    ? view.params.options.high
    : view.params.options.learning;
}

/** E3 / E0 cue: a word with a picture whose audio is available. */
function playableCue(ids: readonly ItemId[], view: PlanningView, rng: Rng): WordDef | undefined {
  const cues = ids
    .filter(isWordId)
    .filter((id) => view.audio.has(id))
    .map((id) => view.index.words.get(id))
    .filter((w): w is WordDef => w !== undefined);
  return pickOne(cues, rng);
}

/**
 * Builds one task, or returns null when it cannot be played as specified: unknown target or a
 * target of the wrong kind, no valid distractor (E0/E2/E3/E5), no cue word with audio (E0/E3), a
 * review E4 without a question, an E6 word with fewer than 2 parts or more than e6MaxTiles, no G13
 * distractors (E7) or no wrong pictures (E8), or any required audio missing (G9: such a task is never
 * planned).
 */
export function buildTask(req: BuildRequest, view: PlanningView, rng: Rng): Task | null {
  if (!itemExists(view.index, req.item)) return null;
  for (const textCase of textCases(req.item, view, rng)) {
    const task = buildIn(textCase, req, view, rng);
    if (task !== null) return task;
  }
  return null;
}

function buildIn(textCase: TextCase, req: BuildRequest, view: PlanningView, rng: Rng): Task | null {
  const { index, params } = view;
  const item = req.item;
  const easy = EASY_SOURCES.has(req.source);
  const base: Omit<TaskBase, 'exercise'> = {
    id: `${req.sessionId}#${req.index}`,
    index: req.index,
    target: item,
    graded: true,
    isNew: req.isNew,
    introduces: req.introduces,
    step: req.step,
    scheduled: req.scheduled,
    source: req.source,
    prompt: [],
    requiredAudio: [],
    display: [],
  };
  const choose = (
    noNewOptions: boolean,
    count: number,
    preferConfused: boolean,
    exclude: ReadonlySet<ItemId> = req.exclude,
  ) =>
    chooseDistractors(
      { target: item, textCase, noNewOptions, count, preferConfused, exclude },
      view,
      rng,
    );

  let task: Task;
  switch (req.exercise) {
    case 'E1_INTRO_LETTER': {
      const small = isSmallId(item) ? index.smallLetters.get(item) : undefined;
      if (small !== undefined) {
        const capital = capitalOf(small, index);
        task = {
          ...base,
          exercise: 'E1_INTRO_LETTER',
          graded: false,
          letter: capital.id,
          glyph: capital.glyph,
          small: small.glyph,
          cueWord: null,
          image: null,
          touches: params.exercises.e1Touches,
          prompt: smallPrompt(small, index),
          display: [capital.glyph, small.glyph],
        };
        break;
      }
      const letter = isLetterId(item) ? index.letters.get(item) : undefined;
      if (letter === undefined) return null;
      // Ł comes with its small shape at once: „Ł ł”. The card is shown once, so „both” does not toss.
      const comesWithSmall =
        view.letterCase !== 'upper' &&
        smallOf(index, letter.id) === undefined &&
        knowsSmall(view.progress, letter.glyph);
      const pair = comesWithSmall ? inSmall(letter.glyph) : null;
      const cue = letter.cueWord === null ? undefined : index.words.get(letter.cueWord);
      const cueOk =
        cue !== undefined && e1Prompt(letter, cue, index).every((key) => view.audio.has(key));
      task = {
        ...base,
        exercise: 'E1_INTRO_LETTER',
        graded: false,
        letter: letter.id,
        glyph: letter.glyph,
        small: pair,
        cueWord: cueOk ? cue.id : null,
        image: cueOk ? cue.image : null,
        touches: params.exercises.e1Touches,
        prompt: e1Prompt(letter, cueOk ? cue : null, index),
        display: pair === null ? [letter.glyph] : [letter.glyph, pair],
      };
      break;
    }
    case 'E2_FIND_LETTER':
    case 'E5_FIND_SYLLABLE': {
      const isLetter = isLetterId(item) || isSmallId(item);
      if (req.exercise === 'E2_FIND_LETTER' ? !isLetter : !isSyllableId(item)) return null;
      const ids = choose(req.isNew || easy, optionCount(req, view), !req.isNew && !easy);
      if (ids === null) return null;
      const { list, correctIndex } = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
      const options = list.map((id) => textOption(view, id, textCase));
      task = {
        ...base,
        exercise: req.exercise,
        options,
        correctIndex,
        prompt: findPrompt(itemAudioKey(item, index)),
        display: options.map((o) => o.text ?? ''),
      };
      break;
    }
    case 'E3_FIRST_LETTER': {
      if (!isLetterId(item) && !isSmallId(item)) return null;
      const cues = req.cue === undefined ? cueWordsOf(index, item) : [req.cue];
      const cue = playableCue(cues, view, rng);
      if (cue === undefined) return null;
      // SZALIK does begin with the letter S: never an answer that is right and marked wrong
      const alsoRight = index.content.letters.filter(
        (letter) => letter.id !== item && cue.text.startsWith(letter.glyph),
      );
      const exclude = new Set([...req.exclude, ...alsoRight.map((letter) => letter.id)]);
      const ids = choose(req.isNew, optionCount(req, view), !req.isNew, exclude);
      if (ids === null) return null;
      const { list, correctIndex } = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
      const options = list.map((id) => textOption(view, id, textCase));
      const knowsDigraph = index.content.letters.some(
        (letter) => isDigraph(letter) && view.progress[letter.id] !== undefined,
      );
      task = {
        ...base,
        exercise: 'E3_FIRST_LETTER',
        cueWord: cue.id,
        image: cue.image,
        options,
        correctIndex,
        prompt: e3Prompt(cue, knowsDigraph),
        display: options.map((o) => o.text ?? ''),
      };
      break;
    }
    case 'E4_BLEND': {
      const syllable = isSyllableId(item) ? index.syllables.get(item) : undefined;
      if (syllable === undefined) return null;
      const parts: [TaskOption, TaskOption] = [
        textOption(view, syllable.blend[0], textCase),
        textOption(view, syllable.blend[1], textCase),
      ];
      const text = written(syllable.text, textCase);
      const ids = choose(req.isNew, optionCount(req, view), false);
      let question: E4Question | null = null;
      if (ids !== null) {
        const placed = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
        question = {
          prompt: findPrompt(itemAudioKey(syllable.id, index)),
          options: placed.list.map((id) => textOption(view, id, textCase)),
          correctIndex: placed.correctIndex,
        };
      }
      // an intro may be a demo only; a review E4 must ask the question
      if (question === null && req.introduces === null) return null;
      task = {
        ...base,
        exercise: 'E4_BLEND',
        graded: question !== null,
        parts,
        text,
        demo: e4Demo(syllable, index),
        question,
        prompt: [...E4_PROMPT],
        display: [
          parts[0].text ?? '',
          parts[1].text ?? '',
          ...(question === null ? [text] : question.options.map((o) => o.text ?? '')),
        ],
      };
      break;
    }
    case 'E6_BUILD_WORD': {
      const word = isWordId(item) ? index.words.get(item) : undefined;
      if (word === undefined || word.parts.length < 2) return null;
      if (word.parts.length > params.words.e6MaxTiles) return null;
      // „ja” next to „jo”: until the child has mastered a and o, the word is built in capitals; and so
      // is MIMI, whose tiles „Mi” and „mi” would be the same answer
      const [first, ...others] = word.parts;
      const alike = word.parts.some((part, i) =>
        word.parts.slice(0, i).some((other) => tooSimilar(view, part, other, textCase)),
      );
      const twoCases = word.own?.name === true && others.some((part) => part === first);
      if (textCase === 'lower' && (alike || twoCases)) return null;
      const extra = chooseExtraTile(word.id, view, rng, textCase, req.exclude);
      const tileIds: ItemId[] = extra === null ? [...word.parts] : [...word.parts, extra];
      const order = shuffle(
        tileIds.map((_, i) => i),
        rng,
      );
      const tiles = order.map((i) => {
        const id = tileIds[i] ?? item;
        const tile = textOption(view, id, textCase, itemAudioKey(id, index));
        const text = itemText(index, id);
        return i > 0 || text === null ? tile : { ...tile, text: writtenWord(word, text, textCase) };
      });
      task = {
        ...base,
        exercise: 'E6_BUILD_WORD',
        image: word.image,
        tiles,
        solution: word.parts.map((_, slot) => order.indexOf(slot)),
        prompt: e6Prompt(word),
        display: tiles.map((t) => t.text ?? ''),
      };
      break;
    }
    case 'E7_READ_MATCH': {
      const word = isWordId(item) ? index.words.get(item) : undefined;
      if (word === undefined) return null;
      const distractors = chooseE7Distractors(word.id, view, rng, req.exclude);
      if (distractors === null) return null;
      const { list, correctIndex } = placeCorrect(
        word.id,
        distractors,
        req.blockedCorrectIndex,
        rng,
      );
      task = {
        ...base,
        exercise: 'E7_READ_MATCH',
        text: writtenWord(word, word.text, textCase),
        options: list.map((id) => ({
          item: id,
          text: null,
          image: index.words.get(id)?.image ?? null,
          audio: null,
        })),
        correctIndex,
        hint: word.parts.map((part) => itemAudioKey(part, index)),
        reward: [word.id],
        prompt: [...E7_PROMPT],
        display: [writtenWord(word, word.text, textCase)],
      };
      break;
    }
    case 'E8_READ_SENTENCE': {
      const sentence = isSentenceId(item) ? index.sentences.get(item) : undefined;
      if (sentence === undefined) return null;
      const { easyStart, options } = params.sentences;
      const read = progressRecords(view.progress).filter((p) => p.kind === 'sentence').length;
      const count = read < easyStart || options === 2 ? 1 : 2;
      const wrong = chooseScenes(sentence, view, rng, count, req.exclude);
      if (wrong === null) return null;
      const scenes = new Map<ItemId, readonly WordId[]>([
        [item, sentence.scene],
        ...wrong.map(({ item: id, scene }): [ItemId, readonly WordId[]] => [id, scene]),
      ]);
      const { list, correctIndex } = placeCorrect(
        item,
        wrong.map((scene) => scene.item),
        req.blockedCorrectIndex,
        rng,
      );
      const text = textCase === 'lower' ? inSentenceCase(sentence.text) : sentence.text;
      task = {
        ...base,
        exercise: 'E8_READ_SENTENCE',
        words: text.split(' '),
        options: list.map((id) => ({
          item: id,
          text: null,
          image: null,
          audio: null,
          scene: scenes.get(id) ?? [],
        })),
        correctIndex,
        hint: sentence.words.map((word) => word.audio),
        reward: [sentence.id],
        prompt: [...E7_PROMPT],
        display: [text],
      };
      break;
    }
    case 'E9_TRACE_LETTER': {
      if (!isLetterId(item) && !isSmallId(item)) return null;
      const glyph = written(itemText(index, item) ?? '', textCase);
      if (strokesOf(glyph) === null) return null;
      task = {
        ...base,
        exercise: 'E9_TRACE_LETTER',
        graded: false,
        glyph,
        prompt: e9Prompt(itemAudioKey(item, index)),
        display: [glyph],
      };
      break;
    }
    case 'E0_FIRST_SOUND_PIC': {
      const phoneme = isPhonemeId(item) ? index.phonemes.get(item) : undefined;
      if (phoneme === undefined) return null;
      const cue = playableCue(phoneme.cueWords, view, rng);
      if (cue === undefined) return null;
      const box = view.progress[item]?.box ?? 0;
      const { options, moreOptionsFromBox } = params.e0;
      const count = req.optionCount ?? (box >= moreOptionsFromBox ? options.many : options.few);
      const ids = choose(false, count, false);
      if (ids === null) return null;
      const { list, correctIndex } = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
      task = {
        ...base,
        exercise: 'E0_FIRST_SOUND_PIC',
        cueWord: cue.id,
        image: cue.image,
        options: list.map((id) => ({
          item: id,
          text: null,
          image: null,
          audio: itemAudioKey(id, index),
        })),
        correctIndex,
        prompt: e0Prompt(cue),
        display: [],
      };
      break;
    }
  }
  const needs = requiredAudio(task, index, params);
  if (!canPlay(needs, view.audio)) return null;
  return { ...task, requiredAudio: needs };
}
