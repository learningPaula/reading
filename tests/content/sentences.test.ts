// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import {
  SOFT_I,
  VOWELS,
  decodingViolations,
  hasCluster,
  inSentenceCase,
  phonemeOf,
  sentenceViolations,
  softens,
  toGraphemes,
} from '../../src/content/graphemes';
import { indexContent } from '../../src/content/index';
import { SENTENCES } from '../../src/content/sentences';
import type { SentenceDef, StepDef, WordDef } from '../../src/content/types';

const index = indexContent(curriculum);
const { sentences, steps, syllables } = curriculum;

/** The pictures of these words need their word (e7Eligible false); a sentence gives it. */
const CLEAR_IN_A_SENTENCE = 'MAMA TATA KANAPA KAWA ZUPA GAZETA'.split(' ');

const wordsOf = ({ scene }: SentenceDef): WordDef[] =>
  scene.flatMap((id) => index.words.get(id) ?? []);

/** Position of the last step among these letters and syllables. */
const lastStep = (needs: readonly string[] = []): number =>
  steps.findLastIndex((step) =>
    needs.some((id) => [step.letter, ...step.syllables].includes(id as never)),
  );

const violationsOf = (check: (sentence: SentenceDef) => string[]): string[] =>
  sentences.flatMap((sentence) => check(sentence).map((why) => `${sentence.text} ${why}`));

