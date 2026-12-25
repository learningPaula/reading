// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent, levelIndex } from '../../src/content/index';
import { exercisesFor } from '../../src/engine/eligibility';
import { createRng } from '../../src/engine/rng';
import { buildTask } from '../../src/engine/taskBuilder';
import type {
  AudioAvailability,
  AudioKey,
  BuildRequest,
  ExerciseId,
  ItemId,
  LetterId,
  LevelId,
  PlanningView,
  Task,
} from '../../src/engine/types';
import {
  CONTENT,
  INDEX,
  LATER_CONTENT,
  LATER_INDEX,
  L_FAMILY,
  M_FAMILY,
  PARAMS,
  VOWEL_IDS,
  allAudio,
  audioWithout,
  deepFreeze,
  item,
  masteredItem,
  progressOf,
  viewOf,
} from './fixtures';

function req(
  target: ItemId,
  exercise: ExerciseId,
  overrides: Partial<BuildRequest> = {},
): BuildRequest {
  return {
    item: target,
    exercise,
    source: 'review',
    index: 4,
    sessionId: 's1',
    scheduled: true,
    isNew: false,
    introduces: null,
    step: null,
    optionCount: null,
    blockedCorrectIndex: null,
    exclude: new Set(),
    ...overrides,
  };
}

const build = (r: BuildRequest, view: PlanningView, seed = 1): Task | null =>
  buildTask(r, view, createRng(seed));

/** Vowels, M, L, T and their syllables learned long ago (box 2); every reading word is available. */
const LEARNED: readonly ItemId[] = [
  ...VOWEL_IDS,
  'letter:m',
  'letter:l',
  'letter:t',
  ...M_FAMILY,
  ...L_FAMILY,
  'syl:ta',
  'syl:to',
  'syl:ty',
];
const learnedView = (overrides: Partial<PlanningView> = {}): PlanningView =>
  viewOf(deepFreeze(progressOf(...LEARNED.map((id) => item(id, { box: 2 })))), overrides);

function choice(task: Task | null): { items: ItemId[]; correct: ItemId | undefined } {
  if (task === null || !('options' in task)) throw new Error('not a choice task');
  return {
    items: task.options.map((o) => o.item),
    correct: task.options[task.correctIndex]?.item,
  };
}

describe('buildTask: common fields', () => {
  it('fills the task base from the request', () => {
    const task = build(
      req('letter:m', 'E2_FIND_LETTER', { source: 'consolidate', step: 'step:m', index: 7 }),
      learnedView(),
    );
    expect(task).toMatchObject({
      id: 's1#7',
      index: 7,
      exercise: 'E2_FIND_LETTER',
      target: 'letter:m',
      graded: true,
      isNew: false,
      introduces: null,
      step: 'step:m',
      scheduled: true,
      source: 'consolidate',
    });
  });

  it('returns null for an unknown item or an item of the wrong kind', () => {
    expect(build(req('letter:q', 'E2_FIND_LETTER'), learnedView())).toBeNull();
    expect(build(req('syl:ma', 'E2_FIND_LETTER'), learnedView())).toBeNull();
    expect(build(req('letter:m', 'E5_FIND_SYLLABLE'), learnedView())).toBeNull();
    expect(build(req('letter:m', 'E4_BLEND'), learnedView())).toBeNull();
  });
});

