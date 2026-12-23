// @vitest-environment node
// Small letters (Z5, G12): a shape of its own to learn, and texts that change to it one by one.
import { describe, expect, it } from 'vitest';
import { SOFT_I } from '../../src/content/graphemes';
import { capitalsOnly, indexContent } from '../../src/content/index';
import { adventureMap } from '../../src/engine/adventureMap';
import { smallOnSticker, unannounced } from '../../src/engine/album';
import { exercisesFor } from '../../src/engine/eligibility';
import {
  decideNewMaterial,
  evaluateGate,
  introducedGlyphs,
  programStatus,
  waitsForRecordings,
} from '../../src/engine/program';
import { progressReport } from '../../src/engine/progressReport';
import { createRng } from '../../src/engine/rng';
import { buildTask } from '../../src/engine/taskBuilder';
import type {
  BuildRequest,
  CheckpointInput,
  ExerciseId,
  ItemId,
  ItemProgress,
  LetterCase,
  PlanningView,
  Task,
} from '../../src/engine/types';
import { weeklyReport, whatIsNext } from '../../src/engine/weeklyReport';
import {
  PARAMS,
  SMALL_CONTENT,
  SMALL_INDEX as index,
  TODAY,
  YESTERDAY,
  allAudio,
  audioWithout,
  item,
  masteredItem,
  passingItem,
  progressOf,
  recentOf,
  sessionRecord,
  viewOf,
} from './fixtures';

/** Everything of levels 1-5, practised well enough for the gate; its words too. */
const BASE: readonly ItemId[] = SMALL_CONTENT.steps
  .filter(({ level }) => level < '5b')
  .flatMap(({ letter, syllables }) => [...(letter === null ? [] : [letter]), ...syllables]);
const WORDS: readonly ItemId[] = [...index.wordNeeds]
  .filter(([, needs]) => needs.every((need) => BASE.includes(need)))
  .map(([id]) => id);
/** Words in box 1: E6 shows no extra tile yet. */
const base = () => [
  ...BASE.map((id) => passingItem(id)),
  ...WORDS.map((id) => passingItem(id, { box: 1 })),
];
const small = (letters: string) => [...letters].map((x) => passingItem(`small:${x}`));

const viewWith = (letters: string, overrides: Partial<PlanningView> = {}): PlanningView =>
  viewOf(progressOf(...base(), ...small(letters)), { index, ...overrides });

function build(
  target: ItemId,
  exercise: ExerciseId,
  view: PlanningView,
  overrides: Partial<BuildRequest> = {},
  seed = 1,
): Task {
  const task = buildTask(
    {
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
    },
    view,
    createRng(seed),
  );
  if (task === null) throw new Error(`no ${exercise} for ${target}`);
  return task;
}

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const optionsOf = (task: Task): ItemId[] =>
  'options' in task ? task.options.map((option) => option.item) : [];

const checkpoint = (view: PlanningView, over: Partial<CheckpointInput> = {}): CheckpointInput => ({
  index: view.index,
  params: PARAMS,
  audio: view.audio,
  progress: view.progress,
  today: TODAY,
  kind: 'regular',
  length: 'normal',
  todaySessions: [],
  atTaskIndex: 8,
  answers: 6,
  correct: 6,
  slotsLeft: 10,
  ...over,
});

