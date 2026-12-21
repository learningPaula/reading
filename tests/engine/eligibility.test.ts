// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { e7PictureCount, exercisesFor } from '../../src/engine/eligibility';
import type { EngineParams, ItemProgress } from '../../src/engine/types';
import {
  M_FAMILY,
  PARAMS,
  TODAY,
  VOWEL_IDS,
  audioWithout,
  item,
  masteredItem,
  progressOf,
  viewOf,
} from './fixtures';

/** Vowels, M, the M family, L and LA: LAMA, LAMY and EMU are available (3 E7 pictures). */
const READING: readonly ItemProgress[] = [
  ...VOWEL_IDS.map((id) => masteredItem(id)),
  masteredItem('letter:m'),
  ...M_FAMILY.map((id) => masteredItem(id)),
  masteredItem('letter:l'),
  masteredItem('syl:la'),
];

describe('exercisesFor: letters', () => {
  const view = viewOf(progressOf(...READING));

  it('offers E2 then E3 when the letter has an E3 cue word with audio', () => {
    expect(exercisesFor('letter:m', view, 'review')).toEqual(['E2_FIND_LETTER', 'E3_FIRST_LETTER']);
  });

  it('offers only E2 for Y (no cue word) and when no cue word can be played', () => {
    expect(exercisesFor('letter:y', view, 'review')).toEqual(['E2_FIND_LETTER']);
    const silent = viewOf(progressOf(...READING), { audio: audioWithout('word:emu') });
    expect(exercisesFor('letter:e', view, 'review')).toEqual(['E2_FIND_LETTER', 'E3_FIRST_LETTER']);
    expect(exercisesFor('letter:e', silent, 'review')).toEqual(['E2_FIND_LETTER']);
  });

  it('offers only E2 for warm-up, easy and ending tasks', () => {
    for (const purpose of ['warmup', 'easy', 'ending'] as const) {
      expect(exercisesFor('letter:m', view, purpose)).toEqual(['E2_FIND_LETTER']);
    }
  });
});

describe('exercisesFor: syllables', () => {
  const at = (box: ItemProgress['box']) => viewOf(progressOf(item('syl:ma', { box })));

  it('adds E4 to reviews while the syllable is in box 0 or 1', () => {
    expect(exercisesFor('syl:ma', at(1), 'review')).toEqual(['E5_FIND_SYLLABLE', 'E4_BLEND']);
    expect(exercisesFor('syl:ma', at(0), 'consolidate')).toEqual(['E5_FIND_SYLLABLE', 'E4_BLEND']);
    expect(exercisesFor('syl:ma', at(2), 'review')).toEqual(['E5_FIND_SYLLABLE']);
  });

  it('keeps E4 out of block practice, warm-up, easy and ending tasks', () => {
    for (const purpose of ['new', 'warmup', 'easy', 'ending'] as const) {
      expect(exercisesFor('syl:ma', at(0), purpose)).toEqual(['E5_FIND_SYLLABLE']);
    }
  });
});

describe('exercisesFor: words (G4)', () => {
  it('counts distinct pictures of available e7Eligible words', () => {
    expect(e7PictureCount(viewOf(progressOf(...READING)))).toBe(3);
    expect(e7PictureCount(viewOf(progressOf(...READING.slice(0, -1))))).toBe(1);
  });

  it('gives a multi-part word E6 on its first appearance', () => {
    const view = viewOf(progressOf(...READING));
    expect(exercisesFor('word:mama', view, 'firstWord')).toEqual(['E6_BUILD_WORD']);
    expect(exercisesFor('word:lama', view, 'firstWord')).toEqual(['E6_BUILD_WORD']);
  });

  it('prefers E7 for an e7Eligible word from box 2, after the day it first appeared', () => {
    const seen = (box: ItemProgress['box'], introducedAt = '2027-01-10') =>
      viewOf(progressOf(...READING, item('word:lama', { box, introducedAt })));
    expect(exercisesFor('word:lama', seen(2), 'review')).toEqual([
      'E7_READ_MATCH',
      'E6_BUILD_WORD',
    ]);
    expect(exercisesFor('word:lama', seen(1), 'review')).toEqual([
      'E6_BUILD_WORD',
      'E7_READ_MATCH',
    ]);
    expect(exercisesFor('word:lama', seen(2, TODAY), 'review')).toEqual(['E6_BUILD_WORD']);
    const early: EngineParams = { ...PARAMS, words: { ...PARAMS.words, e7PreferredFromBox: 1 } };
    expect(exercisesFor('word:lama', { ...seen(1), params: early }, 'review')).toEqual([
      'E7_READ_MATCH',
      'E6_BUILD_WORD',
    ]);
  });

  it('starts a word with more parts than E6 has tiles with E7, and never builds it', () => {
    const short: EngineParams = { ...PARAMS, words: { ...PARAMS.words, e6MaxTiles: 1 } };
    const view = { ...viewOf(progressOf(...READING)), params: short };
    expect(exercisesFor('word:lama', view, 'firstWord')).toEqual(['E7_READ_MATCH']);
    expect(exercisesFor('word:mama', view, 'firstWord')).toEqual([]);
    const seen = viewOf(progressOf(...READING, item('word:lama', { box: 1 })));
    expect(exercisesFor('word:lama', { ...seen, params: short }, 'review')).toEqual([
      'E7_READ_MATCH',
    ]);
  });

  it('never gives E7 to a word that is not e7Eligible', () => {
    const view = viewOf(progressOf(...READING, item('word:mama', { box: 3 })));
    expect(exercisesFor('word:mama', view, 'review')).toEqual(['E6_BUILD_WORD']);
  });

  it('gives a single-part word E7 only when 3 E7 pictures exist', () => {
    const lot = [masteredItem('letter:t'), masteredItem('syl:lo'), masteredItem('syl:lot')];
    expect(exercisesFor('word:lot', viewOf(progressOf(...READING, ...lot)), 'firstWord')).toEqual([
      'E7_READ_MATCH',
    ]);
    const few = [...VOWEL_IDS.map((id) => masteredItem(id)), masteredItem('letter:l'), ...lot];
    expect(exercisesFor('word:lot', viewOf(progressOf(...few)), 'firstWord')).toEqual([]);
  });

  it('never targets cue words or words in easy tasks', () => {
    const view = viewOf(progressOf(...READING));
    expect(exercisesFor('word:mis', view, 'review')).toEqual([]);
    expect(exercisesFor('word:mama', view, 'ending')).toEqual([]);
  });
});

describe('exercisesFor: phonemes (G8 side path)', () => {
  it('offers E0 until the side path is done', () => {
    expect(exercisesFor('phon:k', viewOf({}), 'e0')).toEqual(['E0_FIRST_SOUND_PIC']);
    expect(exercisesFor('phon:k', viewOf({}, { e0Done: true }), 'e0')).toEqual([]);
  });
});
