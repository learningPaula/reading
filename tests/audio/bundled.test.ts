// @vitest-environment node
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { audioFilePath } from '../../src/audio/audioFiles';
import { BUNDLED_AUDIO } from '../../src/audio/bundled';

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
});