describe('the steps of the small letters', () => {
  it('come after level 5, three letters a day', () => {
    const { decision } = decideNewMaterial(checkpoint(viewWith('')));
    expect(decision).toEqual({
      kind: 'newStep',
      step: 'step:small-1',
      items: ['small:m', 'small:a', 'small:t'],
    });
    const short = decideNewMaterial(checkpoint(viewWith(''), { length: 'short' })).decision;
    expect(short).toMatchObject({ items: ['small:m', 'small:a'] });
  });

  it('go on with what is left of a step, then wait at the gate for its letters', () => {
    expect(decideNewMaterial(checkpoint(viewWith('m'))).decision).toMatchObject({
      kind: 'continueStep',
      items: ['small:a', 'small:t'],
    });
    const weak = progressOf(...base(), ...small('ma'), item('small:t', { gradedCount: 1 }));
    const view = viewOf(weak, { index });
    const gate = evaluateGate(index, weak, '5b', PARAMS).items;
    expect(gate.map(({ id, pass }) => `${id} ${String(pass)}`).sort()).toEqual([
      'small:a true',
      'small:m true',
      'small:t false',
    ]);
    expect(decideNewMaterial(checkpoint(view)).decision).toEqual({ kind: 'none', reason: 'gate' });
  });

  it('are the next step also of a child who is past level 5 already', () => {
    const later: ItemId[] = ['syl:glo', 'syl:tle', 'letter:ł', 'syl:ła', 'syl:mał'];
    const progress = progressOf(...base(), ...later.map((id) => item(id)));
    const status = programStatus(index, progress);
    expect(status.nextStep?.step.id).toBe('step:small-1');
    // the gate of level 5, not of level 6 that the child has just begun
    expect(status.currentLevel).toBe('5');
    expect(decideNewMaterial(checkpoint(viewOf(progress, { index }))).decision).toMatchObject({
      kind: 'newStep',
      step: 'step:small-1',
    });
  });

  it('skip a letter the parent marked as known, and do not start because of it (Z4)', () => {
    const known = passingItem('small:m', { introducedBy: 'parent' });
    const progress = progressOf(...base(), known);
    expect(programStatus(index, progress).continuation).toBe(false);
    expect(decideNewMaterial(checkpoint(viewOf(progress, { index }))).decision).toMatchObject({
      kind: 'newStep',
      items: ['small:a', 'small:t'],
    });
  });

  it('need only the recording that the capital has already', () => {
    const { progress } = viewWith('');
    expect(waitsForRecordings(index, progress, allAudio, PARAMS)).toBe(false);
    expect(waitsForRecordings(index, progress, audioWithout('ph:m'), PARAMS)).toBe(true);
    // a letter the gate waits for is not practised without its sound
    const stuck = progressOf(...base(), ...small('mt'), item('small:a'));
    expect(waitsForRecordings(index, stuck, audioWithout('ph:a'), PARAMS)).toBe(true);
  });

  it('are left out for a parent who wants capitals only', () => {
    const capitals = capitalsOnly(index);
    expect(capitalsOnly(index)).toBe(capitals);
    expect(capitals.content.smallLetters).toEqual([]);
    expect(capitals.content.steps).toHaveLength(index.content.steps.length - 4);
    const { progress } = viewWith('');
    expect(programStatus(capitals, progress).nextStep?.step.id).toBe('step:clusters');
  });
});

describe('what the child may see (13.4)', () => {
  it('knows "A" and "a" apart; ł and sz from their capitals and the small letters inside', () => {
    const letters: ItemId[] = ['letter:l', 'letter:ł', 'letter:c', 'letter:cz'];
    const glyphs = introducedGlyphs(
      index,
      progressOf(...[...letters, 'small:l' as const].map((id) => item(id))),
    );
    expect([...glyphs].sort()).toEqual(['C', 'CZ', 'L', 'l', 'Ł', 'ł'].sort());
  });

  it('writes a spelling that syllables teach in both cases, never the mark of the soft I', () => {
    const progress = progressOf(item('syl:ci'), item('syl:mia'), ...small('ci'));
    expect([...introducedGlyphs(index, progress)].sort()).toEqual(
      ['CI', 'c', 'ci', 'i', SOFT_I].sort(),
    );
  });
});

describe('E1: the small letter next to its capital', () => {
  it('shows „A a” and says "To jest mała literka" with the sound', () => {
    const task = build('small:a', 'E1_INTRO_LETTER', viewWith(''), { introduces: 'small:a' });
    expect(task).toMatchObject({
      target: 'small:a',
      letter: 'letter:a',
      glyph: 'A',
      small: 'a',
      graded: false,
      cueWord: null,
      display: ['A', 'a'],
      prompt: ['phr:to_jest_mala_literka', 'ph:a'],
    });
  });

  it('brings Ł with its small shape at once when the child knows the small l', () => {
    const first = (letters: string, letterCase: LetterCase = 'lower', seed = 1) =>
      build(
        'letter:ł',
        'E1_INTRO_LETTER',
        viewWith(letters, { letterCase }),
        { introduces: 'letter:ł' },
        seed,
      );
    expect(first('l')).toMatchObject({ glyph: 'Ł', small: 'ł', display: ['Ł', 'ł'] });
    expect(first('mat')).toMatchObject({ glyph: 'Ł', small: null, display: ['Ł'] });
    expect(first('l', 'upper')).toMatchObject({ small: null });
    // the card is shown once: „ł” must not come first in a question
    for (const seed of SEEDS) expect(first('l', 'both', seed)).toMatchObject({ small: 'ł' });
  });
});

