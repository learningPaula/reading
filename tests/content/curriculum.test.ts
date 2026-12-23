// @vitest-environment node
import openmojiJson from 'openmoji/data/openmoji.json';
import { describe, expect, it } from 'vitest';
import { curriculum, wordPictures } from '../../src/content/curriculum';
import { LATER_WORDS } from '../../src/content/words';
import {
  SOFT_I,
  UNUSUAL_OPEN_SYLLABLES,
  VOWELS,
  asciiSlug,
  decodingViolations,
  phonemeOf,
  pronunciationWarnings,
  softens,
  soundsOf,
  toGraphemes,
  withoutSoftI,
} from '../../src/content/graphemes';
import { LEVEL_ORDER, indexContent, itemKindOf, levelIndex } from '../../src/content/index';
import type { ItemId, LevelId, StepDef, StepId, WordDef, WordId } from '../../src/content/types';

/*
 * Every test collects all violations and compares the list with [], so a failure prints each
 * broken rule at once.
 */

/** Fields of OpenMoji 17.0.0 `data/openmoji.json` read here (TypeScript types the file as any[]). */
interface OpenMojiEntry {
  hexcode: string;
  annotation: string;
  /** '' for a base emoji, e.g. '1,2' for a skin-tone variant. */
  skintone: string;
}
const openmoji = new Map((openmojiJson as OpenMojiEntry[]).map((entry) => [entry.hexcode, entry]));

/**
 * The letters and digraphs of each level. Up to level 5 this is the table of SPEC §6, and only a SPEC
 * change may change it. Of levels 6 and 7 the SPEC gives a sketch (6: Ą Ę Ł Ó Ś Ć Ń Ż Ź; 7: SZ CZ RŻ
 * RZ DZ DŹ DŻ CH), which would put Ś, Ć and Ź next to each other: the sub-levels mix the two lists.
 */
const SPEC_LETTERS_BY_LEVEL: readonly (readonly [LevelId, string])[] = [
  ['1', 'A O U I E Y'],
  ['2', 'M L'],
  ['2b', 'T P'],
  ['3', 'D W'],
  ['3b', 'K S'],
  ['4', 'B N R'],
  ['5', 'G Z J C H F'],
  ['6', 'Ł'],
  ['6b', 'Ó Ż'],
  ['6c', 'Ę'],
  ['6d', 'SZ Ń'],
  ['6e', 'Ą CZ'],
  ['7', 'Ś RZ'],
  ['7b', 'Ć DŻ'],
  ['7c', 'Ź DZ'],
  ['7d', 'CH DŹ'],
];
/** SPEC §6: visually similar letters that never share a level. */
const SIMILAR_LETTERS: readonly (readonly [string, string])[] = [
  ['B', 'D'],
  ['P', 'B'],
  ['M', 'N'],
];
/** Singular and plural forms in the data (G13: each pair shares one stem). */
const SINGULAR_PLURAL: readonly (readonly [string, string])[] = [
  ['KOT', 'KOTY'],
  ['LIS', 'LISY'],
  ['DOM', 'DOMY'],
  ['BUT', 'BUTY'],
  ['BANAN', 'BANANY'],
  ['ROWER', 'ROWERY'],
  ['BALON', 'BALONY'],
  ['ROBOT', 'ROBOTY'],
  ['MOTYL', 'MOTYLE'],
  ['SAMOLOT', 'SAMOLOTY'],
  ['TULIPAN', 'TULIPANY'],
  ['LAMA', 'LAMY'],
  ['ANANAS', 'ANANASY'],
  ['POMIDOR', 'POMIDORY'],
  ['GORYL', 'GORYLE'],
  ['JEŻ', 'JEŻE'],
  ['WĄŻ', 'WĘŻE'],
  ['ZĄB', 'ZĘBY'],
  ['KOŃ', 'KONIE'],
  ['SŁOŃ', 'SŁONIE'],
  ['OKO', 'OCZY'],
  ['MIŚ', 'MISIE'],
  ['GĘŚ', 'GĘSI'],
  ['GRZYB', 'GRZYBY'],
  ['LIŚĆ', 'LIŚCIE'],
  ['UCHO', 'USZY'],
  ['DZIECKO', 'DZIECI'],
];
/**
 * Syllables the program must never teach: after a right answer the child would hear a refusal („nie”,
 * „źle”, „leń”, „sio!”), and some syllables are rude words on their own.
 */
const NEVER_TAUGHT = 'NIE ŹLE LEŃ SIO SIU ŁAJ DUP CIP CIU KUP SIK SIKU PIER'.split(' ');

