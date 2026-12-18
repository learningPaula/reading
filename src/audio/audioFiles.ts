import type { AudioKey } from '../content/types';

/** Directory of each generated kind under public/audio/. ph:* and sfx:* never come from files. */
const DIRECTORIES: Readonly<Record<string, string>> = {
  phr: 'phrases',
  syl: 'syllables',
  word: 'words',
};

const SLUG = /^[a-z0-9_]+$/;

/**
 * Path of a generated audio file relative to the app's base URL, e.g. `syl:ma` ->
 * `audio/syllables/ma.mp3`; null for keys that only a parent recording (ph:*) or code (sfx:*)
 * can play. Throws for a slug that is not plain lowercase ASCII (file names on GitHub Pages are
 * case-sensitive, the default macOS disk is not). Imports nothing, so the Node generator uses it.
 */
export function audioFilePath(key: AudioKey): string | null {
  const colon = key.indexOf(':');
  const prefix = key.slice(0, colon);
  const slug = key.slice(colon + 1);
  const directory = DIRECTORIES[prefix];
  if (directory === undefined) return null;
  if (!SLUG.test(slug)) throw new Error(`Audio key has no valid file name: ${key}`);
  return `audio/${directory}/${slug}.mp3`;
}
