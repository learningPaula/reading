// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ENGINE_PHRASES } from '../../src/content/phrases';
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
  itemAudioKey,
  letterIntroNeeds,
  letterPrizePrompt,
  phraseTextViolations,
  requiredAudio,
  syllableIntroNeeds,
} from '../../src/engine/prompts';
import type {
  AudioKey,
  AudioNeed,
  E4Task,
  E6Task,
  E7Task,
  ItemId,
  LetterDef,
  LetterId,
  SyllableDef,
  TaskOption,
  WordDef,
} from '../../src/engine/types';
import {
  INDEX,
  LATER_INDEX,
  PARAMS,
  allAudio,
  e0Task,
  e2Task,
  noAudio,
  recordedOnlyPhonemes,
} from './fixtures';

const letter = (id: `letter:${string}`): LetterDef => {
  const def = INDEX.letters.get(id);
  if (def === undefined) throw new Error(id);
  return def;
};
const syllable = (id: `syl:${string}`): SyllableDef => {
  const def = INDEX.syllables.get(id);
  if (def === undefined) throw new Error(id);
  return def;
};
const word = (id: `word:${string}`): WordDef => {
  const def = INDEX.words.get(id);
  if (def === undefined) throw new Error(id);
  return def;
};
const tile = (
  item: ItemId,
  text: string | null,
  audio: TaskOption['audio'] = null,
): TaskOption => ({
  item,
  text,
  image: null,
  audio,
});

const base = {
  id: 's1#0',
  index: 0,
  graded: true,
  isNew: false,
  introduces: null,
  step: null,
  scheduled: true,
  source: 'review',
  requiredAudio: [],
} as const;

function e4Task(overrides: Partial<E4Task> = {}): E4Task {
  return {
    ...base,
    exercise: 'E4_BLEND',
    target: 'syl:ma',
    prompt: [...E4_PROMPT],
    display: ['M', 'A', 'MA', 'MO'],
    parts: [tile('letter:m', 'M'), tile('letter:a', 'A')],
    demo: ['ph:m', 'ph:a', 'syl:ma'],
    question: {
      prompt: findPrompt('syl:ma'),
      options: [tile('syl:ma', 'MA'), tile('syl:mo', 'MO')],
      correctIndex: 0,
    },
    ...overrides,
  };
}

const r = (key: AudioKey): AudioNeed => ({ key, recordedOnly: true });
const g = (key: AudioKey): AudioNeed => ({ key, recordedOnly: false });

describe('itemAudioKey', () => {
  it('maps letters and phonemes to ph:*, syllables and words to themselves', () => {
    expect(itemAudioKey('letter:m', INDEX)).toBe('ph:m');
    expect(itemAudioKey('phon:k', INDEX)).toBe('ph:k');
    expect(itemAudioKey('syl:ma', INDEX)).toBe('syl:ma');
    expect(itemAudioKey('word:mis', INDEX)).toBe('word:mis');
  });

  it('plays the recording of MU for MÓ: one sound, one recording', () => {
    expect(itemAudioKey('syl:mó', LATER_INDEX)).toBe('syl:mu');
    expect(itemAudioKey('syl:mu', LATER_INDEX)).toBe('syl:mu');
    expect(itemAudioKey('letter:ó', LATER_INDEX)).toBe('ph:u');
  });

  it('throws for an unknown letter or phoneme', () => {
    expect(() => itemAudioKey('letter:q', INDEX)).toThrow(/unknown letter/);
    expect(() => itemAudioKey('phon:q', INDEX)).toThrow(/unknown phoneme/);
  });
});