const { letters, smallLetters, syllables, looseSyllables, words, phonemes, steps } = curriculum;
const index = indexContent(curriculum);
const readingWords = words.filter((word) => word.role === 'reading');
const cueWords = words.filter((word) => word.role === 'cue');
const wordByText = new Map(words.map((word) => [word.text, word]));
const textOfItem = new Map<ItemId, string>([
  ...letters.map((letter): [ItemId, string] => [letter.id, letter.glyph]),
  ...[...syllables, ...looseSyllables].map(({ id, text }): [ItemId, string] => [id, text]),
]);
const levelOfItem = new Map<ItemId, LevelId>([
  ...letters.map((letter): [ItemId, LevelId] => [letter.id, letter.level]),
  ...syllables.map((syllable): [ItemId, LevelId] => [syllable.id, syllable.level]),
]);
const stepOfItem = new Map<ItemId, StepId>([
  ...letters.map((letter): [ItemId, StepId] => [letter.id, letter.step]),
  ...syllables.map((syllable): [ItemId, StepId] => [syllable.id, syllable.step]),
]);
const vowelIds = new Set<ItemId>(letters.filter((letter) => letter.vowel).map((l) => l.id));

const upTo = (level: LevelId, limit: LevelId): boolean => levelIndex(level) <= levelIndex(limit);
/** Graphemes of a step's letter, and spelling that its syllables teach (NI, the soft I). */
const taughtBy = (step: StepDef): string[] => {
  const glyph = step.letter === null ? undefined : index.letters.get(step.letter)?.glyph;
  return [...(glyph === undefined ? [] : [glyph]), ...step.teaches];
};
const glyphsUpTo = (limit: LevelId): Set<string> =>
  new Set(steps.filter((step) => upTo(step.level, limit)).flatMap(taughtBy));
/** Pronunciation that differs from the spelling: from level 6 on the child meets it in words. */
const warningsOn = (text: string, level: LevelId): string[] =>
  pronunciationWarnings(text).filter(
    (warning) =>
      levelIndex(level) < levelIndex('6') ||
      !/^(final devoicing|voicing assimilation|N before)/.test(warning),
  );
const highest = (levels: readonly LevelId[]): LevelId =>
  levels.reduce((a, b) => (levelIndex(b) > levelIndex(a) ? b : a), LEVEL_ORDER[0] ?? '0');
const lowest = (levels: readonly LevelId[]): LevelId =>
  levels.reduce((a, b) => (levelIndex(b) < levelIndex(a) ? b : a), LEVEL_ORDER.at(-1) ?? '5');

describe('the curriculum as a whole', () => {
  it('holds the whole R1 draft except LALA, which has no picture, and levels 6 and 7', () => {
    const upToLevel5 = <T extends { level: LevelId }>(list: readonly T[]) =>
      list.filter((item) => upTo(item.level, '5')).length;
    expect({
      letters: upToLevel5(letters),
      steps: upToLevel5(steps),
      syllables: upToLevel5(syllables),
      readingWords: upToLevel5(readingWords),
    }).toEqual({ letters: 23, steps: 25, syllables: 103, readingWords: 72 });
    expect({
      letters: letters.length,
      steps: steps.length,
      openSyllables: syllables.filter((syllable) => syllable.kind === 'open').length,
      closedSyllables: syllables.filter((syllable) => syllable.kind === 'closed').length,
      readingWords: readingWords.length,
      cueWords: cueWords.length,
      phonemes: phonemes.length,
    }).toEqual({
      letters: 39,
      steps: 51,
      openSyllables: 137,
      closedSyllables: 20,
      readingWords: 252,
      cueWords: 12,
      phonemes: 5,
    });
    // every letter of the Polish alphabet (Q, V and X stand only in foreign words)
    const alphabet = new Set(letters.flatMap((letter) => [...letter.glyph]));
    expect([...alphabet].sort((a, b) => a.localeCompare(b, 'pl')).join('')).toBe(
      'AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ',
    );
    expect(curriculum.levelOrder).toEqual(LEVEL_ORDER);
  });

  it('builds every id from its text, once', () => {
    const violations: string[] = [];
    const ids = [
      ...[...letters, ...smallLetters, ...syllables, ...looseSyllables],
      ...[...words, ...phonemes, ...steps],
    ].map((item) => item.id);
    for (const id of new Set(ids)) {
      const count = ids.filter((other) => other === id).length;
      if (count > 1) violations.push(`${id}: used ${count} times`);
    }
    for (const letter of letters) {
      if (letter.id !== `letter:${letter.glyph.toLowerCase()}`) violations.push(`${letter.id}: id`);
      if (letter.phoneme !== phonemeOf(letter.glyph)) violations.push(`${letter.id}: phoneme`);
    }
    for (const syllable of [...syllables, ...looseSyllables]) {
      if (syllable.id !== `syl:${syllable.text.toLowerCase()}`) {
        violations.push(`${syllable.id}: id`);
      }
      if (syllable.graphemes.join(' ') !== toGraphemes(syllable.text).join(' ')) {
        violations.push(`${syllable.id}: graphemes ${syllable.graphemes.join(' ')}`);
      }
    }
    for (const word of words) {
      if (word.id !== `word:${asciiSlug(word.text)}`) violations.push(`${word.id}: id`);
      if (word.text !== word.text.normalize('NFC') || word.text !== word.text.toUpperCase()) {
        violations.push(`${word.id}: text is not uppercase NFC`);
      }
      if (word.graphemes.join(' ') !== toGraphemes(word.text).join(' ')) {
        violations.push(`${word.id}: graphemes ${word.graphemes.join(' ')}`);
      }
      if (!/^[a-z0-9]+$/.test(word.stem)) violations.push(`${word.id}: stem "${word.stem}"`);
    }
    for (const phoneme of phonemes) {
      if (phoneme.id !== `phon:${phoneme.phoneme}`) violations.push(`${phoneme.id}: id`);
    }
    for (const step of steps) {
      if (!/^step:[a-z0-9-]+$/.test(step.id)) violations.push(`${step.id}: id`);
    }
    expect(violations).toEqual([]);
  });
});

