import { describe, expect, it } from 'vitest';
import { audioFilePath } from '../../src/audio/audioFiles';
import { curriculum } from '../../src/content/curriculum';
import { PHRASES } from '../../src/content/phrases';
import type { AudioKey } from '../../src/content/types';

describe('audioFilePath', () => {
  it('maps generated kinds to their directories', () => {
    expect(audioFilePath('phr:gdzie_jest')).toBe('audio/phrases/gdzie_jest.mp3');
    expect(audioFilePath('syl:ma')).toBe('audio/syllables/ma.mp3');
    expect(audioFilePath('word:lody')).toBe('audio/words/lody.mp3');
  });

  it('has no file for phonemes and sound effects', () => {
    expect(audioFilePath('ph:m')).toBeNull();
    expect(audioFilePath('sfx:success')).toBeNull();
  });

  it('names the files of Polish letters in ASCII, each letter apart from all others', () => {
    expect(audioFilePath('syl:ła')).toBe('audio/syllables/l1a.mp3');
    expect(audioFilePath('syl:dźwiedź')).toBe('audio/syllables/dz2wiedz2.mp3');
    const letters = [...'aącćeęlłnńoósśzźż'];
    const paths = letters.flatMap((a) => letters.map((b) => audioFilePath(`syl:${a}${b}`)));
    expect(new Set(paths).size).toBe(letters.length ** 2);
    expect(paths.filter((path) => !/^[a-z0-9_/]+\.mp3$/.test(path ?? ''))).toEqual([]);
  });

  it('refuses a key that is not plain lowercase', () => {
    expect(() => audioFilePath('word:Miś')).toThrow('word:Miś');
    expect(() => audioFilePath('syl:ma.mp3')).toThrow();
    // decomposed: another string than the key of the content
    expect(() => audioFilePath('syl:go\u0301')).toThrow();
  });

  it('gives every content key its own path', () => {
    const keys: AudioKey[] = [
      ...(Object.keys(PHRASES) as AudioKey[]),
      ...[...curriculum.syllables, ...curriculum.looseSyllables].map((s) => s.id),
      ...curriculum.words.map((w) => w.id),
    ];
    const paths = keys.map((key) => audioFilePath(key));
    expect(paths.every((p) => p !== null)).toBe(true);
    expect(new Set(paths).size).toBe(keys.length);
  });
});