describe('e4Demo (G10)', () => {
  it('slides continuant + vowel, plays only the syllable for a stop', () => {
    expect(e4Demo(syllable('syl:ma'), INDEX)).toEqual(['ph:m', 'ph:a', 'syl:ma']);
    expect(e4Demo(syllable('syl:ta'), INDEX)).toEqual(['syl:ta']);
  });

  it('builds a closed syllable from its open part and final letter (M5)', () => {
    expect(e4Demo(syllable('syl:lot'), INDEX)).toEqual(['syl:lo', 'syl:lot']);
    expect(e4Demo(syllable('syl:tam'), INDEX)).toEqual(['syl:ta', 'ph:m', 'syl:tam']);
  });

  it('lets every part that has a sound be heard when a syllable is one of them', () => {
    const demo = (id: `syl:${string}`) => {
      const def = LATER_INDEX.syllables.get(id);
      return def === undefined ? null : e4Demo(def, LATER_INDEX);
    };
    // G + LO, MA + Ł: a stop and a glide have no sound of their own
    expect(demo('syl:glo')).toEqual(['syl:lo', 'syl:glo']);
    expect(demo('syl:mał')).toEqual(['syl:ma', 'syl:mał']);
    // M + Ó: Ó is heard as the parent's U, MÓ as MU; CZ + A: only the whole
    expect(demo('syl:mó')).toEqual(['ph:m', 'ph:u', 'syl:mu']);
    expect(demo('syl:cza')).toEqual(['syl:cza']);
  });

  it('plays only the syllable where an I softens: „ts, i” and „mi, a” are not „ci” and „mia”', () => {
    for (const id of ['syl:ci', 'syl:cia', 'syl:mia', 'syl:mie'] as const) {
      const def = LATER_INDEX.syllables.get(id);
      if (def === undefined) throw new Error('fixtures');
      expect(e4Demo(def, LATER_INDEX)).toEqual([id]);
    }
  });
});

describe('prompts (G19: sequences of audio keys)', () => {
  it('E0 and E3 name the cue word between phrases', () => {
    expect(e0Prompt(word('word:kot'))).toEqual([
      'phr:posluchaj',
      'word:kot',
      'phr:na_jaka_gloske_zaczyna_sie_to_slowo',
    ]);
    expect(e3Prompt(word('word:mis'), false)).toEqual([
      'phr:to_jest',
      'word:mis',
      'phr:na_jaka_literke_zaczyna_sie_to_slowo',
    ]);
    expect(e3Prompt(word('word:lamy'), false)[0]).toBe('phr:to_sa');
  });

  it('E3 asks what the word begins with, once a sound may be two letters', () => {
    expect(e3Prompt(word('word:mis'), true)).toEqual([
      'phr:to_jest',
      'word:mis',
      'phr:od_czego_zaczyna_sie_to_slowo',
    ]);
  });

  it('E1 says the letter with or without its cue word', () => {
    expect(e1Prompt(letter('letter:m'), word('word:mis'), INDEX)).toEqual([
      'phr:to_jest_literka',
      'ph:m',
      'phr:jak',
      'word:mis',
    ]);
    expect(e1Prompt(letter('letter:y'), null, INDEX)).toEqual(['phr:to_jest_literka', 'ph:y']);
  });

  it('E1 says when two letters are one sound, when a sound is known, and when it is inside the word', () => {
    const later = (id: LetterId): LetterDef => {
      const def = LATER_INDEX.letters.get(id);
      if (def === undefined) throw new Error(id);
      return def;
    };
    const say = (id: LetterId, firstSound: string) =>
      e1Prompt(later(id), { ...word('word:mis'), firstSound }, LATER_INDEX);
    expect(say('letter:cz', 'cz').slice(0, 3)).toEqual([
      'phr:te_dwie_literki_razem_to',
      'ph:cz',
      'phr:jak',
    ]);
    expect(say('letter:ó', 'g').slice(0, 3)).toEqual([
      'phr:to_tez_jest',
      'ph:u',
      'phr:jak_w_slowie',
    ]);
    expect(say('letter:ć', 'l').slice(0, 3)).toEqual([
      'phr:to_jest_literka',
      'ph:ć',
      'phr:jak_w_slowie',
    ]);
    // U is the first letter for the sound, so it stays a letter
    expect(say('letter:u', 'u')[0]).toBe('phr:to_jest_literka');
    // CH: two letters for a sound the child has from another letter
    const ch: LetterDef = { ...later('letter:cz'), id: 'letter:ch', glyph: 'CH', phoneme: 'm' };
    expect(e1Prompt(ch, null, LATER_INDEX)).toEqual(['phr:te_dwie_literki_razem_to_tez', 'ph:m']);
  });

  it('the reward names a letter, or a sound the child can read now (CZ, Ó)', () => {
    const prize = (id: LetterId) => {
      const def = LATER_INDEX.letters.get(id);
      return def === undefined ? null : letterPrizePrompt(def, LATER_INDEX);
    };
    expect(prize('letter:m')).toEqual(['phr:znasz_juz_literke', 'ph:m']);
    expect(prize('letter:u')).toEqual(['phr:znasz_juz_literke', 'ph:u']);
    expect(prize('letter:ó')).toEqual(['phr:umiesz_juz_czytac', 'ph:u']);
    expect(prize('letter:cz')).toEqual(['phr:umiesz_juz_czytac', 'ph:cz']);
  });

  it('E2/E5, E4, E6 and E7 prompts', () => {
    expect(findPrompt('ph:a')).toEqual(['phr:gdzie_jest', 'ph:a']);
    expect(E4_PROMPT).toEqual(['phr:polacz_literki']);
    expect(e6Prompt(word('word:mama'))).toEqual(['phr:to_jest', 'word:mama', 'phr:uloz_to_slowo']);
    expect(e6Prompt(word('word:motyle'))[0]).toBe('phr:to_sa');
    expect(E7_PROMPT).toEqual(['phr:przeczytaj_i_pokaz_obrazek']);
  });
});

