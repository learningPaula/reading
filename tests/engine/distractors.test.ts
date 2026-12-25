// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { indexContent } from '../../src/content/index';
import {
  chooseDistractors,
  chooseE7Distractors,
  chooseExtraTile,
  placeCorrect,
} from '../../src/engine/distractors';
import { createRng } from '../../src/engine/rng';
import type {
  EngineParams,
  ItemId,
  ItemProgress,
  LevelId,
  OptionRequest,
  PlanningView,
  WordId,
} from '../../src/engine/types';
import {
  CONTENT,
  INDEX,
  LATER_CONTENT,
  LATER_INDEX,
  M_FAMILY,
  PARAMS,
  VOWEL_IDS,
  audioWithout,
  item,
  masteredItem,
  progressOf,
  viewOf,
} from './fixtures';

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);

function request(target: ItemId, overrides: Partial<OptionRequest> = {}): OptionRequest {
  return {
    target,
    textCase: 'upper',
    noNewOptions: false,
    count: 2,
    preferConfused: false,
    exclude: new Set(),
    ...overrides,
  };
}

const pick = (req: OptionRequest, view: PlanningView, seed = 1) =>
  chooseDistractors(req, view, createRng(seed));

const learned = (...ids: ItemId[]): ItemProgress[] => ids.map((id) => item(id, { box: 2 }));
const view = (...items: ItemProgress[]) => viewOf(progressOf(...items));

describe('chooseDistractors: pool', () => {
  it('has no distractor for the first vowel', () => {
    expect(pick(request('letter:a'), view(...learned('letter:a')))).toBeNull();
  });

  it('pairs the second vowel with the first', () => {
    expect(pick(request('letter:o'), view(...learned('letter:a', 'letter:o')))).toEqual([
      'letter:o',
      'letter:a',
    ]);
  });

  it('uses introduced items only and returns fewer options when the pool is small', () => {
    const v = view(...learned('letter:a', 'letter:o', 'letter:u'));
    for (const seed of SEEDS) {
      const ids = pick(request('letter:a', { count: 4 }), v, seed);
      expect(ids?.slice().sort()).toEqual(['letter:a', 'letter:o', 'letter:u']);
    }
  });

  it('returns exactly the requested count when the pool allows it', () => {
    const v = view(...learned(...VOWEL_IDS, 'letter:m', 'letter:l'));
    expect(pick(request('letter:m', { count: 4 }), v)).toHaveLength(4);
    expect(pick(request('letter:m', { count: 3 }), v)).toHaveLength(3);
  });

  it('never offers two tiles with the same text', () => {
    const ma = INDEX.syllables.get('syl:ma');
    if (ma === undefined) throw new Error('fixture without MA');
    const index = indexContent({
      ...CONTENT,
      syllables: [...CONTENT.syllables, { ...ma, id: 'syl:ma-bis' }],
    });
    const v = viewOf(progressOf(...learned('syl:ma', 'syl:ma-bis', 'syl:mo')), { index });
    for (const seed of SEEDS) {
      expect(pick(request('syl:ma', { count: 3 }), v, seed)).toEqual(['syl:ma', 'syl:mo']);
    }
  });

  it('skips excluded items', () => {
    const v = view(...learned('letter:a', 'letter:o', 'letter:u'));
    const exclude = new Set<ItemId>(['letter:o']);
    expect(pick(request('letter:a', { count: 3, exclude }), v)).toEqual(['letter:a', 'letter:u']);
  });

  it('builds E0 options from recorded phonemes, met or not', () => {
    expect(
      pick(request('phon:k', { count: 3 }), viewOf({}))
        ?.slice()
        .sort(),
    ).toEqual(['phon:k', 'phon:l', 'phon:m']);
    const v = viewOf({}, { audio: audioWithout('ph:l') });
    expect(pick(request('phon:k', { count: 3 }), v)).toEqual(['phon:k', 'phon:m']);
  });
});

