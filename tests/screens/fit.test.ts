import { describe, expect, it } from 'vitest';
import { lettersEm } from '../../src/screens/session/fit';

describe('lettersEm', () => {
  const capitals = [...'AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ'];
  const letters = [...capitals, ...capitals.map((letter) => letter.toLowerCase())];

  it('knows every letter, and an accent adds nothing', () => {
    expect(letters.filter((letter) => lettersEm(letter) === 0)).toEqual([]);
    expect(lettersEm('Ś')).toBe(lettersEm('S'));
    expect(lettersEm('ą')).toBe(lettersEm('a'));
  });

  // 0.73 + 0.59 is 1.3199999999999998, and where letters take whole pixels AF needs all 1.32
  it('gives no text a hair less room than its letters take', () => {
    const pairs = letters.flatMap((a) => letters.map((b) => a + b));
    const inexact = pairs.filter((pair) => lettersEm(pair) !== Number(lettersEm(pair).toFixed(2)));
    expect(inexact).toEqual([]);
    expect(lettersEm('AF')).toBe(1.32);
  });
});