describe('requiredAudio (13.7)', () => {
  it('E2: the prompt, the phoneme recorded only', () => {
    expect(requiredAudio(e2Task(), INDEX, PARAMS)).toEqual([g('phr:gdzie_jest'), r('ph:a')]);
  });

  it('E0: the prompt and every option sound', () => {
    expect(requiredAudio(e0Task(), INDEX, PARAMS)).toEqual([
      g('phr:posluchaj'),
      g('word:kot'),
      g('phr:na_jaka_gloske_zaczyna_sie_to_slowo'),
      r('ph:k'),
      r('ph:l'),
    ]);
  });

  it('E3: the prompt and the letter sound for the feedback', () => {
    const task = {
      ...e2Task({ target: 'letter:m' }),
      exercise: 'E3_FIRST_LETTER' as const,
      cueWord: 'word:mis' as const,
      image: 'IMG_MIS',
      prompt: e3Prompt(word('word:mis'), false),
    };
    expect(requiredAudio(task, INDEX, PARAMS)).toEqual([
      g('phr:to_jest'),
      g('word:mis'),
      g('phr:na_jaka_literke_zaczyna_sie_to_slowo'),
      r('ph:m'),
    ]);
  });

  it('E4: demo syllables recorded only (M4); the stricter flag wins on duplicates', () => {
    expect(requiredAudio(e4Task(), INDEX, PARAMS)).toEqual([
      g('phr:polacz_literki'),
      r('ph:m'),
      r('ph:a'),
      r('syl:ma'),
      g('phr:gdzie_jest'),
    ]);
  });

  it('E4: generated syllables are fine when e4NeedsRecordedSyllable is off', () => {
    const params = { ...PARAMS, audio: { e4NeedsRecordedSyllable: false } };
    expect(requiredAudio(e4Task({ question: null }), INDEX, params)).toEqual([
      g('phr:polacz_literki'),
      r('ph:m'),
      r('ph:a'),
      g('syl:ma'),
    ]);
  });

  it('E5: the syllable may be generated', () => {
    const task = { ...e2Task({ target: 'syl:ma' }), exercise: 'E5_FIND_SYLLABLE' as const };
    expect(requiredAudio({ ...task, prompt: findPrompt('syl:ma') }, INDEX, PARAMS)).toEqual([
      g('phr:gdzie_jest'),
      g('syl:ma'),
    ]);
  });

  it('E6: the prompt and every tile sound (vowel parts are phonemes)', () => {
    const task: E6Task = {
      ...base,
      exercise: 'E6_BUILD_WORD',
      target: 'word:emu',
      prompt: e6Prompt(word('word:emu')),
      display: ['MU', 'E'],
      image: 'IMG_EMU',
      tiles: [tile('syl:mu', 'MU', 'syl:mu'), tile('letter:e', 'E', 'ph:e')],
      solution: [1, 0],
    };
    expect(requiredAudio(task, INDEX, PARAMS)).toEqual([
      g('phr:to_jest'),
      g('word:emu'),
      g('phr:uloz_to_slowo'),
      g('syl:mu'),
      r('ph:e'),
    ]);
  });

  it('E7: the prompt, the hint parts and the reward word', () => {
    const task: E7Task = {
      ...base,
      exercise: 'E7_READ_MATCH',
      target: 'word:lama',
      prompt: [...E7_PROMPT],
      display: ['LAMA'],
      text: 'LAMA',
      options: [
        { item: 'word:lama', text: null, image: 'IMG_LAMA', audio: null },
        { item: 'word:mata', text: null, image: 'IMG_MATA', audio: null },
        { item: 'word:emu', text: null, image: 'IMG_EMU', audio: null },
      ],
      correctIndex: 0,
      hint: ['syl:la', 'syl:ma'],
      reward: ['word:lama'],
    };
    expect(requiredAudio(task, INDEX, PARAMS)).toEqual([
      g('phr:przeczytaj_i_pokaz_obrazek'),
      g('syl:la'),
      g('syl:ma'),
      g('word:lama'),
    ]);
  });

  it('intro needs: E1 of a letter and E4 of a syllable', () => {
    expect(letterIntroNeeds(letter('letter:m'), INDEX)).toEqual([
      g('phr:to_jest_literka'),
      r('ph:m'),
    ]);
    expect(syllableIntroNeeds(syllable('syl:tam'), INDEX, PARAMS)).toEqual([
      g('phr:polacz_literki'),
      r('syl:ta'),
      r('ph:m'),
      r('syl:tam'),
    ]);
  });
});