describe('buildTask: E1', () => {
  it('introduces a letter with its cue word: 3 touches, ungraded, the glyph on screen', () => {
    const task = build(
      req('letter:m', 'E1_INTRO_LETTER', { source: 'new', isNew: true, introduces: 'letter:m' }),
      viewOf({}),
    );
    expect(task).toMatchObject({
      exercise: 'E1_INTRO_LETTER',
      graded: false,
      letter: 'letter:m',
      glyph: 'M',
      cueWord: 'word:mis',
      image: 'IMG_MIS',
      touches: 3,
      prompt: ['phr:to_jest_literka', 'ph:m', 'phr:jak', 'word:mis'],
      display: ['M'],
    });
  });

  it('leaves out "jak" and the cue word when the cue has no audio, and for Y', () => {
    const noCue = build(
      req('letter:m', 'E1_INTRO_LETTER', { isNew: true, introduces: 'letter:m' }),
      viewOf({}, { audio: audioWithout('word:mis') }),
    );
    expect(noCue).toMatchObject({
      cueWord: null,
      image: null,
      prompt: ['phr:to_jest_literka', 'ph:m'],
    });
    const y = build(req('letter:y', 'E1_INTRO_LETTER', { introduces: 'letter:y' }), viewOf({}));
    expect(y).toMatchObject({ cueWord: null, prompt: ['phr:to_jest_literka', 'ph:y'] });
  });

  it('says „jak w słowie” when the key word has the sound inside (Ń in KOŃ), if it can', () => {
    const letters = CONTENT.letters.map((l) =>
      l.id === 'letter:m' ? { ...l, cueWord: 'word:lama' as const } : l,
    );
    const index = indexContent({ ...CONTENT, letters });
    const intro = (audio: AudioAvailability) =>
      build(
        req('letter:m', 'E1_INTRO_LETTER', { introduces: 'letter:m' }),
        viewOf({}, { index, audio }),
      );
    expect(intro(allAudio)).toMatchObject({
      cueWord: 'word:lama',
      prompt: ['phr:to_jest_literka', 'ph:m', 'phr:jak_w_slowie', 'word:lama'],
    });
    expect(intro(audioWithout('phr:jak_w_slowie'))).toMatchObject({
      cueWord: null,
      prompt: ['phr:to_jest_literka', 'ph:m'],
    });
  });

  it('is not built without the parent recording of the phoneme (G9)', () => {
    const view = viewOf({}, { audio: audioWithout('ph:m') });
    expect(build(req('letter:m', 'E1_INTRO_LETTER'), view)).toBeNull();
  });
});

describe('buildTask: E2, E3, E5', () => {
  it('E2 asks "Gdzie jest" + the phoneme and shows the option glyphs', () => {
    const task = build(req('letter:m', 'E2_FIND_LETTER'), learnedView());
    if (task?.exercise !== 'E2_FIND_LETTER') throw new Error('no E2');
    expect(task.prompt).toEqual(['phr:gdzie_jest', 'ph:m']);
    expect(task.options).toHaveLength(3); // learning item (box 2): 3 options
    expect(choice(task).correct).toBe('letter:m');
    expect(task.display).toEqual(task.options.map((o) => o.text));
    expect(task.requiredAudio).toEqual([
      { key: 'phr:gdzie_jest', recordedOnly: false },
      { key: 'ph:m', recordedOnly: true },
    ]);
  });

  it('E3 names a cue word with a picture and asks for its first letter', () => {
    const task = build(req('letter:l', 'E3_FIRST_LETTER'), learnedView());
    if (task?.exercise !== 'E3_FIRST_LETTER') throw new Error('no E3');
    expect(['word:lama', 'word:lamy', 'word:lot', 'word:lis', 'word:lew']).toContain(task.cueWord);
    const thisIs = task.cueWord === 'word:lamy' ? 'phr:to_sa' : 'phr:to_jest';
    expect(task.prompt).toEqual([thisIs, task.cueWord, 'phr:na_jaka_literke_zaczyna_sie_to_slowo']);
    expect(task.image).toBe(INDEX.words.get(task.cueWord)?.image);
    expect(choice(task).correct).toBe('letter:l');
    expect(task.requiredAudio).toContainEqual({ key: 'ph:l', recordedOnly: true });
  });

  it('E3 never offers the first letter of the word next to its digraph: CZAPKA does begin with C', () => {
    const all = [...LATER_CONTENT.letters, ...LATER_CONTENT.syllables].map(({ id }) => id);
    const view = viewOf(progressOf(...all.map((id) => masteredItem(id))), { index: LATER_INDEX });
    const options = (target: LetterId, exercise: ExerciseId) =>
      new Set(
        Array.from({ length: 40 }, (_, seed) => {
          const task = buildTask(req(target, exercise), view, createRng(seed + 1));
          return task === null ? [] : choice(task).items;
        }).flat(),
      );
    expect(options('letter:cz', 'E3_FIRST_LETTER')).toContain('letter:cz');
    expect(options('letter:cz', 'E3_FIRST_LETTER')).not.toContain('letter:c');
    // by ear they are two sounds, and CYTRYNA does not begin with CZ
    expect(options('letter:cz', 'E2_FIND_LETTER')).toContain('letter:c');
    expect(options('letter:c', 'E3_FIRST_LETTER')).toContain('letter:cz');
  });

  it('E3 is not built when no cue word of the letter has audio', () => {
    const view = learnedView({
      audio: audioWithout('word:lama', 'word:lamy', 'word:lot', 'word:lis', 'word:lew'),
    });
    expect(build(req('letter:l', 'E3_FIRST_LETTER'), view)).toBeNull();
  });

  it('E5 asks for a syllable among syllables', () => {
    const task = build(req('syl:mo', 'E5_FIND_SYLLABLE'), learnedView());
    if (task?.exercise !== 'E5_FIND_SYLLABLE') throw new Error('no E5');
    expect(task.prompt).toEqual(['phr:gdzie_jest', 'syl:mo']);
    expect(choice(task).items.every((id) => id.startsWith('syl:'))).toBe(true);
    expect(choice(task).correct).toBe('syl:mo');
  });

  it('uses 2 options for a new item and the override for easy tasks', () => {
    const view = learnedView();
    const fresh = build(req('letter:m', 'E2_FIND_LETTER', { isNew: true }), view);
    expect(choice(fresh).items).toHaveLength(2);
    const easy = build(
      req('letter:m', 'E2_FIND_LETTER', { source: 'ending', optionCount: 2 }),
      view,
    );
    expect(choice(easy).items).toHaveLength(2);
  });

  it('uses 4 options for a high-box item, from box mastery.minBox on', () => {
    for (const box of [3, 4] as const) {
      const view = learnedView({
        progress: progressOf(
          ...LEARNED.map((id) => item(id, { box: id === 'letter:m' ? box : 2 })),
        ),
      });
      expect(choice(build(req('letter:m', 'E2_FIND_LETTER'), view)).items).toHaveLength(4);
    }
  });

  it('is not built without a valid distractor', () => {
    const view = viewOf(progressOf(item('letter:a')));
    expect(build(req('letter:a', 'E2_FIND_LETTER'), view)).toBeNull();
  });

  it('never puts the correct answer at the blocked position (G13)', () => {
    const view = learnedView();
    for (let seed = 1; seed <= 200; seed++) {
      for (const blocked of [0, 1, 2]) {
        const task = build(
          req('letter:m', 'E2_FIND_LETTER', { blockedCorrectIndex: blocked }),
          view,
          seed,
        );
        if (task === null || !('correctIndex' in task)) throw new Error('no task');
        expect(task.correctIndex).not.toBe(blocked);
      }
    }
  });
});