describe('letters and steps (SPEC §6, G7, G10, G12)', () => {
  it('teaches the letters and digraphs on their levels (SPEC §6)', () => {
    const expected = SPEC_LETTERS_BY_LEVEL.flatMap(([level, glyphs]) =>
      glyphs.split(' ').map((glyph) => `${glyph} on ${level}`),
    );
    const actual = letters.map((letter) => `${letter.glyph} on ${letter.level}`);
    expect(actual.sort()).toEqual(expected.sort());
  });

  it('marks the vowels and the continuants (G10)', () => {
    const glyphs = (filter: (vowel: boolean, continuant: boolean) => boolean): string[] =>
      letters
        .filter((letter) => filter(letter.vowel, letter.continuant))
        .map((letter) => letter.glyph)
        .sort();
    expect(glyphs((vowel) => vowel)).toEqual([...'AEIOUYÓĄĘ'].sort());
    // a held Ł would be „uuu”
    expect(glyphs((_, continuant) => continuant)).toEqual(
      [...'AEFHIJLMNORSUWYZÓĄĘŃŚŹŻ', 'SZ', 'RZ', 'CH'].sort(),
    );
  });

  it('introduces every letter in exactly one step, the vowels of level 1 alone, levels never going down', () => {
    const violations: string[] = [];
    steps.forEach((step, position) => {
      const previous = steps[position - 1];
      if (previous !== undefined && levelIndex(step.level) < levelIndex(previous.level)) {
        violations.push(`${step.id}: level ${step.level} after ${previous.level}`);
      }
      const alone = step.syllables.length === 0;
      if (alone !== (step.level === '1' || step.small.length > 0)) {
        violations.push(`${step.id}: ${alone ? 'no' : 'has'} syllables on level ${step.level}`);
      }
      const letter = step.letter === null ? undefined : index.letters.get(step.letter);
      // Ń and NI, Ś and SI are one sound; the soft I has no letter of its own
      for (const spelling of step.teaches) {
        const own = spelling === SOFT_I ? undefined : phonemeOf(spelling);
        if (own !== letter?.phoneme) violations.push(`${step.id}: teaches ${spelling}`);
      }
      if (step.letter === null) return;
      if (letter?.step !== step.id || letter.level !== step.level) {
        violations.push(`${step.id}: ${step.letter} is not its letter`);
      }
      if (step.level === '1' && letter?.vowel !== true) violations.push(`${step.id}: no vowel`);
    });
    for (const letter of letters) {
      const count = steps.filter((step) => step.letter === letter.id).length;
      if (count !== 1) violations.push(`${letter.id}: introduced by ${count} steps`);
    }
    expect(violations).toEqual([]);
  });

  it('never puts similar letters on one level (SPEC §6: B/D, P/B, M/N)', () => {
    const violations = SIMILAR_LETTERS.flatMap(([a, b]) => {
      const levelA = index.lettersByGlyph.get(a)?.level;
      const levelB = index.lettersByGlyph.get(b)?.level;
      return levelA === undefined || levelA === levelB ? [`${a}/${b} on level ${levelA}`] : [];
    });
    expect(violations).toEqual([]);
  });

  it('never teaches signs that look or sound alike in adjacent steps, nor on one level after 5 (G12)', () => {
    expect(curriculum.visualPairs).toContainEqual(['C', 'G']);
    // ł comes with Ł, in the same step
    const small = new Map([
      ...letters.map(({ glyph, step }) => [glyph.toLowerCase(), step] as const),
      ...smallLetters.map(({ glyph, step }) => [glyph, step] as const),
    ]);
    const stepOf = (grapheme: string) =>
      steps.findIndex(
        (step) => taughtBy(step).includes(grapheme) || small.get(grapheme) === step.id,
      );
    const pairs = [...index.similar].flatMap(([a, others]) => [...others].map((b) => [a, b]));
    expect(pairs.length).toBeGreaterThan(100);
    const violations = pairs.flatMap(([a = '', b = '']) => {
      const [one, other] = [stepOf(a), stepOf(b)];
      const [first, second] = [steps[one], steps[other]];
      if (first === undefined || second === undefined) return [`${a}/${b}: no step`];
      if (Math.abs(one - other) <= 1) return [`${a}/${b}: ${first.id} next to ${second.id}`];
      const oneLevel = first.level === second.level && !upTo(first.level, '5');
      return oneLevel ? [`${a}/${b}: both on level ${first.level}`] : [];
    });
    expect(violations).toEqual([]);
  });

  it('knows every pair of a letter and its marked form, and of a digraph and its letters', () => {
    const plain = (text: string) => text.replace(/Ł/g, 'L').normalize('NFD').replace(/\p{M}/gu, '');
    const glyphs = letters.map((letter) => letter.glyph);
    const missing = glyphs.flatMap((a) =>
      glyphs
        .filter((b) => a !== b && (plain(a) === plain(b) || (a.length > 1 && a.includes(b))))
        .filter((b) => index.similar.get(a)?.has(b) !== true)
        .map((b) => `${a}/${b}`),
    );
    expect(missing).toEqual([]);
  });
});

