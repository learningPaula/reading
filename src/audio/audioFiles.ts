import type { AudioKey } from '../content/types';

/** Directory of each generated kind under public/audio/. ph:* and sfx:* never come from files. */
const DIRECTORIES: Readonly<Record<string, string>> = {
  phr: 'phrases',
  syl: 'syllables',
  word: 'words',
  form: 'forms',
  sent: 'sentences',
};

const SLUG = /^[a-z0-9_]+$/;

/** Polish letters in a file name: a letter and a digit, which no syllable has. */
const FILE_LETTERS: Readonly<Record<string, string>> = {
  ą: 'a1',
  ć: 'c1',
  ę: 'e1',
  ł: 'l1',
  ń: 'n1',
  ó: 'o1',
  ś: 's1',
  ż: 'z1',
  ź: 'z2',
};

/**
 * Path of a generated audio file relative to the app's base URL, e.g. `syl:ma` ->
 * `audio/syllables/ma.mp3`, `syl:ła` -> `audio/syllables/l1a.mp3`; null for keys that only a parent
 * recording (ph:*) or code (sfx:*) can play. File names are plain lowercase ASCII: on GitHub Pages
 * they are case-sensitive, on the default macOS disk they are not, and Git on macOS may write a
 * Polish letter in two ways. Throws for any other slug. Imports nothing, so the Node generator uses
 * it.
 */
export function audioFilePath(key: AudioKey): string | null {
  const colon = key.indexOf(':');
  const prefix = key.slice(0, colon);
  const slug = key.slice(colon + 1);
  const directory = DIRECTORIES[prefix];
  if (directory === undefined) return null;
  const name = slug.replace(/[ąćęłńóśżź]/g, (letter) => FILE_LETTERS[letter] ?? letter);
  if (!SLUG.test(name)) throw new Error(`Audio key has no valid file name: ${key}`);
  return `audio/${directory}/${name}.mp3`;
}