describe('buildTask: E4', () => {
  it('slides a continuant: phoneme, phoneme, syllable (G10), then asks the question', () => {
    const task = build(req('syl:ma', 'E4_BLEND'), learnedView());
    if (task?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(task.parts.map((p) => p.text)).toEqual(['M', 'A']);
    expect(task.demo).toEqual(['ph:m', 'ph:a', 'syl:ma']);
    expect(task.prompt).toEqual(['phr:polacz_literki']);
    expect(task.question?.prompt).toEqual(['phr:gdzie_jest', 'syl:ma']);
    expect(task.question?.options).toHaveLength(3);
    expect(task.graded).toBe(true);
    expect(task.requiredAudio).toContainEqual({ key: 'syl:ma', recordedOnly: true }); // M4
  });

  it('counts the E4 question options like every choice task (high 4, the override)', () => {
    const high = learnedView({
      progress: progressOf(...LEARNED.map((id) => item(id, { box: id === 'syl:ma' ? 4 : 2 }))),
    });
    const highTask = build(req('syl:ma', 'E4_BLEND'), high);
    if (highTask?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(highTask.question?.options).toHaveLength(4);
    const easy = build(
      req('syl:ma', 'E4_BLEND', { source: 'ending', optionCount: 2 }),
      learnedView(),
    );
    if (easy?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(easy.question?.options).toHaveLength(2);
  });

  it('slides a stop with the syllable only (G10)', () => {
    const task = build(req('syl:ta', 'E4_BLEND'), learnedView());
    if (task?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(task.demo).toEqual(['syl:ta']);
  });

  it('introduces a closed syllable from its open syllable and final letter (M5)', () => {
    const progress = progressOf(
      ...LEARNED.map((id) => item(id, { box: 2 })),
      item('syl:tam', { introducedAt: '2027-01-11' }),
    );
    const task = build(
      req('syl:lot', 'E4_BLEND', { source: 'new', isNew: true, introduces: 'syl:lot' }),
      viewOf(progress, { newInSession: new Set<ItemId>(['syl:tam']) }),
    );
    if (task?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(task.parts.map((p) => p.text)).toEqual(['LO', 'T']);
    expect(task.demo).toEqual(['syl:lo', 'syl:lot']);
    expect(task.question?.options.map((o) => o.item)).not.toContain('syl:tam');
  });

  it('is a demo only, ungraded, when an intro has no valid distractor', () => {
    const task = build(
      req('syl:ma', 'E4_BLEND', { source: 'new', isNew: true, introduces: 'syl:ma' }),
      viewOf(progressOf(...VOWEL_IDS.map((id) => item(id)), item('letter:m'))),
    );
    if (task?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(task.question).toBeNull();
    expect(task.graded).toBe(false);
    expect(task.display).toEqual(['M', 'A', 'MA']);
  });

  it('is not built for a review without a question', () => {
    const view = viewOf(progressOf(...VOWEL_IDS.map((id) => item(id)), item('syl:ma')));
    expect(build(req('syl:ma', 'E4_BLEND'), view)).toBeNull();
  });

  it('is not built without the recorded syllable (M4)', () => {
    const view = learnedView({
      audio: { has: () => true, isRecorded: (key: AudioKey) => key !== 'syl:ma' },
    });
    expect(build(req('syl:ma', 'E4_BLEND'), view)).toBeNull();
  });
});

describe('buildTask: E6', () => {
  it('gives MAMA two separate MA tiles and a solution that rebuilds the word', () => {
    const task = build(req('word:mama', 'E6_BUILD_WORD'), learnedView());
    if (task?.exercise !== 'E6_BUILD_WORD') throw new Error('no E6');
    expect(task.tiles.map((t) => t.text)).toEqual(['MA', 'MA']);
    expect(task.solution.map((i) => task.tiles[i]?.text).join('')).toBe('MAMA');
    expect(task.prompt).toEqual(['phr:to_jest', 'word:mama', 'phr:uloz_to_slowo']);
    expect(task.image).toBe('IMG_MAMA');
  });

  it('adds one extra tile from word box 2 (G29) and says "To są" for a plural', () => {
    const progress = progressOf(
      ...LEARNED.map((id) => item(id, { box: 2 })),
      item('word:motyle', { box: 2 }),
    );
    for (let seed = 1; seed <= 30; seed++) {
      const task = build(req('word:motyle', 'E6_BUILD_WORD'), viewOf(progress), seed);
      if (task?.exercise !== 'E6_BUILD_WORD') throw new Error('no E6');
      expect(task.tiles).toHaveLength(4);
      expect(task.solution.map((i) => task.tiles[i]?.text).join('')).toBe('MOTYLE');
      expect(task.prompt[0]).toBe('phr:to_sa');
      expect(task.tiles.every((t) => t.audio !== null)).toBe(true);
    }
  });

  it('never shows more than e6MaxTiles: no extra tile at the limit, no task above it', () => {
    const progress = progressOf(
      ...LEARNED.map((id) => item(id, { box: 2 })),
      item('word:motyle', { box: 2 }),
    );
    const limited = (e6MaxTiles: number) =>
      viewOf(progress, { params: { ...PARAMS, words: { ...PARAMS.words, e6MaxTiles } } });
    for (let seed = 1; seed <= 20; seed++) {
      const task = build(req('word:motyle', 'E6_BUILD_WORD'), limited(3), seed);
      if (task?.exercise !== 'E6_BUILD_WORD') throw new Error('no E6');
      expect(task.tiles.map((t) => t.text).sort()).toEqual(['LE', 'MO', 'TY']);
    }
    expect(build(req('word:motyle', 'E6_BUILD_WORD'), limited(2))).toBeNull();
  });

  it('uses the vowel letter as the tile of a one-letter part (G11: E-MU)', () => {
    const task = build(req('word:emu', 'E6_BUILD_WORD'), learnedView());
    if (task?.exercise !== 'E6_BUILD_WORD') throw new Error('no E6');
    expect(task.tiles.map((t) => t.item).sort()).toEqual(['letter:e', 'syl:mu']);
    expect(task.requiredAudio).toContainEqual({ key: 'ph:e', recordedOnly: true });
  });

  it('is not built for a one-part word or when a tile has no audio', () => {
    expect(build(req('word:lot', 'E6_BUILD_WORD'), learnedView())).toBeNull();
    const view = learnedView({ audio: audioWithout('syl:ma') });
    expect(build(req('word:mama', 'E6_BUILD_WORD'), view)).toBeNull();
  });
});

describe('buildTask: E7', () => {
  it('shows only the word, plays no word audio before the answer, offers 3 pictures', () => {
    const task = build(req('word:mata', 'E7_READ_MATCH'), learnedView());
    if (task?.exercise !== 'E7_READ_MATCH') throw new Error('no E7');
    expect(task.display).toEqual(['MATA']);
    expect(task.text).toBe('MATA');
    expect(task.prompt).toEqual(['phr:przeczytaj_i_pokaz_obrazek']);
    expect(task.prompt.some((k) => k.startsWith('word:'))).toBe(false);
    expect(task.options).toHaveLength(3);
    expect(task.options.every((o) => o.text === null && o.image !== null)).toBe(true);
    expect(choice(task).correct).toBe('word:mata');
    expect(task.hint).toEqual(['syl:ma', 'syl:ta']);
    expect(task.reward).toEqual(['word:mata']);
  });

  it('is not built when no G13 distractors exist', () => {
    const view = viewOf(progressOf(...VOWEL_IDS.map((id) => item(id)), item('syl:mu')));
    expect(build(req('word:emu', 'E7_READ_MATCH'), view)).toBeNull();
  });
});

describe('buildTask: the curriculum', () => {
  // the last level of each land: words of a later land are months away
  it.each(['5', '6e', '7d'] as const)(
    'at the end of level %s: a task for every word so far, E7 for every e7Eligible one',
    (level) => {
      const index = indexContent(curriculum);
      const sofar = <T extends { level: LevelId }>(all: readonly T[]) =>
        all.filter((def) => levelIndex(def.level) <= levelIndex(level));
      const words = sofar(curriculum.words).filter((w) => w.role === 'reading');
      const ids: ItemId[] = [
        ...sofar(curriculum.letters),
        ...sofar(curriculum.syllables),
        ...words,
      ].map(({ id }) => id);
      const view = viewOf(progressOf(...ids.map((id) => masteredItem(id))), { index });
      const violations = words.flatMap((w) => {
        const built = exercisesFor(w.id, view, 'review').filter(
          (exercise) => build(req(w.id, exercise), view) !== null,
        );
        if (built.length === 0) return [`${w.text}: no exercise`];
        return w.e7Eligible && !built.includes('E7_READ_MATCH') ? [`${w.text}: no E7`] : [];
      });
      expect(words.length).toBeGreaterThan(60);
      expect(violations).toEqual([]);
    },
  );
});

describe('buildTask: E0', () => {
  it('plays a cue word and offers recorded phoneme sounds, no text', () => {
    const task = build(req('phon:k', 'E0_FIRST_SOUND_PIC', { source: 'e0' }), viewOf({}));
    if (task?.exercise !== 'E0_FIRST_SOUND_PIC') throw new Error('no E0');
    expect(['word:kot', 'word:kura']).toContain(task.cueWord);
    expect(task.prompt).toEqual([
      'phr:posluchaj',
      task.cueWord,
      'phr:na_jaka_gloske_zaczyna_sie_to_slowo',
    ]);
    expect(task.display).toEqual([]);
    expect(task.options).toHaveLength(2);
    expect(task.options.every((o) => o.text === null && o.audio?.startsWith('ph:'))).toBe(true);
  });

  it('offers 3 sounds from box 2 on', () => {
    const view = viewOf(progressOf(item('phon:k', { box: 2 })));
    const task = build(req('phon:k', 'E0_FIRST_SOUND_PIC'), view);
    expect(choice(task).items).toHaveLength(3);
  });

  it('takes the number of sounds from e0.options (one place for every number)', () => {
    const params = { ...PARAMS, e0: { ...PARAMS.e0, options: { few: 3, many: 3 } } };
    const task = build(req('phon:k', 'E0_FIRST_SOUND_PIC'), viewOf({}, { params }));
    expect(choice(task).items).toHaveLength(3);
  });

  it('is not built without a recorded distractor sound', () => {
    const view = viewOf({}, { audio: audioWithout('ph:l', 'ph:m') });
    expect(build(req('phon:k', 'E0_FIRST_SOUND_PIC'), view)).toBeNull();
  });
});

describe('buildTask: audio (G9)', () => {
  it.each([
    ['letter:m', 'E2_FIND_LETTER', 'phr:gdzie_jest'],
    ['letter:m', 'E2_FIND_LETTER', 'ph:m'],
    ['syl:mo', 'E5_FIND_SYLLABLE', 'syl:mo'],
    ['word:mata', 'E7_READ_MATCH', 'phr:przeczytaj_i_pokaz_obrazek'],
    ['word:mata', 'E7_READ_MATCH', 'word:mata'],
  ] as const)('does not build %s %s without %s', (target, exercise, key) => {
    expect(build(req(target, exercise), learnedView({ audio: audioWithout(key) }))).toBeNull();
  });
});

describe('buildTask: determinism', () => {
  it('builds the same task from the same seed', () => {
    const r = req('letter:m', 'E3_FIRST_LETTER');
    expect(build(r, learnedView(), 9)).toEqual(build(r, learnedView(), 9));
  });
});
