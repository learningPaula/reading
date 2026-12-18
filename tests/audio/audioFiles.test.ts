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

  it('refuses a key that is not plain lowercase ASCII', () => {
    expect(() => audioFilePath('word:Miś')).toThrow('word:Miś');
    expect(() => audioFilePath('syl:ma.mp3')).toThrow();
  });

  it('gives every content key its own path', () => {
    const keys: AudioKey[] = [
      ...(Object.keys(PHRASES) as AudioKey[]),
      ...curriculum.syllables.map((s) => s.id),
      ...curriculum.words.map((w) => w.id),
    ];
    const paths = keys.map((key) => audioFilePath(key));
    expect(paths.every((p) => p !== null)).toBe(true);
    expect(new Set(paths).size).toBe(keys.length);
  });
});
