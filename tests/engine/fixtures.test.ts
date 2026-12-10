// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CONTENT, INDEX, deepFreeze, item } from './fixtures';

describe('engine test fixtures against the content contract (Part A)', () => {
  it('indexes letters, syllables, words and steps in content order', () => {
    expect(INDEX.letters.get('letter:m')?.glyph).toBe('M');
    expect(INDEX.lettersByGlyph.get('T')?.id).toBe('letter:t');
    expect(INDEX.syllables.get('syl:lot')?.blend).toEqual(['syl:lo', 'letter:t']);
    expect([...INDEX.stepOrder.keys()].slice(5, 9)).toEqual([
      'step:y',
      'step:m',
      'step:l',
      'step:t',
    ]);
    expect(INDEX.steps.get('step:closed-1')?.syllables).toEqual(['syl:lot', 'syl:tam']);
  });

  it('builds E3 cue words from first sound and first glyph (G3)', () => {
    expect(INDEX.e3CueWords.get('letter:y')).toEqual([]);
    expect(INDEX.e3CueWords.get('letter:e')).toEqual(['word:emu']);
    expect(INDEX.e3CueWords.get('letter:l')).toEqual([
      'word:lama',
      'word:lamy',
      'word:lot',
      'word:lis',
      'word:lew',
    ]);
  });

  it('splits displayed texts into graphemes (G1)', () => {
    expect(CONTENT.words.find((w) => w.id === 'word:ucho')?.graphemes).toEqual(['U', 'CH', 'O']);
    expect(CONTENT.words.find((w) => w.id === 'word:motyle')?.parts).toEqual([
      'syl:mo',
      'syl:ty',
      'syl:le',
    ]);
  });

  it('freezes plain data deeply', () => {
    const p = deepFreeze({ list: [item('letter:a')] });
    expect(Object.isFrozen(p.list[0]?.recent)).toBe(true);
  });
});
