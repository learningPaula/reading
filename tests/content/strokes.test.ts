// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { inSmall } from '../../src/content/graphemes';
import { strokesOf, WRITTEN_SHAPES } from '../../src/content/strokes';

const glyphs = curriculum.letters.map(({ glyph }) => glyph);
const single = glyphs.filter((glyph) => glyph.length === 1);

describe('strokes of the letters (E9)', () => {
  it('every letter of the program has them, capital and small, and nothing else', () => {
    expect([...WRITTEN_SHAPES].sort()).toEqual([...single, ...single.map(inSmall)].sort());
    expect(WRITTEN_SHAPES).toHaveLength(64);
  });

  it('SZ and the like have none: they are two letters', () => {
    for (const glyph of glyphs.filter((text) => text.length > 1)) {
      expect(strokesOf(glyph)).toBeNull();
      expect(strokesOf(inSmall(glyph))).toBeNull();
    }
    expect(strokesOf('toString')).toBeNull();
  });

  it('a mark above the letter and a tail come after the letter itself', () => {
    const pairs = [...'ĄĆĘŃÓŚŹŻąćęńóśźż'].map((marked) => {
      const base = marked.normalize('NFD').charAt(0);
      return [strokesOf(marked)?.slice(0, -1), strokesOf(base)];
    });
    for (const [marked, base] of pairs) expect(marked).toEqual(base);
  });
});