describe('chooseDistractors: never two new at once (§4)', () => {
  const items = learned('letter:a', 'letter:o', 'letter:m', 'letter:l');
  const newInSession = new Set<ItemId>(['letter:m', 'letter:l']);

  it('offers no new option for a new target', () => {
    const v = viewOf(progressOf(...items), { newInSession });
    for (const seed of SEEDS) {
      expect(pick(request('letter:m', { count: 4 }), v, seed)).not.toContain('letter:l');
    }
  });

  it('offers no new option when noNewOptions is set (warm-up, easy, ending, intro)', () => {
    const v = viewOf(progressOf(...items), { newInSession });
    for (const seed of SEEDS) {
      const ids = pick(request('letter:a', { count: 4, noNewOptions: true }), v, seed);
      expect(ids).toEqual(['letter:a', 'letter:o']);
    }
  });

  it('allows one new option next to an old target', () => {
    const v = viewOf(progressOf(...items), { newInSession });
    for (const seed of SEEDS) {
      const ids = pick(request('letter:a', { count: 4 }), v, seed) ?? [];
      expect(ids).toHaveLength(3);
      expect(ids.filter((id) => newInSession.has(id))).toHaveLength(1);
    }
  });

  it('does not apply to E0, whose options are sounds', () => {
    const v = viewOf({}, { newInSession: new Set<ItemId>(['phon:k', 'phon:l', 'phon:m']) });
    expect(pick(request('phon:k', { count: 3 }), v)).toHaveLength(3);
  });
});

describe('chooseDistractors: look-alikes (G12)', () => {
  it('keeps C and G apart while either is learning', () => {
    const v = view(...learned('letter:a', 'letter:o', 'letter:c', 'letter:g'));
    for (const seed of SEEDS) {
      expect(pick(request('letter:c', { count: 4 }), v, seed)).not.toContain('letter:g');
    }
  });

  it('allows C with G once both are mastered', () => {
    const v = view(
      ...learned('letter:a', 'letter:o'),
      masteredItem('letter:c'),
      masteredItem('letter:g'),
    );
    expect(pick(request('letter:c', { count: 4 }), v)).toContain('letter:g');
  });

  it('keeps CA and GA apart while either is learning, and allows them when mastered', () => {
    const others = learned('syl:ma', 'syl:mo');
    const learning = view(...others, ...learned('syl:ca', 'syl:ga'));
    for (const seed of SEEDS) {
      expect(pick(request('syl:ca', { count: 4 }), learning, seed)).not.toContain('syl:ga');
    }
    const mastered = view(...others, masteredItem('syl:ca'), masteredItem('syl:ga'));
    expect(pick(request('syl:ca', { count: 4 }), mastered)).toContain('syl:ga');
  });
});