describe('one task, one case (Z5)', () => {
  it('practises a small letter like a letter: found by its sound, among small letters', () => {
    const view = viewWith('mat');
    expect(exercisesFor('small:m', view, 'review')).toEqual(
      exercisesFor('letter:m', view, 'review'),
    );
    const find = build('small:m', 'E2_FIND_LETTER', view, { optionCount: 3 });
    expect(find.prompt).toEqual(['phr:gdzie_jest', 'ph:m']);
    expect([...find.display].sort()).toEqual(['a', 'm', 't']);
    const first = build('small:m', 'E3_FIRST_LETTER', view);
    expect(first.target).toBe('small:m');
    expect(index.e3CueWords.get('letter:m')).toContain('cueWord' in first ? first.cueWord : null);
    expect(first.display.every((text) => text === text.toLowerCase())).toBe(true);
  });

  it('keeps the capital M a capital: it is an item of its own', () => {
    const { display } = build('letter:m', 'E2_FIND_LETTER', viewWith('matloyguei' + 'c'));
    expect(display.every((text) => text === text.toUpperCase())).toBe(true);
  });

  it('writes a word in small letters as soon as the child knows them all, not before', () => {
    expect(build('word:mama', 'E6_BUILD_WORD', viewWith('m')).display).toEqual(['MA', 'MA']);
    const built = build('word:mama', 'E6_BUILD_WORD', viewWith('ma'));
    expect(built.display).toEqual(['ma', 'ma']);
    expect(build('word:lama', 'E7_READ_MATCH', viewWith('ma')).display).toEqual(['LAMA']);
    const read = build('word:lama', 'E7_READ_MATCH', viewWith('mal'));
    expect(read).toMatchObject({ text: 'lama', display: ['lama'] });
  });

  it('writes a syllable, its parts and the other answers alike', () => {
    const view = viewWith('mat');
    const slide = build('syl:ma', 'E4_BLEND', view);
    expect(slide).toMatchObject({ text: 'ma', parts: [{ text: 'm' }, { text: 'a' }] });
    expect(slide.display.every((text) => text === text.toLowerCase())).toBe(true);
    for (const seed of SEEDS) {
      const { display } = build('syl:ma', 'E5_FIND_SYLLABLE', view, { optionCount: 4 }, seed);
      // the only other syllable whose letters are known
      expect([...display].sort()).toEqual(['ma', 'ta', 'tam'].slice(0, display.length).sort());
    }
  });

  it('asks in capitals while no other answer can be written in small letters', () => {
    // MU is the only syllable of m and u
    const { display } = build('syl:mu', 'E5_FIND_SYLLABLE', viewWith('mu'));
    expect(display).toContain('MU');
    expect(display.every((text) => text === text.toUpperCase())).toBe(true);
  });

  it('stays with capitals when the parent wants so, and mixes the tasks in „both”', () => {
    const texts = (letterCase: 'upper' | 'both') =>
      new Set(
        SEEDS.map((seed) => {
          const view = viewWith('ma', { letterCase });
          return build('word:mama', 'E6_BUILD_WORD', view, {}, seed).display.join('');
        }),
      );
    expect(texts('upper')).toEqual(new Set(['MAMA']));
    expect(texts('both')).toEqual(new Set(['MAMA', 'mama']));
  });
});

describe('look-alikes in small letters (G12)', () => {
  it('never shows a and o together before both are mastered', () => {
    const together = (progress: PlanningView['progress']) =>
      SEEDS.some((seed) => {
        const view = viewOf(progress, { index });
        const task = build('small:a', 'E2_FIND_LETTER', view, { optionCount: 4 }, seed);
        return optionsOf(task).includes('small:o');
      });
    expect(together(progressOf(...base(), ...small('matloy')))).toBe(false);
    const mastered = [masteredItem('small:a'), masteredItem('small:o')];
    expect(together(progressOf(...base(), ...small('mtly'), ...mastered))).toBe(true);
  });

  it('nor ma and mo, though MA and MO are easy to tell apart', () => {
    const options = (letterCase: 'lower' | 'upper', ...more: ItemId[]) => {
      const progress = progressOf(
        ...base(),
        ...small('matloy'),
        ...more.map((id) => masteredItem(id)),
      );
      const view = viewOf(progress, { index, letterCase });
      return new Set(
        SEEDS.flatMap((seed) =>
          optionsOf(build('syl:ma', 'E5_FIND_SYLLABLE', view, { optionCount: 4 }, seed)),
        ),
      );
    };
    expect(options('lower')).not.toContain('syl:mo');
    expect(options('upper')).toContain('syl:mo');
    // the letters decide, not the syllables
    expect(options('lower', 'syl:ma', 'syl:mo')).not.toContain('syl:mo');
    expect(options('lower', 'small:a', 'small:o')).toContain('syl:mo');
  });

  it('nor ł and l for a child who has mastered Ł and L, but met the small l only now', () => {
    const withL = (...more: ItemProgress[]) => {
      const later = ['letter:l', 'letter:ł', 'letter:ó'] as const;
      const progress = progressOf(
        ...base().filter(({ id }) => id !== 'letter:l'),
        ...later.map((id) => masteredItem(id)),
        ...more,
      );
      const view = viewOf(progress, { index });
      return SEEDS.map((seed) => {
        const task = build('letter:ł', 'E2_FIND_LETTER', view, { optionCount: 2 }, seed);
        return [...task.display].sort().join(' ');
      });
    };
    expect(withL(...small('lo'))).not.toContain('l ł');
    expect(withL(...small('o'), masteredItem('small:l'))).toContain('l ł');
  });

  it('nor the tiles of one word: such a word is built in capitals until then', () => {
    const lama = index.words.get('word:lama');
    if (lama === undefined) throw new Error('no word');
    const lalo = { ...lama, id: 'word:lalo', text: 'LALO', parts: ['syl:la', 'syl:lo'] } as const;
    const withLalo = indexContent({ ...SMALL_CONTENT, words: [...SMALL_CONTENT.words, lalo] });
    const tiles = (...letters: ItemProgress[]) => {
      const progress = progressOf(...base(), item('word:lalo', { box: 1 }), ...letters);
      return build('word:lalo', 'E6_BUILD_WORD', viewOf(progress, { index: withLalo })).display;
    };
    expect(tiles(...small('lao'))).toEqual(['LA', 'LO']);
    const mastered = [masteredItem('small:a'), masteredItem('small:o')];
    expect(tiles(...small('l'), ...mastered)).toEqual(['la', 'lo']);
  });

  it('two letters met today never stand in two tiles of one task (§4)', () => {
    // o and u are new today: no „mo” next to „mu”
    const progress = progressOf(
      ...base(),
      ...small('ma'),
      ...['o', 'u', 'y'].map((x) => item(`small:${x}` as ItemId)),
    );
    const newToday = new Set<ItemId>(['small:o', 'small:u', 'small:y']);
    const view = viewOf(progress, { index, newToday });
    for (const seed of SEEDS) {
      const { display } = build('syl:ma', 'E5_FIND_SYLLABLE', view, { optionCount: 4 }, seed);
      expect(display.filter((text) => /[ouy]/.test(text)).length).toBeLessThanOrEqual(1);
    }
  });
});

