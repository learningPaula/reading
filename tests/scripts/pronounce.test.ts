// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  plainPhonemes,
  pronunciationOf,
  sentencePronunciationOf,
} from '../../scripts/audio/pronounce';
import { BUNDLED_MANIFEST } from '../../src/audio/bundled';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';

describe('pronunciationOf: how a Polish word is said', () => {
  it.each([
    ['LOKOMOTYWA', 'lɔkɔmɔtɨva'],
    ['MRÓWKA', 'mrufka'],
    ['KWIAT', 'kfat'],
    ['KRZESŁO', 'kʃɛswɔ'],
    ['GRZYB', 'ɡʒɨp'],
    ['PSZCZOŁA', 'pʃtʃɔwa'],
    ['ŚWIECZKA', 'ɕfɛtʃka'],
    ['DRZEWO', 'dʒɛvɔ'],
    ['ZĄB', 'zɔmp'],
    ['RĘKA', 'rɛnka'],
    ['WĄŻ', 'vɔ̃ʃ'],
    ['ŁABĘDŹ', 'wabɛɲtɕ'],
    ['KSIĄŻKA', 'kɕɔ̃ʃka'],
    ['PIERŚCIONEK', 'pɛrɕtɕɔnɛk'],
    ['NIEDŹWIEDŹ', 'ɲɛdʑvɛtɕ'],
    ['JABŁKO', 'japkɔ'],
    ['AUTO', 'awtɔ'],
  ])('%s', (text, said) => {
    expect(pronunciationOf(text)).toBe(said);
  });

  it('joins the words of a sentence', () => {
    expect(sentencePronunciationOf('KOT JE RYBĘ.')).toBe('kɔt jɛ rɨbɛ');
    expect(sentencePronunciationOf('PIES GONI KOTA.')).toBe('pɛz ɡɔɲi kɔta');
    expect(sentencePronunciationOf('KOT ŚPI.')).toBe('kɔt ɕpi');
  });

  it('reads the notation of the voice', () => {
    expect(plainPhonemes('ɡvʲˈazda')).toBe('ɡvazda');
    expect(plainPhonemes('bjɛdrˈɔŋka')).toBe('bɛdrɔnka');
    expect(plainPhonemes('[[rˈɨba.]]')).toBe('rɨba');
    expect(plainPhonemes('bˈɛmbɛn!')).toBe('bɛmbɛn');
  });
});

describe('the generated files', () => {
  it('say every syllable and every word as it is said in Polish, syllables with a stress', () => {
    const { syllableAudio } = indexContent(curriculum);
    const texts = [
      ...[...curriculum.syllables, ...curriculum.looseSyllables].filter(
        ({ id }) => syllableAudio.get(id) === id,
      ),
      ...curriculum.words,
    ];
    const files: Readonly<Record<string, { phonemes: string } | undefined>> =
      BUNDLED_MANIFEST.files;
    const violations = texts.flatMap(({ id, text }) => {
      const phonemes = files[id]?.phonemes;
      if (phonemes === undefined) return [`${text}: no file`];
      const said = plainPhonemes(phonemes);
      const right = pronunciationOf(text);
      if (said !== right) return [`${text}: ${said}, not ${right}`];
      return phonemes.includes('ˈ') ? [] : [`${text}: no stress in ${phonemes}`];
    });
    expect(violations).toEqual([]);
  });

  it('say every sentence, and every form that stands only in sentences, as people say it', () => {
    const files: Readonly<Record<string, { phonemes: string } | undefined>> =
      BUNDLED_MANIFEST.files;
    const forms = curriculum.sentences.flatMap(({ words }) =>
      words
        .filter(({ audio }) => audio.startsWith('form:'))
        .map(({ audio, text }) => ({ id: audio, text })),
    );
    const violations = [...forms, ...curriculum.sentences].flatMap(({ id, text }) => {
      const phonemes = files[id]?.phonemes;
      if (phonemes === undefined) return [`${text}: no file`];
      const said = phonemes.split(' ').map(plainPhonemes).join(' ');
      const right = sentencePronunciationOf(text);
      // a sound written twice is a longer one (MUCHĘ: scripts/audio/overrides.ts)
      const [one, other] = [said, right].map((sounds) => sounds.replace(/(.)\1/gu, '$1'));
      if (one !== other) return [`${text}: ${said}, not ${right}`];
      return phonemes.includes('ˈ') ? [] : [`${text}: no stress in ${phonemes}`];
    });
    expect(violations).toEqual([]);
  });
});