describe('levels 6 and 7: the same sound, look-alikes of more letters', () => {
  const all = [...LATER_CONTENT.letters, ...LATER_CONTENT.syllables].map(({ id }) => id);
  const later = (...items: ItemProgress[]) => viewOf(progressOf(...items), { index: LATER_INDEX });
  const everyOption = (target: ItemId, v: PlanningView) =>
    new Set(SEEDS.flatMap((seed) => pick(request(target, { count: 4 }), v, seed) ?? []));

  it('never offers two spellings of one sound: the child could not tell which is meant', () => {
    const mastered = later(...all.map((id) => masteredItem(id)));
    expect(everyOption('letter:ó', mastered)).not.toContain('letter:u');
    expect(everyOption('letter:u', mastered)).not.toContain('letter:ó');
    expect(everyOption('syl:mó', mastered)).not.toContain('syl:mu');
    expect(everyOption('syl:lu', mastered)).not.toContain('syl:ló');
    // another vowel is a fair question
    expect(everyOption('syl:mó', mastered)).toContain('syl:mo');
    // a held Ł is „uuu”
    expect(everyOption('letter:ł', mastered)).not.toContain('letter:u');
    expect(everyOption('letter:u', mastered)).not.toContain('letter:ł');
  });

  it('keeps look-alikes apart until both are mastered: Ł and L, CZ and C, ŁA and LA', () => {
    const learning = later(...learned(...all));
    const mastered = later(...all.map((id) => masteredItem(id)));
    const pairs: [ItemId, ItemId][] = [
      ['letter:ł', 'letter:l'],
      ['letter:c', 'letter:cz'],
      ['syl:ła', 'syl:la'],
      ['syl:cza', 'syl:ca'],
      ['syl:mo', 'syl:mó'],
    ];
    for (const [a, b] of pairs) {
      expect(everyOption(a, learning), `${a} with ${b}`).not.toContain(b);
      expect(everyOption(a, mastered), `${a} with ${b}`).toContain(b);
    }
  });

  it('never offers two wrong answers that sound alike, or look alike before both are mastered', () => {
    const options = (v: PlanningView) =>
      SEEDS.map((seed) => pick(request('letter:a', { count: 4 }), v, seed) ?? []);
    const both = (v: PlanningView, a: ItemId, b: ItemId) =>
      options(v).filter((ids) => ids.includes(a) && ids.includes(b)).length;
    const mastered = later(...all.map((id) => masteredItem(id)));
    expect(both(mastered, 'letter:u', 'letter:ó')).toBe(0);
    const few = ['letter:a', 'letter:l', 'letter:ł', 'letter:m', 'letter:t'] as const;
    expect(both(later(...learned(...few)), 'letter:l', 'letter:ł')).toBe(0);
    expect(both(later(...few.map((id) => masteredItem(id))), 'letter:l', 'letter:ł')).not.toBe(0);
    // the question still has as many answers as the pool allows
    expect(options(mastered).every((ids) => ids.length === 4)).toBe(true);
  });

  it('gives no extra E6 tile that sounds like a part, or looks like one before both are mastered', () => {
    const tiles = (word: WordId, ...items: ItemProgress[]) =>
      new Set(
        SEEDS.map((seed) =>
          chooseExtraTile(word, later(...items, item(word, { box: 2 })), createRng(seed)),
        ),
      );
    const others = [masteredItem('syl:ma'), masteredItem('syl:mu'), masteredItem('syl:mó')];
    // E-MU: MÓ is said like MU
    expect(tiles('word:emu', ...others)).toEqual(new Set(['syl:ma']));
    // MO-TY-LE: MÓ looks like MO
    const learning = item('syl:mo', { box: 2 });
    expect(tiles('word:motyle', ...others, learning)).toEqual(new Set(['syl:ma', 'syl:mu']));
    expect(tiles('word:motyle', ...others, masteredItem('syl:mo'))).toEqual(
      new Set(['syl:ma', 'syl:mu', 'syl:mó']),
    );
  });
});

describe('chooseDistractors: ranking', () => {
  const letters = learned(...VOWEL_IDS, 'letter:m', 'letter:l');
  const confusions = new Map<ItemId, ReadonlyMap<ItemId, number>>([
    ['letter:a', new Map<ItemId, number>([['letter:y', 2]])],
  ]);

  it('puts the confused partner first in reviews (§5.3)', () => {
    const v = viewOf(progressOf(...letters), { confusions });
    for (const seed of SEEDS) {
      expect(pick(request('letter:a', { preferConfused: true }), v, seed)).toEqual([
        'letter:a',
        'letter:y',
      ]);
    }
  });

  it('ignores confusions for new targets and when not asked', () => {
    const fresh = viewOf(progressOf(...letters), {
      confusions,
      newInSession: new Set<ItemId>(['letter:a']),
    });
    const plain = viewOf(progressOf(...letters), { confusions });
    const partners = (v: PlanningView, preferConfused: boolean) =>
      new Set(SEEDS.map((seed) => pick(request('letter:a', { preferConfused }), v, seed)?.[1]));
    expect(partners(fresh, true).size).toBeGreaterThan(1);
    expect(partners(plain, false).size).toBeGreaterThan(1);
  });

  it('prefers syllables sharing the consonant or the vowel', () => {
    const v = view(...learned('syl:ma', 'syl:mo', 'syl:la', 'syl:lo', 'syl:le', 'syl:lu'));
    for (const seed of SEEDS) {
      expect(['syl:mo', 'syl:la']).toContain(pick(request('syl:ma'), v, seed)?.[1]);
    }
  });

  it('is deterministic for a seed', () => {
    const v = view(...letters);
    expect(pick(request('letter:a', { count: 4 }), v, 9)).toEqual(
      pick(request('letter:a', { count: 4 }), v, 9),
    );
  });
});

