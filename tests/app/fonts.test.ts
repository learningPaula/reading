// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';

const CSS = fileURLToPath(new URL('../../src/app/fonts.css', import.meta.url));
const { resolve } = createRequire(CSS);

/** Every code point of a WOFF2 file: its cmap table, format 4 (W3C WOFF2, sections 4.1 and 5). */
function charactersOf(file: string): Set<number> {
  const font = readFileSync(file);
  let at = 48;
  const base128 = () => {
    let value = 0;
    for (;;) {
      const byte = font.readUInt8(at++);
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
  };
  let offset = 0;
  let cmapAt = -1;
  for (let tables = font.readUInt16BE(12); tables > 0; tables--) {
    const flags = font.readUInt8(at++);
    const tag = flags & 63;
    if (tag === 63) at += 4;
    const length = base128();
    // glyf (10) and loca (11) are stored transformed unless the version is 3, the others when not 0
    const transformed = tag === 10 || tag === 11 ? flags >> 6 !== 3 : flags >> 6 !== 0;
    if (tag === 0) cmapAt = offset;
    offset += transformed ? base128() : length;
  }
  const cmap = brotliDecompressSync(font.subarray(at, at + font.readUInt32BE(20))).subarray(cmapAt);
  const found = new Set<number>();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const table = cmap.subarray(cmap.readUInt32BE(4 + i * 8 + 4));
    if (table.readUInt16BE(0) !== 4) continue;
    const segments = table.readUInt16BE(6);
    for (let s = 0; s < segments; s += 2) {
      const last = table.readUInt16BE(14 + s);
      const first = table.readUInt16BE(16 + segments + s);
      for (let c = first; c <= last && c !== 0xffff; c++) found.add(c);
    }
  }
  return found;
}

/** The faces of fonts.css: weight, file and the characters they are used for. */
const FACES = readFileSync(CSS, 'utf8')
  .split('@font-face')
  .slice(1)
  .map((rule) => {
    const url = /url\('([^']+)'\)/.exec(rule)?.[1] ?? '';
    const ranges = [...rule.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)].map(
      ([, from = '', to = from]) => [parseInt(from, 16), parseInt(to, 16)] as const,
    );
    return { weight: /font-weight: (\d+)/.exec(rule)?.[1], url, ranges };
  });

describe('fonts.css', () => {
  it('has every Polish letter and everything the program shows, in both weights', () => {
    const texts = [
      'AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ',
      ...curriculum.letters.map((letter) => letter.glyph),
      ...curriculum.words.map((word) => word.text),
    ].join('');
    const wanted = new Set(Array.from(texts + texts.toLowerCase() + '.,?!„”–', (c) => c));
    const missing: string[] = [];
    for (const weight of ['400', '700']) {
      const faces = FACES.filter((face) => face.weight === weight).map((face) => ({
        ...face,
        characters: charactersOf(resolve(face.url)),
      }));
      expect(faces).toHaveLength(2);
      for (const char of wanted) {
        const code = char.codePointAt(0) ?? 0;
        // the browser asks only the face whose range has the character
        const face = faces.find((f) => f.ranges.some(([from, to]) => from <= code && code <= to));
        if (face?.characters.has(code) !== true) missing.push(`${char} ${weight}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
