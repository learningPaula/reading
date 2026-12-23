import {
  chooseDistractors,
  chooseE7Distractors,
  chooseExtraTile,
  placeCorrect,
} from './distractors';
import { isLetterId, isPhonemeId, isSyllableId, isWordId, itemExists, itemText } from './ids';
import {
  E4_PROMPT,
  E7_PROMPT,
  canPlay,
  e0Prompt,
  e1Prompt,
  e3Prompt,
  e4Demo,
  e6Prompt,
  findPrompt,
  isDigraph,
  itemAudioKey,
  requiredAudio,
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
  WordDef,
} from './types';

const EASY_SOURCES: ReadonlySet<TaskSource> = new Set(['warmup', 'easy', 'ending']);

/** A tile with the item's text (letters, syllables); sound only where the option must play it. */
function textOption(view: PlanningView, id: ItemId, audio: AudioKey | null = null): TaskOption {
  return { item: id, text: itemText(view.index, id), image: null, audio };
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
 * review E4 without a question, an E6 word with fewer than 2 parts or more than e6MaxTiles, no G13 distractors (E7), or
 * any required audio missing (G9: such a task is never planned).
 */
export function buildTask(req: BuildRequest, view: PlanningView, rng: Rng): Task | null {
  const { index, params } = view;
  const item = req.item;
  if (!itemExists(index, item)) return null;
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
  ) => chooseDistractors({ target: item, noNewOptions, count, preferConfused, exclude }, view, rng);

  let task: Task;
  switch (req.exercise) {
    case 'E1_INTRO_LETTER': {
      const letter = isLetterId(item) ? index.letters.get(item) : undefined;
      if (letter === undefined) return null;
      const cue = letter.cueWord === null ? undefined : index.words.get(letter.cueWord);
      const cueOk =
        cue !== undefined && e1Prompt(letter, cue, index).every((key) => view.audio.has(key));
      task = {
        ...base,
        exercise: 'E1_INTRO_LETTER',
        graded: false,
        letter: letter.id,
        glyph: letter.glyph,
        cueWord: cueOk ? cue.id : null,
        image: cueOk ? cue.image : null,
        touches: params.exercises.e1Touches,
        prompt: e1Prompt(letter, cueOk ? cue : null, index),
        display: [letter.glyph],
      };
      break;
    }
    case 'E2_FIND_LETTER':
    case 'E5_FIND_SYLLABLE': {
      const kindOk = req.exercise === 'E2_FIND_LETTER' ? isLetterId(item) : isSyllableId(item);
      if (!kindOk) return null;
      const ids = choose(req.isNew || easy, optionCount(req, view), !req.isNew && !easy);
      if (ids === null) return null;
      const { list, correctIndex } = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
      const options = list.map((id) => textOption(view, id));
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
      if (!isLetterId(item)) return null;
      const cue = playableCue(index.e3CueWords.get(item) ?? [], view, rng);
      if (cue === undefined) return null;
      // SZALIK does begin with the letter S: never an answer that is right and marked wrong
      const alsoRight = index.content.letters.filter(
        (letter) => letter.id !== item && cue.text.startsWith(letter.glyph),
      );
      const exclude = new Set([...req.exclude, ...alsoRight.map((letter) => letter.id)]);
      const ids = choose(req.isNew, optionCount(req, view), !req.isNew, exclude);
      if (ids === null) return null;
      const { list, correctIndex } = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
      const options = list.map((id) => textOption(view, id));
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
        textOption(view, syllable.blend[0]),
        textOption(view, syllable.blend[1]),
      ];
      const ids = choose(req.isNew, optionCount(req, view), false);
      let question: E4Question | null = null;
      if (ids !== null) {
        const placed = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
        question = {
          prompt: findPrompt(itemAudioKey(syllable.id, index)),
          options: placed.list.map((id) => textOption(view, id)),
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
        demo: e4Demo(syllable, index),
        question,
        prompt: [...E4_PROMPT],
        display: [
          parts[0].text ?? '',
          parts[1].text ?? '',
          ...(question === null ? [syllable.text] : question.options.map((o) => o.text ?? '')),
        ],
      };
      break;
    }
    case 'E6_BUILD_WORD': {
      const word = isWordId(item) ? index.words.get(item) : undefined;
      if (word === undefined || word.parts.length < 2) return null;
      if (word.parts.length > params.words.e6MaxTiles) return null;
      const extra = chooseExtraTile(word.id, view, rng, req.exclude);
      const tileIds: ItemId[] = extra === null ? [...word.parts] : [...word.parts, extra];
      const order = shuffle(
        tileIds.map((_, i) => i),
        rng,
      );
      const tiles = order.map((i) => {
        const id = tileIds[i] ?? item;
        return textOption(view, id, itemAudioKey(id, index));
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
        text: word.text,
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
        display: [word.text],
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
