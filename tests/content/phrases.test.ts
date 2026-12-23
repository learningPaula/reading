// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  ENGINE_PHRASES,
  PHRASES,
  SCREEN_PHRASES,
  phraseTextViolations,
} from '../../src/content/phrases';

describe('phrases (G19)', () => {
  it('has a text for every engine phrase key of the R3 table, in its order', () => {
    expect(Object.keys(ENGINE_PHRASES)).toEqual([
      'phr:posluchaj',
      'phr:na_jaka_gloske_zaczyna_sie_to_slowo',
      'phr:to_jest_literka',
      'phr:te_dwie_literki_razem_to',
      'phr:to_tez_jest',
      'phr:te_dwie_literki_razem_to_tez',
      'phr:to_jest_mala_literka',
      'phr:jak',
      'phr:jak_w_slowie',
      'phr:gdzie_jest',
      'phr:to_jest',
      'phr:to_sa',
      'phr:na_jaka_literke_zaczyna_sie_to_slowo',
      'phr:od_czego_zaczyna_sie_to_slowo',
      'phr:polacz_literki',
      'phr:uloz_to_slowo',
      'phr:przeczytaj_i_pokaz_obrazek',
      'phr:popatrz_jak_sie_pisze',
      'phr:teraz_ty',
      'phr:znasz_juz_literke',
      'phr:umiesz_juz_czytac',
      'phr:znasz_juz_mala_literke',
    ]);
    expect(Object.keys(PHRASES)).toEqual([
      ...Object.keys(ENGINE_PHRASES),
      ...Object.keys(SCREEN_PHRASES),
    ]);
  });

  it('writes every key in snake case and every text in NFC', () => {
    const violations = Object.entries(PHRASES).flatMap(([key, text]) => [
      ...(/^phr:[a-z]+(?:_[a-z]+)*$/.test(key) ? [] : [`${key}: key`]),
      ...(text.length > 0 && text === text.normalize('NFC') ? [] : [`${key}: text`]),
    ]);
    expect(violations).toEqual([]);
  });

  it('keeps every phrase text within the G19 rule', () => {
    const violations = Object.entries(PHRASES).flatMap(([key, text]) =>
      phraseTextViolations(text).map((rule) => `${key} "${text}": ${rule}`),
    );
    expect(violations).toEqual([]);
  });

  it.each([
    { text: 'To jest literka M.', rules: ['standalone uppercase letter'] },
    { text: 'Mmm jak miś.', rules: ['letter repeated 3+ times'] },
    { text: 'Y', rules: ['standalone uppercase letter', 'starts with a one-letter word'] },
    { text: 'Znasz już literkę M!', rules: ['standalone uppercase letter'] },
    {
      text: 'A teraz posłuchaj.',
      rules: ['standalone uppercase letter', 'starts with a one-letter word'],
    },
    {
      text: 'I jeszcze raz.',
      rules: ['standalone uppercase letter', 'starts with a one-letter word'],
    },
    { text: 'litera b', rules: ['standalone lowercase letter'] },
    { text: 'Sssuper!', rules: ['letter repeated 3+ times'] },
    { text: 'Ooo!', rules: ['letter repeated 3+ times'] },
  ])('rejects "$text"', ({ text, rules }) => {
    expect(phraseTextViolations(text)).toEqual(rules);
  });

  it.each([
    'Przeczytaj i pokaż obrazek.',
    'Kot i pies.',
    'Idziemy w las.',
    'Brawo!',
    'Świetnie!',
    'Tak, dobrze!',
    'Ułóż to słowo.',
  ])('accepts "%s"', (text) => {
    expect(phraseTextViolations(text)).toEqual([]);
  });
});
