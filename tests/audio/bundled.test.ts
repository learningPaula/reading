// @vitest-environment node
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { audioFilePath } from '../../src/audio/audioFiles';
import { BUNDLED_AUDIO, BUNDLED_MANIFEST } from '../../src/audio/bundled';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { PHRASES } from '../../src/content/phrases';
import type { AudioKey } from '../../src/content/types';

const publicDir = fileURLToPath(new URL('../../public/', import.meta.url));

function filesOnDisk(): string[] {
  if (!existsSync(`${publicDir}audio`)) return [];
  return readdirSync(`${publicDir}audio`, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.mp3'))
    .map((entry) => `${entry.parentPath.slice(publicDir.length)}/${entry.name}`)
    .sort();
}

describe('bundled audio manifest', () => {
  it('matches the MP3 files in public/audio exactly', () => {
    const fromManifest = [...BUNDLED_AUDIO].map((key) => audioFilePath(key)).sort();
    expect(fromManifest).toEqual(filesOnDisk());
  });

  it('has a file for every phrase, syllable, word and sentence of the content (G21, 13.7)', () => {
    const keys: AudioKey[] = [
      ...(Object.keys(PHRASES) as AudioKey[]),
      ...indexContent(curriculum).syllableAudio.values(),
      ...curriculum.words.map((w) => w.id),
      ...curriculum.sentences.flatMap(({ id, words }) => [id, ...words.map((w) => w.audio)]),
    ];
    expect(keys.filter((key) => !BUNDLED_AUDIO.has(key))).toEqual([]);
  });

  it('never bundles a phoneme: single sounds come from the parent (G19)', () => {
    expect([...BUNDLED_AUDIO].filter((key) => key.startsWith('ph:'))).toEqual([]);
  });

  it('names the voice whose attribution the app shows', () => {
    expect(BUNDLED_MANIFEST.voice).toBe('pl_PL-gosia-medium');
  });
});
