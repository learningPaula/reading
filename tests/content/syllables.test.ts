// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { cutsOf, recut, splitWord } from '../../src/content/syllables';
import { itemText } from '../../src/engine/ids';

const index = indexContent(curriculum);
const divided = (text: string) => splitWord(text).join('-');

describe('splitWord', () => {
  // the parts of the program's words were written by hand (G11)
  it('divides the words of the program as they are divided there', () => {
    const reading = curriculum.words.filter((word) => word.role === 'reading');
    const others = reading.flatMap(({ text, parts }) => {
      const byHand = parts.map((part) => itemText(index, part)).join('-');
      return divided(text) === byHand ? [] : [`${byHand}: ${divided(text)}`];
    });
    expect(reading.length).toBeGreaterThan(240);
    expect(others).toEqual([]);
  });

  it.each([
    // open and closed syllables, a vowel alone
    ['ALA', 'A-LA'],
    ['ADAM', 'A-DAM'],
    ['ANTEK', 'AN-TEK'],
    ['ZUZANNA', 'ZU-ZAN-NA'],
    ['WERONIKA', 'WE-RO-NI-KA'],
    ['BEATA', 'BE-A-TA'],
    ['LEO', 'LE-O'],
    // the I that only softens is no syllable, the one of NI alone is
    ['ZOSIA', 'ZO-SIA'],
    ['MARIA', 'MA-RIA'],
    ['DANIEL', 'DA-NIEL'],
    ['MAKSYMILIAN', 'MAK-SY-MI-LIAN'],
    ['NINA', 'NI-NA'],
    // letters that make one sound stay together
    ['SZYMON', 'SZY-MON'],
    ['MICHAŁ', 'MI-CHAŁ'],
    ['KATARZYNA', 'KA-TA-RZY-NA'],
    ['MAŁGORZATA', 'MAŁ-GO-RZA-TA'],
    // so do AU and EU, but not in MATEUSZ
    ['LAURA', 'LAU-RA'],
    ['PAULINA', 'PAU-LI-NA'],
    ['MATEUSZ', 'MA-TE-USZ'],
    // two consonants: those that can begin a word together stay together
    ['GABRYSIA', 'GA-BRY-SIA'],
    ['PATRYK', 'PA-TRYK'],
    ['JUSTYNA', 'JU-STY-NA'],
    ['OSKAR', 'OS-KAR'],
    ['EDWARD', 'ED-WARD'],
    ['ALICJA', 'A-LIC-JA'],
    ['KRZYSZTOF', 'KRZYSZ-TOF'],
    ['STANISŁAW', 'STA-NI-SŁAW'],
    // three or more: the first one ends a syllable
    ['ANDRZEJ', 'AN-DRZEJ'],
    ['ALEKSANDRA', 'A-LEK-SAN-DRA'],
    ['BARTŁOMIEJ', 'BAR-TŁO-MIEJ'],
    ['SIOSTRA', 'SIOS-TRA'],
    ['POLSKA', 'POL-SKA'],
    ['FRANCISZEK', 'FRAN-CI-SZEK'],
    ['MARCIN', 'MAR-CIN'],
    ['PRZEDSZKOLE', 'PRZED-SZKO-LE'],
  ])('%s: %s', (text, parts) => {
    expect(divided(text)).toBe(parts);
  });

  // G11: KO + T, SMO + K
  it.each([
    ['JAN', 'JA-N'],
    ['JAŚ', 'JA-Ś'],
    ['KRZYŚ', 'KRZY-Ś'],
    ['PIOTR', 'PIOT-R'],
    ['MIA', 'MI-A'],
    ['BE', 'B-E'],
    ['DWA', 'D-WA'],
    ['OŚ', 'O-Ś'],
  ])('divides %s, which has one syllable, into two tiles: %s', (text, parts) => {
    expect(divided(text)).toBe(parts);
  });

  it('leaves what has no vowel or is one letter in one piece', () => {
    expect(splitWord('PSST')).toEqual(['PSST']);
    expect(splitWord('A')).toEqual(['A']);
    expect(splitWord('')).toEqual([]);
  });

  it('never cuts a digraph and always joins back to the word', () => {
    for (const { text } of curriculum.words) expect(splitWord(text).join('')).toBe(text);
    expect(splitWord('DŻDŻOWNICA').join('')).toBe('DŻDŻOWNICA');
  });
});

describe('the parent moves the cuts', () => {
  it('a cut stands behind so many graphemes, never inside one', () => {
    expect(cutsOf(['ZO', 'SIA'])).toEqual([2]);
    expect(cutsOf(['KRZYSZ', 'TOF'])).toEqual([4]); // K RZ Y SZ
    expect(cutsOf(['A'])).toEqual([]);
  });

  it('a tap divides a tile, or joins two', () => {
    expect(recut(['ZUZAN', 'NA'], 2)).toEqual(['ZU', 'ZAN', 'NA']);
    expect(recut(['ZU', 'ZAN', 'NA'], 5)).toEqual(['ZU', 'ZANNA']);
    expect(recut(['OS', 'KAR'], 1)).toEqual(['O', 'S', 'KAR']);
    expect(recut(recut(['MI', 'CHAŁ'], 3), 3)).toEqual(['MI', 'CHAŁ']);
  });
});