describe('small letters (Z5, G12; SPEC §11: after level 5)', () => {
  it('teaches the small shape of every letter of levels 1-5 once, on levels of its own', () => {
    const basic = letters.filter((letter) => upTo(letter.level, '5'));
    expect(smallLetters.map(({ glyph }) => glyph).sort()).toEqual(
      basic.map(({ glyph }) => glyph.toLowerCase()).sort(),
    );
    const violations = smallLetters.flatMap(({ id, glyph, letter, level, step }) => {
      const found: string[] = [];
      if (id !== `small:${glyph}`) found.push(`${id}: id`);
      if (index.letters.get(letter)?.glyph !== glyph.toUpperCase()) found.push(`${id}: ${letter}`);
      if (upTo(level, '5') || !upTo(level, '5e')) found.push(`${id}: level ${level}`);
      const listed = steps.filter((other) => other.small.includes(id)).map((other) => other.id);
      if (listed.join() !== step) found.push(`${id}: listed in ${listed.join(', ')}`);
      if (index.steps.get(step)?.level !== level) found.push(`${id}: ${step} is on another level`);
      return found;
    });
    expect(violations).toEqual([]);
  });

  it('gives them steps with nothing else to learn', () => {
    const steps5 = steps.filter((step) => step.small.length > 0);
    expect(steps5.map(({ level }) => level).join(' ')).toBe('5b 5b 5c 5c 5d 5d 5e 5e');
    const mixed = steps5.filter((s) => s.letter !== null || s.syllables.length + s.teaches.length);
    expect(mixed).toEqual([]);
  });

  it('leaves no text in capitals for good: Ł, SZ and NI are made of small letters taught before', () => {
    const taught = new Set(smallLetters.map(({ glyph }) => glyph));
    const spelling = steps.flatMap(taughtBy).filter((text) => text !== SOFT_I);
    expect(spelling.length).toBeGreaterThan(39);
    const missing = spelling.flatMap((text) =>
      [...asciiSlug(text)].filter((char) => !taught.has(char)).map((char) => `${text}: ${char}`),
    );
    expect(missing).toEqual([]);
  });

  it('lets the child read whole words soon: the first after two steps, a third after five', () => {
    const early = readingWords.filter((word) => upTo(word.level, '5'));
    const readableAfter = (count: number): number => {
      const met = new Set(
        steps
          .filter((s) => s.small.length > 0)
          .slice(0, count)
          .flatMap((s) => s.small),
      );
      return early.filter(({ text }) => [...text.toLowerCase()].every((c) => met.has(`small:${c}`)))
        .length;
    };
    expect(readableAfter(3)).toBeGreaterThanOrEqual(10);
    expect(readableAfter(5)).toBeGreaterThanOrEqual(30);
    expect(readableAfter(8)).toBe(early.length);
  });
});