describe('sentences (SPEC §6, level 8)', () => {
  it('are at least a hundred, each once, with the examples of the SPEC among them', () => {
    expect(sentences.length).toBeGreaterThanOrEqual(100);
    expect(new Set(sentences.map(({ id }) => id)).size).toBe(sentences.length);
    expect(new Set(sentences.map(({ scene }) => scene.join(' '))).size).toBe(sentences.length);
    const texts = sentences.map(({ text }) => text);
    expect(texts).toEqual(expect.arrayContaining(['TO JEST KOT.', 'MAMA MA LODY.']));
  });

  it('are about one or two words that the child reads before, with a picture that says enough', () => {
    expect(
      violationsOf((sentence) => {
        const words = wordsOf(sentence);
        const [who, what] = words;
        return [
          ...(words.length === sentence.scene.length && who !== undefined && words.length <= 2
            ? []
            : ['has an unknown word']),
          ...(who?.stem === what?.stem || who?.image === what?.image ? ['is about one thing'] : []),
          ...words
            .filter((word) => word.role !== 'reading')
            .map((word) => `shows ${word.text}, which is only heard`),
          ...words
            .filter((word) => !word.e7Eligible && !CLEAR_IN_A_SENTENCE.includes(word.text))
            .map((word) => `shows ${word.text}: an unclear picture`),
        ];
      }),
    ).toEqual([]);
  });

  it('begin with who it is and end with what it has: KOT ... RYBĘ for a cat and a fish', () => {
    expect(
      violationsOf((sentence) => {
        const [who, what] = wordsOf(sentence);
        const [first, last] = [sentence.words.at(0)?.text, sentence.words.at(-1)?.text];
        const right =
          what === undefined
            ? sentence.text === `TO JEST ${String(who?.text)}.`
            : first === who?.text &&
              (last?.slice(0, 2) === what.text.slice(0, 2) ||
                (last === 'PSA' && what.text === 'PIES'));
        return right ? [] : [`does not name ${sentence.scene.join(' and ')}`];
      }),
    ).toEqual([]);
  });

  it('are short: at most 4 words and 25 characters, no word of one letter or without a vowel (G19)', () => {
    expect(
      violationsOf(({ text, words }) => [
        ...(words.length < 3 || words.length > 4 ? [`has ${String(words.length)} words`] : []),
        ...(text.length > 25 ? [`has ${String(text.length)} characters`] : []),
        ...words
          .filter(
            (word) => word.text.length < 2 || ![...word.text].some((char) => VOWELS.has(char)),
          )
          .map((word) => `has ${word.text}`),
      ]),
    ).toEqual([]);
  });

  it('wait for every step that teaches their spelling, JEST and PSA for two consonants together', () => {
    const cluster = steps.find(({ id }) => id === 'step:clusters');
    expect(
      violationsOf((sentence) => {
        const taught = steps.filter(({ id }) => sentence.steps.includes(id));
        const spelling = (step: StepDef): string[] => [
          ...(step.letter === null ? [] : [index.letters.get(step.letter)?.glyph ?? '']),
          ...step.teaches,
        ];
        const shown = sentence.words.flatMap(({ text }) => [
          ...toGraphemes(text),
          ...(softens(text) ? [SOFT_I] : []),
        ]);
        const forms = sentence.words.filter(({ audio }) => audio.startsWith('form:'));
        const clusters = forms.some(({ text }) => hasCluster(text));
        return [
          ...sentenceViolations(sentence.text, new Set(taught.flatMap(spelling))),
          ...taught
            .filter((step) => step !== cluster && !spelling(step).some((s) => shown.includes(s)))
            .map(({ id }) => `waits for ${id} without a reason`),
          ...(clusters === taught.some((step) => step === cluster)
            ? []
            : ['is wrong about two consonants side by side']),
        ];
      }),
    ).toEqual([]);
  });

  it('stand in the table under the last step that they or their words need', () => {
    const wrong = Object.entries(SENTENCES).flatMap(([slug, rows]) =>
      rows.flatMap(([text]) => {
        const sentence = sentences.find((s) => s.text === `${text}.`);
        const last = Math.max(
          lastStep(sentence && index.sentenceNeeds.get(sentence.id)),
          ...(sentence?.scene ?? []).map((id) => lastStep(index.wordNeeds.get(id))),
        );
        const right = steps[last]?.id;
        return right === `step:${slug}` ? [] : [`${text}: ${slug} instead of ${String(right)}`];
      }),
    );
    expect(wrong).toEqual([]);
    const slugs = Object.keys(SENTENCES);
    const inOrder = steps
      .map(({ id }) => id.slice('step:'.length))
      .filter((s) => slugs.includes(s));
    expect(slugs).toEqual(inOrder);
  });

  it('say a word of the program or a syllable with its own file, any other form with one more', () => {
    const known = [...curriculum.words.filter(({ role }) => role === 'reading'), ...syllables];
    const keys = new Map([...known].reverse().map(({ id, text }): [string, string] => [text, id]));
    expect(
      violationsOf(({ words }) =>
        words.flatMap(({ text, audio }) => {
          const right = keys.get(text) ?? `form:${text.toLocaleLowerCase('pl-PL')}`;
          return audio === right ? [] : [`has ${text} from ${audio} instead of ${right}`];
        }),
      ),
    ).toEqual([]);
    // the parent may have recorded this one
    expect(index.sentences.get('sent:mama_ma_lody')?.words[1]?.audio).toBe('syl:ma');
  });

  it('are decodable in small letters too, with a capital at the beginning', () => {
    const small = new Set<string>();
    for (const { glyph } of curriculum.letters) small.add(glyph).add(glyph.toLowerCase());
    for (const spelling of steps.flatMap(({ teaches }) => teaches)) {
      small.add(spelling);
      if (spelling !== SOFT_I) small.add(spelling.toLowerCase());
    }
    expect(violationsOf(({ text }) => sentenceViolations(inSentenceCase(text), small))).toEqual([]);
  });

  // KOT JE RYBĘ. is no picture of a cat and a fish the other way round
  it('never have a picture that another sentence shows with the same two the other way round', () => {
    const scenes = new Set(sentences.map(({ scene }) => scene.join(' ')));
    // PIES GONI KOTA has no KOT GONI PSA: both could be meant by a picture of the two
    expect(
      sentences
        .filter(({ scene }) => scene.length > 1 && scenes.has([...scene].reverse().join(' ')))
        .map(({ text }) => text),
    ).toEqual([]);
  });

  // KRÓL MA KORONĘ: the king wears one in every picture, so all of them would be right (G14)
  it('are never about something that the picture of the other word shows anyway', () => {
    const conflicts = new Set(
      curriculum.pictureConflicts.flatMap(([a, b]) => [`${a} ${b}`, `${b} ${a}`]),
    );
    expect(
      sentences.filter(({ scene }) => conflicts.has(scene.join(' '))).map(({ text }) => text),
    ).toEqual([]);
  });

  it('are met in different words: nobody is in more than 10 of them, nothing in more than 5', () => {
    const count = (place: number, max: number) => {
      const used = new Map<string, number>();
      for (const { scene } of sentences) {
        const id = scene[place];
        if (id !== undefined) used.set(id, (used.get(id) ?? 0) + 1);
      }
      return [...used].filter(([, n]) => n > max);
    };
    expect(count(0, 10)).toEqual([]);
    expect(count(1, 5)).toEqual([]);
  });

  it('start with a sound of their own that is no single phoneme of a form', () => {
    const forms = new Set(sentences.flatMap(({ words }) => words.map(({ audio }) => audio)));
    const phonemes = new Set(curriculum.letters.map(({ glyph }) => phonemeOf(glyph)));
    expect([...forms].filter((key) => phonemes.has(key.replace('form:', '')))).toEqual([]);
    expect(decodingViolations('MA', new Set(['M', 'A']))).toEqual([]);
  });
});