describe('placeCorrect (G13)', () => {
  it('never uses the blocked position and keeps every option', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { list, correctIndex } = placeCorrect('T', ['a', 'b'], 1, createRng(seed));
      expect(correctIndex).not.toBe(1);
      expect(list[correctIndex]).toBe('T');
      expect(list.slice().sort()).toEqual(['T', 'a', 'b']);
    }
  });

  it('uses every position when none is blocked', () => {
    const seen = new Set(
      SEEDS.map((seed) => placeCorrect('T', ['a', 'b'], null, createRng(seed)).correctIndex),
    );
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });

  it('puts a 2-option target at either position unless one is blocked', () => {
    const free = SEEDS.map((seed) => placeCorrect('T', ['a'], null, createRng(seed)).correctIndex);
    expect([...new Set(free)].sort()).toEqual([0, 1]);
    for (const seed of SEEDS) {
      expect(placeCorrect('T', ['a'], 0, createRng(seed))).toEqual({
        list: ['a', 'T'],
        correctIndex: 1,
      });
    }
  });
});

describe('chooseExtraTile (G29)', () => {
  const mama = (box: ItemProgress['box']) => item('word:mama', { box });
  const mFamily = M_FAMILY.map((id) => masteredItem(id));

  it('gives no extra tile below word box 2', () => {
    expect(chooseExtraTile('word:mama', view(...mFamily, mama(1)), createRng(1))).toBeNull();
  });

  it('picks an introduced open syllable that is not a part, preferring the same start', () => {
    const v = view(...mFamily, masteredItem('syl:la'), mama(2));
    for (const seed of SEEDS) {
      const tile = chooseExtraTile('word:mama', v, createRng(seed));
      expect(['syl:mo', 'syl:mu', 'syl:mi', 'syl:me', 'syl:my']).toContain(tile);
    }
  });

  it('never picks a new, closed or excluded syllable', () => {
    const v = viewOf(
      progressOf(
        masteredItem('syl:ma'),
        masteredItem('syl:mo'),
        masteredItem('syl:mu'),
        masteredItem('syl:lot'),
        masteredItem('syl:la'),
        mama(2),
      ),
      { newInSession: new Set<ItemId>(['syl:mo']) },
    );
    const exclude = new Set<ItemId>(['syl:mu']);
    for (const seed of SEEDS) {
      expect(chooseExtraTile('word:mama', v, createRng(seed), 'upper', exclude)).toBe('syl:la');
    }
  });
});