describe('what the child and the parent see of them', () => {
  it('the map names an island after its first small letter', () => {
    const { progress } = viewWith('mat');
    const map = adventureMap(index, progress);
    expect(map.land).toBe(1);
    expect(map.islands[0]).toEqual({ step: 'step:small-1', label: 'm', won: false });
    const won = progressOf(
      ...base(),
      ...[...'mat'].map((x) => masteredItem(`small:${x}` as ItemId)),
    );
    expect(adventureMap(index, won).islands[0]).toMatchObject({ won: true });
  });

  it('the sticker of a letter gets its small shape, and the reward names it once', () => {
    const progress = progressOf(
      ...['letter:a', 'letter:l', 'letter:ł', 'small:a'].map((id) => masteredItem(id as ItemId)),
      item('small:l'),
    );
    expect(smallOnSticker(index, progress, 'letter:a')).toBe('a');
    expect(smallOnSticker(index, progress, 'letter:l')).toBeNull();
    // Ł has no small item: the small l is enough to read ł
    expect(smallOnSticker(index, progress, 'letter:ł')).toBe('ł');
    const named = sessionRecord({ mastered: ['letter:a', 'letter:l', 'letter:ł'] });
    expect(unannounced(index, progress, [named])).toEqual(['small:a']);
    expect(unannounced(index, progress, [named, sessionRecord({ mastered: ['small:a'] })])).toEqual(
      [],
    );
  });

  it('a small letter the parent marked as known waits for the sticker of its capital', () => {
    const alone = progressOf(masteredItem('small:a'), item('letter:a'), masteredItem('small:g'));
    expect(unannounced(index, alone, [])).toEqual([]);
    const both = progressOf(masteredItem('small:a'), masteredItem('letter:a'));
    expect(unannounced(index, both, [])).toEqual(['letter:a', 'small:a']);
  });

  it('the reports list them apart from the capitals', () => {
    const introduced = progressOf(
      ...base(),
      item('small:m', { introducedAt: TODAY, recent: recentOf('01', YESTERDAY) }),
    );
    const report = progressReport(index, introduced, [], TODAY, PARAMS);
    expect(report.small).toHaveLength(11);
    expect(report.small[0]).toMatchObject({ id: 'small:m', text: 'm', state: 'learning' });
    expect(report.letters.map(({ text }) => text)).not.toContain('m');
    const week = weeklyReport(index, { progress: introduced, attempts: [], sessions: [] }, TODAY);
    expect(week.introduced).toMatchObject({ letters: [], small: ['m'] });
    const ctx = { index, params: PARAMS, audio: allAudio, letterCase: 'lower' as const };
    expect(whatIsNext(ctx, introduced, TODAY)).toMatchObject({
      letter: null,
      small: ['a', 't'],
      syllables: [],
    });
  });
});