describe('canPlay', () => {
  const needs = [g('phr:gdzie_jest'), r('ph:a')];

  it('checks recordings for recorded-only needs and any file otherwise', () => {
    expect(canPlay(needs, allAudio)).toBe(true);
    expect(canPlay(needs, noAudio)).toBe(false);
    expect(canPlay(needs, recordedOnlyPhonemes)).toBe(true);
    expect(canPlay([r('syl:ma')], recordedOnlyPhonemes)).toBe(false);
    expect(canPlay([g('syl:ma')], recordedOnlyPhonemes)).toBe(true);
    expect(canPlay([], noAudio)).toBe(true);
  });
});

describe('phrases (G19)', () => {
  it('re-exports the G19 text rule of src/content/phrases.ts', () => {
    expect(phraseTextViolations('To jest literka M.')).toContain('standalone uppercase letter');
    expect(phraseTextViolations('Przeczytaj i pokaż obrazek.')).toEqual([]);
  });

  it('puts only phrase keys that have a text in ENGINE_PHRASES into prompts', () => {
    const mis = INDEX.words.get('word:mis');
    const lamy = INDEX.words.get('word:lamy');
    if (mis === undefined || lamy === undefined) throw new Error('fixture');
    const keys = [
      ...e0Prompt(mis),
      ...['letter:m', 'letter:ó', 'letter:cz'].flatMap((id) => {
        const def = LATER_INDEX.letters.get(id as LetterId);
        if (def === undefined) throw new Error(id);
        const lets = [mis, { ...mis, firstSound: def.phoneme }];
        return [
          ...lets.flatMap((cue) => e1Prompt(def, cue, LATER_INDEX)),
          ...letterPrizePrompt(def, LATER_INDEX),
        ];
      }),
      ...findPrompt('ph:m'),
      ...e3Prompt(mis, false),
      ...e3Prompt(lamy, true),
      ...E4_PROMPT,
      ...e6Prompt(lamy),
      ...E7_PROMPT,
    ].filter((key) => key.startsWith('phr:'));
    expect(keys.length).toBeGreaterThan(8);
    for (const key of keys) expect(Object.keys(ENGINE_PHRASES), key).toContain(key);
  });
});