describe('chooseE7Distractors (G13)', () => {
  const READING: readonly ItemProgress[] = [
    ...VOWEL_IDS.map((id) => masteredItem(id)),
    masteredItem('letter:m'),
    ...M_FAMILY.map((id) => masteredItem(id)),
    ...(['letter:l', 'syl:la', 'syl:le', 'letter:t', 'syl:ta', 'syl:ty'] as const).map((id) =>
      masteredItem(id),
    ),
    masteredItem('word:mata'),
    masteredItem('word:lama'),
  ];
  const withLot = [...READING, masteredItem('syl:lo'), masteredItem('syl:lot')];

  it('ranks the same first syllable, then the same first grapheme', () => {
    for (const seed of SEEDS) {
      expect(chooseE7Distractors('word:mata', view(...READING), createRng(seed))).toEqual([
        'word:mamuty',
        'word:motyle',
      ]);
    }
  });

  it('keeps pictures and stems distinct (no LAMA with LAMY)', () => {
    for (const seed of SEEDS) {
      const picked = chooseE7Distractors('word:lama', view(...withLot), createRng(seed)) ?? [];
      expect(picked).toHaveLength(2);
      expect(picked).toContain('word:lot');
      expect(picked).not.toContain('word:lamy');
      const defs = ['word:lama' as const, ...picked].map((id) => INDEX.words.get(id));
      expect(new Set(defs.map((w) => w?.image)).size).toBe(3);
      expect(new Set(defs.map((w) => w?.stem)).size).toBe(3);
    }
  });

  it('never shows a word with the picture of the target', () => {
    const words = CONTENT.words.map((w) =>
      w.id === 'word:mamuty' ? { ...w, image: 'IMG_MATA' } : w,
    );
    const index = indexContent({ ...CONTENT, words });
    for (const seed of SEEDS) {
      const v = viewOf(progressOf(...READING), { index });
      const picked = chooseE7Distractors('word:mata', v, createRng(seed));
      expect(picked?.[0]).toBe('word:motyle');
      expect(picked).not.toContain('word:mamuty');
    }
  });

  it('skips E7 when no available word matches, though one of the curriculum does (LOT)', () => {
    expect(chooseE7Distractors('word:lama', view(...READING), createRng(1))).toBeNull();
  });

  it('takes non-matching pictures when no word of the curriculum matches (EMU)', () => {
    for (const seed of SEEDS) {
      const picked = chooseE7Distractors('word:emu', view(...READING), createRng(seed)) ?? [];
      expect(picked).toHaveLength(2);
      for (const id of picked) expect(INDEX.words.get(id)?.text.startsWith('E')).toBe(false);
    }
  });

  it('waits for a matching word of this land, not of a later one: that is months away', () => {
    const emu = CONTENT.words.find(({ id }) => id === 'word:emu');
    if (emu === undefined) throw new Error('no EMU');
    const other = {
      text: 'EGA',
      parts: ['letter:e', 'syl:ga'],
      graphemes: ['E', 'G', 'A'],
    } as const;
    const picked = (level: LevelId) => {
      const match = {
        ...emu,
        ...other,
        id: 'word:ega',
        image: 'IMG_EGA',
        stem: 'ega',
        level,
      } as const;
      const index = indexContent({ ...CONTENT, words: [...CONTENT.words, match] });
      return chooseE7Distractors(
        'word:emu',
        viewOf(progressOf(...READING), { index }),
        createRng(1),
      );
    };
    expect(picked('5')).toBeNull();
    expect(picked('6')).toHaveLength(2);
    expect(picked('7')).toHaveLength(2);
  });

  it('never puts two words of a picture conflict in one task (G14)', () => {
    const conflicts = [
      ['word:mata', 'word:mamuty'],
      ['word:motyle', 'word:lama'],
    ] as const;
    const index = indexContent({ ...CONTENT, pictureConflicts: conflicts });
    for (const seed of SEEDS) {
      const picked = chooseE7Distractors(
        'word:mata',
        viewOf(progressOf(...READING), { index }),
        createRng(seed),
      );
      expect(picked?.[0]).toBe('word:motyle');
      expect(picked).not.toContain('word:mamuty');
      expect(picked).not.toContain('word:lama');
    }
  });

  it('returns options.e7 - 1 distractors', () => {
    const params: EngineParams = { ...PARAMS, options: { ...PARAMS.options, e7: 4 } };
    const picked = chooseE7Distractors(
      'word:mata',
      viewOf(progressOf(...READING), { params }),
      createRng(1),
    );
    expect(picked).toHaveLength(3);
    expect(picked?.slice(0, 2)).toEqual(['word:mamuty', 'word:motyle']);
  });

  it('skips E7 when only same-stem candidates are left', () => {
    const few = [
      ...VOWEL_IDS.map((id) => masteredItem(id)),
      masteredItem('letter:m'),
      masteredItem('letter:l'),
      masteredItem('syl:la'),
      masteredItem('syl:ma'),
      masteredItem('syl:my'),
    ];
    expect(chooseE7Distractors('word:lama', view(...few), createRng(1))).toBeNull();
  });

  it('uses at most one word introduced today among the three pictures', () => {
    const newInSession = new Set<ItemId>(['word:lot', 'word:mata']);
    const v = viewOf(progressOf(...withLot, item('word:lot')), { newInSession });
    for (const seed of SEEDS) {
      const picked = chooseE7Distractors('word:lama', v, createRng(seed)) ?? [];
      expect(picked.filter((id) => newInSession.has(id)).length).toBeLessThanOrEqual(1);
    }
  });

  it('skips excluded words and words that are not e7Eligible', () => {
    const exclude = new Set<ItemId>(['word:mamuty']);
    const picked = chooseE7Distractors('word:mata', view(...READING), createRng(3), exclude);
    expect(picked?.[0]).toBe('word:motyle');
    expect(picked).not.toContain('word:mamuty');
    expect(chooseE7Distractors('word:mama', view(...READING), createRng(1))).toBeNull();
  });
});