describe('syllables (G2, G7, G11, M5)', () => {
  it('puts every syllable in exactly one step, on the level of that step', () => {
    const violations: string[] = [];
    for (const syllable of syllables) {
      const listedIn = steps.filter((step) => step.syllables.includes(syllable.id));
      if (listedIn.length !== 1 || listedIn[0]?.id !== syllable.step) {
        violations.push(`${syllable.id}: listed in ${listedIn.map((step) => step.id).join(', ')}`);
      }
      if (index.steps.get(syllable.step)?.level !== syllable.level) {
        violations.push(`${syllable.id}: level ${syllable.level} differs from ${syllable.step}`);
      }
    }
    for (const step of steps) {
      for (const id of step.syllables) {
        if (!index.syllables.has(id)) violations.push(`${step.id}: unknown syllable ${id}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('slides two parts that join into the syllable (E4), and sound like it unless an I softens', () => {
    const violations: string[] = [];
    for (const { text, kind, blend, step } of syllables) {
      const parts = blend.map((part) => textOfItem.get(part) ?? '?');
      if (parts.join('') !== text) violations.push(`${text}: written from ${parts.join(' + ')}`);
      const sounds = parts.map(soundsOf).join(' ');
      // S + I is „śi”, PI + E is „pie”: only where the step teaches the soft I or its group
      const softened = (index.steps.get(step)?.teaches ?? []).length > 0 && /I/.test(text);
      if (sounds !== soundsOf(text) && !softened) {
        violations.push(`${text}: ${parts.join(' + ')} is "${sounds}"`);
      }
      if ((kind === 'open') !== VOWELS.has(text.slice(-1))) violations.push(`${text}: ${kind}`);
      // a taught syllable is said as it is written
      for (const warning of pronunciationWarnings(text)) violations.push(`${text}: ${warning}`);
    }
    expect(violations).toEqual([]);
  });

  it('teaches no syllable that is a word of refusal or a rude one', () => {
    const taught = new Set(syllables.map((syllable) => syllable.text));
    expect(NEVER_TAUGHT.filter((text) => taught.has(text))).toEqual([]);
  });

  it('keeps to consonant + vowel before level 5, and to three sounds after it', () => {
    const shapeOf = (graphemes: readonly string[]) =>
      withoutSoftI(graphemes)
        .map((grapheme) => (VOWELS.has(grapheme) ? 'V' : 'C'))
        .join('');
    // 'C': a soft group alone is a syllable (NI, SI)
    const allowed = (level: LevelId): readonly string[] =>
      upTo(level, '4') ? ['CV'] : upTo(level, '5') ? ['CV', 'CVC'] : ['C', 'CV', 'CVC', 'CCV'];
    const violations = syllables
      .filter(({ level, graphemes }) => !allowed(level).includes(shapeOf(graphemes)))
      .map(({ text, level, graphemes }) => `${text} (level ${level}): ${shapeOf(graphemes)}`);
    expect(violations).toEqual([]);
  });

  it('puts only syllables with what the step teaches into it: its letter, NI, the soft I', () => {
    const violations: string[] = [];
    for (const step of steps) {
      const own = taughtBy(step);
      if (own.length === 0) continue;
      const shown = new Set<string>();
      for (const id of step.syllables) {
        const syllable = index.syllables.get(id);
        const text = syllable?.text ?? id;
        const has = own.filter((spelling) =>
          spelling === SOFT_I ? softens(text) : syllable?.graphemes.includes(spelling),
        );
        if (has.length === 0) violations.push(`${step.id}: ${text} without ${own.join(', ')}`);
        for (const spelling of has) shown.add(spelling);
      }
      if (step.syllables.length === 0) continue;
      for (const spelling of own) {
        if (!shown.has(spelling)) violations.push(`${step.id}: no syllable with ${spelling}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('makes every syllable decodable on its level, from items of its own step or earlier', () => {
    const violations: string[] = [];
    for (const syllable of syllables) {
      for (const violation of decodingViolations(syllable.text, glyphsUpTo(syllable.level))) {
        violations.push(`${syllable.text} (level ${syllable.level}): ${violation}`);
      }
      const own = index.stepOrder.get(syllable.step) ?? -1;
      for (const part of syllable.blend) {
        const partStep = stepOfItem.get(part);
        const position = partStep === undefined ? undefined : index.stepOrder.get(partStep);
        if (position === undefined || position > own) {
          violations.push(
            `${syllable.text}: blend part ${part} is not introduced by ${syllable.step}`,
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('leaves an open syllable out of a family only for a recorded reason, levels 2-5 (G2, G7)', () => {
    const violations: string[] = [];
    const allGlyphs = glyphsUpTo('5');
    const vowels = letters.filter((letter) => letter.vowel && letter.level === '1');
    for (const step of steps.filter((s) => upTo(s.level, '5') && s.level !== '1')) {
      const consonant = step.letter === null ? undefined : index.letters.get(step.letter);
      if (consonant === undefined) continue;
      for (const vowel of vowels) {
        const text = consonant.glyph + vowel.glyph;
        const listed = step.syllables.includes(`syl:${text.toLowerCase()}`);
        const soft = decodingViolations(text, allGlyphs).length > 0;
        const reason = UNUSUAL_OPEN_SYLLABLES[text];
        if (listed && soft) violations.push(`${text}: listed, but soft (G2)`);
        if (listed && reason !== undefined) violations.push(`${text}: listed, but ${reason}`);
        if (!listed && !soft && reason === undefined) {
          violations.push(`family ${consonant.glyph} leaves out ${text} without a reason`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});

describe('reading words (G1, G2, G11)', () => {
  it('has 60-100 reading words on levels 2-5 (SPEC §6), none earlier', () => {
    const mvp = readingWords.filter((word) => upTo(word.level, '5'));
    expect(mvp.length).toBeGreaterThanOrEqual(60);
    expect(mvp.length).toBeLessThanOrEqual(100);
    const early = readingWords.filter((word) => levelIndex(word.level) < levelIndex('2'));
    expect(early.map((word) => word.text)).toEqual([]);
  });

  it('makes every reading word decodable on its level', () => {
    const violations = readingWords.flatMap((word) =>
      decodingViolations(word.text, glyphsUpTo(word.level)).map(
        (violation) => `${word.text} (level ${word.level}): ${violation}`,
      ),
    );
    expect(violations).toEqual([]);
  });

  it('puts every reading word on the first level where its letters and parts are known', () => {
    const violations: string[] = [];
    for (const word of readingWords) {
      const levels = (index.wordNeeds.get(word.id) ?? []).map((item) => levelOfItem.get(item));
      if (levels.length === 0) violations.push(`${word.text}: has a grapheme nobody teaches`);
      if (levels.includes(undefined)) violations.push(`${word.text}: needs an unknown item`);
      const first = highest(levels.filter((level) => level !== undefined));
      if (first !== word.level) {
        violations.push(`${word.text}: level ${word.level}, readable on ${first}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('lists the words of levels 6 and 7 under the step they wait for', () => {
    const order = Object.keys(LATER_WORDS).map((slug) => index.stepOrder.get(`step:${slug}`) ?? -1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order).toEqual(steps.flatMap(({ level }, i) => (upTo(level, '5e') ? [] : [i])));
    const violations = Object.entries(LATER_WORDS).flatMap(([slug, rows]) =>
      rows.flatMap(([tiles]) => {
        const needs = index.wordNeeds.get(`word:${asciiSlug(tiles)}`) ?? [];
        const last = Math.max(
          ...needs.map((need) => {
            const step = stepOfItem.get(need);
            return step === undefined ? -1 : (index.stepOrder.get(step) ?? -1);
          }),
        );
        const step = steps[last]?.id;
        return step === `step:${slug}` ? [] : [`${tiles}: under ${slug}, readable after ${step}`];
      }),
    );
    expect(violations).toEqual([]);
  });

  it('splits every reading word into parts that join back into the word', () => {
    const violations: string[] = [];
    for (const word of readingWords) {
      const joined = word.parts.map((part) => textOfItem.get(part) ?? '?').join('');
      if (joined !== word.text) violations.push(`${word.text}: parts join into ${joined}`);
      for (const part of word.parts) {
        // a consonant is a tile only next to the rest of a one-syllable word: KO + T, S + TO
        const alone = itemKindOf(part) === 'letter' && !vowelIds.has(part);
        const syllableCount = withoutSoftI(word.graphemes).filter(
          (grapheme, i, all) =>
            VOWELS.has(grapheme) ||
            (/^(SI|ZI|CI|NI|DZI)$/.test(grapheme) && !VOWELS.has(all[i + 1] ?? '')),
        ).length;
        if (alone && syllableCount !== 1) {
          violations.push(`${word.text}: one-letter part ${part} is not a vowel (G11)`);
        }
      }
      if (word.parts.length < 2) violations.push(`${word.text}: one tile, nothing to build (E6)`);
    }
    expect(violations).toEqual([]);
  });

  it('teaches every part of the words up to level 5; later ones may have loose syllables', () => {
    const loose = new Set<ItemId>(looseSyllables.map(({ id }) => id));
    const violations = readingWords
      .filter((word) => upTo(word.level, '5'))
      .flatMap((word) =>
        word.parts.filter((part) => loose.has(part)).map((part) => `${word.text}: ${part}`),
      );
    expect(violations).toEqual([]);
  });

  it('has every loose syllable in a word, and never one that the program teaches', () => {
    const used = new Set<ItemId>(readingWords.flatMap((word) => word.parts));
    const violations = looseSyllables.flatMap(({ id, text }) => [
      ...(used.has(id) ? [] : [`${text}: in no word`]),
      ...(index.syllables.has(id) ? [`${text}: taught too`] : []),
    ]);
    expect(violations).toEqual([]);
  });

  it('has no pronunciation traps (G2); from level 6 on a consonant may sound other than written', () => {
    const violations = readingWords.flatMap((word) =>
      warningsOn(word.text, word.level).map((warning) => `${word.text}: ${warning}`),
    );
    expect(violations).toEqual([]);
  });
});

describe('cue words (G3, G8)', () => {
  const cueUses = (word: WordDef): LevelId[] => [
    ...phonemes.filter((phoneme) => phoneme.cueWords.includes(word.id)).map((): LevelId => '0'),
    ...letters
      .filter(
        (letter) =>
          letter.cueWord === word.id || (index.e3CueWords.get(letter.id) ?? []).includes(word.id),
      )
      .map((letter) => letter.level),
  ];

  it('never displays a cue word: no parts, never in E7, always used as a cue', () => {
    const violations: string[] = [];
    for (const word of cueWords) {
      if (word.parts.length > 0) violations.push(`${word.text}: a cue word has parts`);
      if (word.e7Eligible) violations.push(`${word.text}: a cue word is e7Eligible`);
      if (cueUses(word).length === 0) violations.push(`${word.text}: never used as a cue`);
    }
    expect(violations).toEqual([]);
  });

  it('puts every cue word on the level where it is first heard', () => {
    const violations: string[] = [];
    for (const word of cueWords) {
      const first = lowest(cueUses(word));
      if (first !== word.level) {
        violations.push(`${word.text}: level ${word.level}, first used on ${first}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("starts every key word and E0 word with its letter's sound; Ó, Ę, Ą, Ń and Ć stand inside", () => {
    const violations: string[] = [];
    const check = (wordId: WordId, phoneme: string, glyph: string | null, use: string): void => {
      const word = index.words.get(wordId);
      if (word === undefined) violations.push(`${use}: unknown word ${wordId}`);
      else if (word.firstSound !== phoneme) {
        violations.push(`${use}: ${word.text} starts with ${word.firstSound ?? 'no single sound'}`);
      } else if (glyph !== null && word.graphemes[0] !== glyph) {
        violations.push(`${use}: ${word.text} does not start with ${glyph}`);
      }
    };
    // no word a child knows begins with these
    const inside = new Set(['Ó', 'Ę', 'Ą', 'Ń', 'Ć']);
    for (const letter of letters) {
      if (letter.cueWord === null) {
        if (letter.glyph !== 'Y') violations.push(`${letter.id}: no key word`);
      } else if (inside.has(letter.glyph)) {
        const word = index.words.get(letter.cueWord);
        const times = word?.graphemes.filter((grapheme) => grapheme === letter.glyph).length;
        if (times !== 1) violations.push(`${letter.id}: ${letter.glyph} in ${word?.text}`);
      } else check(letter.cueWord, letter.phoneme, letter.glyph, letter.id);
    }
    if (phonemes.length < 3) violations.push(`only ${phonemes.length} E0 phonemes`);
    for (const phoneme of phonemes) {
      if (phoneme.cueWords.length < 2) violations.push(`${phoneme.id}: fewer than 2 words (G8)`);
      for (const wordId of phoneme.cueWords) check(wordId, phoneme.phoneme, null, phoneme.id);
    }
    const vowels = letters.filter((letter) => letter.vowel && upTo(letter.level, '1'));
    for (const vowel of vowels.filter((letter) => letter.glyph !== 'Y')) {
      if ((index.e3CueWords.get(vowel.id) ?? []).length === 0) {
        violations.push(`${vowel.id}: no E3 word on level 1 (G8)`);
      }
    }
    expect(violations).toEqual([]);
  });
});

describe('pictures and stems (G13, G14)', () => {
  it('draws every word with an OpenMoji 17.0.0 picture from the devDependency', () => {
    const violations: string[] = [];
    for (const word of words) {
      const picture = wordPictures.get(word.id);
      if (picture === undefined) {
        violations.push(`${word.text}: no picture`);
        continue;
      }
      if (picture.hexcode !== word.image) violations.push(`${word.text}: image ${word.image}`);
      const entry = openmoji.get(picture.hexcode);
      if (entry === undefined) {
        violations.push(`${word.text}: ${picture.hexcode} is not in OpenMoji 17.0.0`);
        continue;
      }
      if (entry.annotation !== picture.annotation) {
        violations.push(`${word.text}: ${picture.hexcode} is "${entry.annotation}"`);
      }
      if (entry.skintone !== '') {
        violations.push(`${word.text}: ${picture.hexcode} has a skin tone`);
      }
    }
    if (wordPictures.size !== words.length) {
      violations.push(`${wordPictures.size} pictures for ${words.length} words`);
    }
    expect(violations).toEqual([]);
  });

  it('gives singular and plural forms one stem id', () => {
    const violations: string[] = [];
    for (const [singular, plural] of SINGULAR_PLURAL) {
      const one = wordByText.get(singular);
      const many = wordByText.get(plural);
      if (one === undefined || many === undefined) {
        violations.push(`${singular}/${plural}: missing`);
        continue;
      }
      if (one.number !== 'sg' || many.number !== 'pl') {
        violations.push(`${singular}/${plural}: number`);
      }
      if (one.stem !== many.stem) {
        violations.push(`${singular}/${plural}: ${one.stem} vs ${many.stem}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('lists every regular singular/plural pair of the data in SINGULAR_PLURAL', () => {
    const listed = new Set(SINGULAR_PLURAL.map(([singular, plural]) => `${singular}/${plural}`));
    const unlisted: string[] = [];
    for (const one of words.filter((word) => word.number === 'sg')) {
      const plurals = [one.text, one.text.slice(0, -1)].flatMap((base) =>
        ['Y', 'E', 'I'].map((ending) => base + ending),
      );
      for (const many of words.filter((word) => word.number === 'pl')) {
        const pair = `${one.text}/${many.text}`;
        if (plurals.includes(many.text) && !listed.has(pair)) unlisted.push(pair);
      }
    }
    expect(unlisted).toEqual([]);
  });

  it('never shares a picture between stems, and never draws one stem twice the same way', () => {
    const violations: string[] = [];
    for (const a of words) {
      for (const b of words) {
        if (a.id >= b.id || a.image !== b.image) continue;
        if (a.stem !== b.stem) violations.push(`${a.text}/${b.text}: one picture, two stems`);
        else if (wordPictures.get(a.id)?.copies === wordPictures.get(b.id)?.copies) {
          violations.push(`${a.text}/${b.text}: same stem, identical picture`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('lists picture conflicts only between E7 words of different stems (RYBA and REKINY, G14), once', () => {
    expect(curriculum.pictureConflicts).toContainEqual(['word:ryba', 'word:rekiny']);
    const pairs = curriculum.pictureConflicts.map((pair) => [...pair].sort().join('/'));
    expect(pairs.filter((pair, i) => pairs.indexOf(pair) !== i)).toEqual([]);
    const violations = curriculum.pictureConflicts.flatMap(([a, b]) => {
      const one = index.words.get(a);
      const other = index.words.get(b);
      if (one === undefined || other === undefined) return [`${a}/${b}: unknown word`];
      if (!one.e7Eligible || !other.e7Eligible) return [`${a}/${b}: not both e7Eligible`];
      return one.stem === other.stem ? [`${a}/${b}: one stem (already kept apart)`] : [];
    });
    expect(violations).toEqual([]);
  });
});

describe('coverage per level (G4)', () => {
  it('has material for E5 and E6 from level 2 and for E7 from level 2b', () => {
    const violations: string[] = [];
    for (const level of LEVEL_ORDER.slice(levelIndex('2'))) {
      const syllablesSoFar = syllables.filter((syllable) => upTo(syllable.level, level)).length;
      const wordsSoFar = readingWords.filter((word) => upTo(word.level, level));
      const e6Words = wordsSoFar.filter((word) => word.parts.length >= 2).length;
      const e7Words = wordsSoFar.filter((word) => word.e7Eligible);
      const e7Pictures = Math.min(
        new Set(e7Words.map((word) => word.image)).size,
        new Set(e7Words.map((word) => word.stem)).size,
      );
      if (syllablesSoFar < 2) violations.push(`level ${level}: ${syllablesSoFar} syllables for E5`);
      if (e6Words < 1) violations.push(`level ${level}: no word of 2+ parts for E6`);
      if (upTo('2b', level) && e7Pictures < 3) {
        violations.push(`level ${level}: ${e7Pictures} distinct E7 pictures and stems (need 3)`);
      }
    }
    expect(violations).toEqual([]);
  });
});
