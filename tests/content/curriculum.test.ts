// @vitest-environment node
import openmojiJson from 'openmoji/data/openmoji.json';
import { describe, expect, it } from 'vitest';
import { curriculum, wordPictures } from '../../src/content/curriculum';
import {
  UNUSUAL_OPEN_SYLLABLES,
  asciiSlug,
  decodingViolations,
  pronunciationWarnings,
  toGraphemes,
} from '../../src/content/graphemes';
import { LEVEL_ORDER, indexContent, itemKindOf, levelIndex } from '../../src/content/index';
import type { ItemId, LevelId, StepId, WordDef, WordId } from '../../src/content/types';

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

/** SPEC §6: the letters of each level. Only a SPEC change may change this table. */
const SPEC_LETTERS_BY_LEVEL: readonly (readonly [LevelId, string])[] = [
  ['1', 'AOUIEY'],
  ['2', 'ML'],
  ['2b', 'TP'],
  ['3', 'DW'],
  ['3b', 'KS'],
  ['4', 'BNR'],
  ['5', 'GZJCHF'],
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
];

const { letters, syllables, words, phonemes, steps } = curriculum;
const index = indexContent(curriculum);
const readingWords = words.filter((word) => word.role === 'reading');
const cueWords = words.filter((word) => word.role === 'cue');
const wordByText = new Map(words.map((word) => [word.text, word]));
const textOfItem = new Map<ItemId, string>([
  ...letters.map((letter): [ItemId, string] => [letter.id, letter.glyph]),
  ...syllables.map((syllable): [ItemId, string] => [syllable.id, syllable.text]),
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
const glyphsUpTo = (limit: LevelId): Set<string> =>
  new Set(letters.filter((letter) => upTo(letter.level, limit)).map((letter) => letter.glyph));
const highest = (levels: readonly LevelId[]): LevelId =>
  levels.reduce((a, b) => (levelIndex(b) > levelIndex(a) ? b : a), LEVEL_ORDER[0] ?? '0');
const lowest = (levels: readonly LevelId[]): LevelId =>
  levels.reduce((a, b) => (levelIndex(b) < levelIndex(a) ? b : a), LEVEL_ORDER.at(-1) ?? '5');

describe('the curriculum as a whole', () => {
  it('holds the whole R1 draft except LALA, which has no picture', () => {
    expect({
      letters: letters.length,
      steps: steps.length,
      openSyllables: syllables.filter((syllable) => syllable.kind === 'open').length,
      closedSyllables: syllables.filter((syllable) => syllable.kind === 'closed').length,
      readingWords: readingWords.length,
      cueWords: cueWords.length,
      phonemes: phonemes.length,
    }).toEqual({
      letters: 23,
      steps: 25,
      openSyllables: 88,
      closedSyllables: 15,
      readingWords: 72,
      cueWords: 28,
      phonemes: 5,
    });
    expect(curriculum.levelOrder).toEqual(LEVEL_ORDER);
  });

  it('builds every id from its text, once', () => {
    const violations: string[] = [];
    const ids = [...letters, ...syllables, ...words, ...phonemes, ...steps].map((item) => item.id);
    for (const id of new Set(ids)) {
      const count = ids.filter((other) => other === id).length;
      if (count > 1) violations.push(`${id}: used ${count} times`);
    }
    for (const letter of letters) {
      if (letter.id !== `letter:${letter.glyph.toLowerCase()}`) violations.push(`${letter.id}: id`);
      if (letter.phoneme !== letter.glyph.toLowerCase()) violations.push(`${letter.id}: phoneme`);
    }
    for (const syllable of syllables) {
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
  it('teaches the 23 MVP letters on their SPEC §6 levels', () => {
    const expected = SPEC_LETTERS_BY_LEVEL.flatMap(([level, glyphs]) =>
      Array.from(glyphs, (glyph) => `${glyph} on ${level}`),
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
    expect(glyphs((vowel) => vowel)).toEqual([...'AEIOUY']);
    expect(glyphs((_, continuant) => continuant)).toEqual([...'AEFHIJLMNORSUWYZ']);
  });

  it('introduces every letter in exactly one step, vowels first, levels never going down', () => {
    const violations: string[] = [];
    const firstNonVowel = steps.findIndex((step) => step.kind !== 'vowel');
    steps.forEach((step, position) => {
      const previous = steps[position - 1];
      if (previous !== undefined && levelIndex(step.level) < levelIndex(previous.level)) {
        violations.push(`${step.id}: level ${step.level} after ${previous.level}`);
      }
      if (step.kind === 'vowel' && position > firstNonVowel) {
        violations.push(`${step.id}: vowel step after a consonant or closed step`);
      }
      if (step.kind === 'closed') {
        if (step.letter !== null) violations.push(`${step.id}: a closed step introduces a letter`);
        if (step.syllables.length === 0) violations.push(`${step.id}: no syllables`);
        return;
      }
      const letter = step.letter === null ? undefined : index.letters.get(step.letter);
      if (letter === undefined) {
        violations.push(`${step.id}: no letter`);
        return;
      }
      if (letter.step !== step.id) {
        violations.push(`${step.id}: ${letter.id} points to ${letter.step}`);
      }
      if (letter.level !== step.level) {
        violations.push(`${step.id}: level differs from ${letter.id}`);
      }
      if (letter.vowel !== (step.kind === 'vowel')) {
        violations.push(`${step.id}: kind ${step.kind}`);
      }
      if (step.kind === 'vowel' && step.syllables.length > 0) {
        violations.push(`${step.id}: a vowel step has syllables`);
      }
      if (step.kind === 'consonant' && step.syllables.length === 0) {
        violations.push(`${step.id}: a consonant step without a syllable family`);
      }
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

  it('never introduces visually similar letters in adjacent steps (G12: C and G)', () => {
    expect(curriculum.visualPairs).toContainEqual(['letter:c', 'letter:g']);
    const violations = curriculum.visualPairs.flatMap(([a, b]) => {
      const stepA = index.letters.get(a)?.step;
      const stepB = index.letters.get(b)?.step;
      const positionA = stepA === undefined ? undefined : index.stepOrder.get(stepA);
      const positionB = stepB === undefined ? undefined : index.stepOrder.get(stepB);
      if (positionA === undefined || positionB === undefined) return [`${a}/${b}: no step`];
      return Math.abs(positionA - positionB) <= 1 ? [`${a}/${b}: ${stepA} next to ${stepB}`] : [];
    });
    expect(violations).toEqual([]);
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

  it('builds open syllables as consonant + vowel and closed ones as open syllable + final letter', () => {
    const violations: string[] = [];
    for (const syllable of syllables) {
      const step = index.steps.get(syllable.step);
      const lower = syllable.graphemes.map((grapheme) => grapheme.toLowerCase());
      const shape = syllable.graphemes
        .map((grapheme) => (index.lettersByGlyph.get(grapheme)?.vowel === true ? 'V' : 'C'))
        .join('');
      const [first, second] = syllable.blend;
      if (syllable.kind === 'open') {
        if (shape !== 'CV') violations.push(`${syllable.text}: open syllable of shape ${shape}`);
        if (step?.kind !== 'consonant' || step.letter !== first) {
          violations.push(`${syllable.text}: not in the family of its consonant`);
        }
        if (first !== `letter:${lower[0]}` || second !== `letter:${lower[1]}`) {
          violations.push(`${syllable.text}: blend ${first} + ${second}`);
        }
      } else {
        if (shape !== 'CVC') violations.push(`${syllable.text}: closed syllable of shape ${shape}`);
        if (step?.kind !== 'closed') violations.push(`${syllable.text}: not in a closed step`);
        if (syllable.level !== '5') violations.push(`${syllable.text}: closed before level 5`);
        if (first !== `syl:${lower[0]}${lower[1]}` || second !== `letter:${lower[2]}`) {
          violations.push(`${syllable.text}: blend ${first} + ${second}`);
        }
      }
      for (const warning of pronunciationWarnings(syllable.text)) {
        violations.push(`${syllable.text}: ${warning}`);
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

  it('leaves an open syllable out of a family only for a recorded reason (G2, G7)', () => {
    const violations: string[] = [];
    const allGlyphs = new Set(letters.map((letter) => letter.glyph));
    const vowels = letters.filter((letter) => letter.vowel);
    for (const step of steps.filter((s) => s.kind === 'consonant')) {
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
  it('has 60-100 reading words (SPEC §6), from level 2 on', () => {
    expect(readingWords.length).toBeGreaterThanOrEqual(60);
    expect(readingWords.length).toBeLessThanOrEqual(100);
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
      const levels: LevelId[] = [];
      for (const item of [
        ...word.graphemes.map((grapheme) => index.lettersByGlyph.get(grapheme)?.id),
        ...word.parts,
      ]) {
        const level = item === undefined ? undefined : levelOfItem.get(item);
        if (level === undefined) {
          violations.push(`${word.text}: ${item ?? 'a grapheme'} is unknown`);
        } else {
          levels.push(level);
        }
      }
      const first = highest(levels);
      if (first !== word.level) {
        violations.push(`${word.text}: level ${word.level}, readable on ${first}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('splits every reading word into parts that join back into the word', () => {
    const violations: string[] = [];
    for (const word of readingWords) {
      const joined = word.parts.map((part) => textOfItem.get(part) ?? '?').join('');
      if (joined !== word.text) violations.push(`${word.text}: parts join into ${joined}`);
      for (const part of word.parts) {
        if (itemKindOf(part) === 'letter' && !vowelIds.has(part)) {
          violations.push(`${word.text}: one-letter part ${part} is not a vowel (G11)`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('uses only syllables from the level lists, introduced by the word level', () => {
    const violations: string[] = [];
    for (const word of readingWords) {
      for (const part of word.parts) {
        const level = levelOfItem.get(part);
        if (level === undefined) violations.push(`${word.text}: ${part} is in no level list`);
        else if (!upTo(level, word.level)) {
          violations.push(`${word.text} (level ${word.level}): ${part} is on level ${level}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('has no pronunciation traps (G2: none needs a justification today)', () => {
    const violations = readingWords.flatMap((word) =>
      pronunciationWarnings(word.text).map((warning) => `${word.text}: ${warning}`),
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

  it("starts every key word and E0 word with its letter's sound", () => {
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
    for (const letter of letters) {
      if (letter.cueWord !== null) check(letter.cueWord, letter.phoneme, letter.glyph, letter.id);
      else if (letter.glyph !== 'Y') violations.push(`${letter.id}: no key word`);
    }
    if (phonemes.length < 3) violations.push(`only ${phonemes.length} E0 phonemes`);
    for (const phoneme of phonemes) {
      if (phoneme.cueWords.length < 2) violations.push(`${phoneme.id}: fewer than 2 words (G8)`);
      for (const wordId of phoneme.cueWords) check(wordId, phoneme.phoneme, null, phoneme.id);
    }
    for (const vowel of letters.filter((letter) => letter.vowel && letter.glyph !== 'Y')) {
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

  it('lists picture conflicts only between E7 words of different stems (RYBA and REKINY, G14)', () => {
    expect(curriculum.pictureConflicts).toContainEqual(['word:ryba', 'word:rekiny']);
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
