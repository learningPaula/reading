/// <reference types="node" />
// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { licencesText } from '../../scripts/licences';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');
type Package = { dependencies?: Record<string, string> };

/** The packages the app is built from, with what they depend on. */
function shipped(names: readonly string[]): string[] {
  return names.flatMap((name) => {
    const { dependencies = {} } = JSON.parse(read(`node_modules/${name}/package.json`)) as Package;
    return [name, ...shipped(Object.keys(dependencies))];
  });
}

describe('licencje.txt', () => {
  const text = licencesText();
  const { dependencies = {} } = JSON.parse(read('package.json')) as Package;

  it.each([...new Set(shipped(Object.keys(dependencies)))])(
    'has the whole licence of %s',
    (name) => {
      expect(existsSync(join(process.cwd(), `node_modules/${name}/LICENSE`))).toBe(true);
      expect(text).toContain(read(`node_modules/${name}/LICENSE`).trim());
    },
  );

  it('names the pictures and the voice with their licences', () => {
    for (const part of [
      'OpenMoji 17.0.0',
      'https://creativecommons.org/licenses/by-sa/4.0/',
      'Hi-Fi TTS',
      'https://creativecommons.org/licenses/by/4.0/',
    ]) {
      expect(text).toContain(part);
    }
  });
});
