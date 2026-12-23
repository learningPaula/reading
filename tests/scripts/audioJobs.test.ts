import { describe, expect, it } from 'vitest';
import {
  audioJobs,
  manifestJson,
  planGeneration,
  reviewHtml,
  ttsText,
  type Manifest,
} from '../../scripts/audio/jobs';
import { TTS_OVERRIDES } from '../../scripts/audio/overrides';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { PHRASES } from '../../src/content/phrases';

describe('audioJobs', () => {
  const jobs = audioJobs(curriculum, PHRASES, {});

  it('has every phrase, syllable, word, sentence and form, and never a phoneme', () => {
    // syllables that sound the same (GU, GÓ) share one file
    const syllables = new Set(indexContent(curriculum).syllableAudio.values());
    const inSentences = curriculum.sentences.flatMap(({ words }) => words.map((w) => w.audio));
    const forms = new Set(inSentences.filter((key) => key.startsWith('form:')));
    expect(jobs).toHaveLength(
      Object.keys(PHRASES).length +
        syllables.size +
        curriculum.words.length +
        curriculum.sentences.length +
        forms.size,
    );
    expect(jobs.some((j) => j.key.startsWith('ph:'))).toBe(false);
    expect(new Set(jobs.map((j) => j.path)).size).toBe(jobs.length);
  });

  it('reads syllables and words evenly, in lowercase and to the end, phrases as written', () => {
    expect(jobs.find((j) => j.key === 'syl:ma')).toEqual({
      key: 'syl:ma',
      text: 'ma.',
      path: 'audio/syllables/ma.mp3',
      steady: true,
      slower: 1,
    });
    expect(jobs.find((j) => j.key === 'word:mis')?.text).toBe('miś.');
    expect(jobs.find((j) => j.key === 'phr:gdzie_jest')).toMatchObject({
      text: 'Gdzie jest',
      steady: false,
      slower: 1,
    });
    expect(ttsText('ŻABA')).toBe('żaba.');
  });

  it('reads a sentence evenly too, but slower, and its forms one by one', () => {
    expect(jobs.find((j) => j.key === 'sent:kot_je_rybe')).toEqual({
      key: 'sent:kot_je_rybe',
      text: 'Kot je rybę.',
      path: 'audio/sentences/kot_je_rybe.mp3',
      steady: true,
      slower: 1.2,
    });
    expect(jobs.find((j) => j.key === 'form:rybę')).toEqual({
      key: 'form:rybę',
      text: 'rybę!',
      path: 'audio/forms/rybe1.mp3',
      steady: true,
      slower: 1.2,
    });
    // KOT is a word of the program and MA a syllable: they have files already
    expect(jobs.filter((j) => j.key === 'form:kot' || j.key === 'form:ma')).toEqual([]);
  });

  it('lets the voice finish every syllable, word and sentence, also with an override', () => {
    const cut = audioJobs(curriculum, PHRASES, TTS_OVERRIDES).filter(
      ({ steady, text }) => steady && !/[.!]\]{0,2}$/u.test(text),
    );
    expect(cut).toEqual([]);
  });

  it('applies overrides and refuses unknown keys', () => {
    expect(
      audioJobs(curriculum, PHRASES, { 'syl:ma': 'ma!' }).find((j) => j.key === 'syl:ma')?.text,
    ).toBe('ma!');
    expect(() => audioJobs(curriculum, PHRASES, { 'syl:xx': 'x' })).toThrow('syl:xx');
  });

  it('refuses a phrase that names a letter (G19)', () => {
    expect(() => audioJobs(curriculum, { 'phr:zla': 'To jest M.' }, {})).toThrow('phr:zla');
  });
});

describe('planGeneration', () => {
  const evenly = { steady: true, slower: 1 };
  const jobs = [
    { key: 'syl:ma' as const, text: 'ma', path: 'audio/syllables/ma.mp3', ...evenly },
    { key: 'syl:lo' as const, text: 'lo', path: 'audio/syllables/lo.mp3', ...evenly },
    { key: 'syl:tu' as const, text: 'tu', path: 'audio/syllables/tu.mp3', ...evenly },
  ];
  const manifest: Manifest = {
    voice: 'v',
    files: {
      'syl:ma': { text: 'ma', phonemes: 'ma' },
      'syl:lo': { text: 'lo?', phonemes: 'lo' },
      'syl:xx': { text: 'xx', phonemes: 'xx' },
    },
  };
  const existing = new Set(['audio/syllables/ma.mp3', 'audio/syllables/lo.mp3']);

  it('keeps fresh files and regenerates changed or missing ones', () => {
    const plan = planGeneration(jobs, manifest, existing, false);
    expect(plan.keep.map((j) => j.key)).toEqual(['syl:ma']);
    expect(plan.generate.map((j) => j.key)).toEqual(['syl:lo', 'syl:tu']);
    expect(plan.remove).toEqual(['syl:xx']);
  });

  it('regenerates everything with --force', () => {
    expect(planGeneration(jobs, manifest, existing, true).generate).toHaveLength(3);
  });
});

describe('manifestJson and reviewHtml', () => {
  const manifest: Manifest = {
    voice: 'pl_PL-gosia-medium',
    files: {
      'syl:ma': { text: 'ma', phonemes: 'mˈa' },
      'phr:jak': { text: 'jak', phonemes: 'jˈak' },
    },
  };

  it('writes sorted keys with a final newline', () => {
    const json = manifestJson(manifest);
    expect(json.endsWith('}\n')).toBe(true);
    expect(Object.keys((JSON.parse(json) as Manifest).files)).toEqual(['phr:jak', 'syl:ma']);
  });

  it('links every file for listening', () => {
    const html = reviewHtml(manifest, '../public/');
    expect(html).toContain('src="../public/audio/syllables/ma.mp3"');
    expect(html).toContain('mˈa');
  });
});
