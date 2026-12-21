import { render, screen } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { curriculum, wordPictures } from '../../src/content/curriculum';
import { Picture } from '../../src/ui/Picture';

const PUBLIC = join(process.cwd(), 'public/pictures');
const PACKAGE = join(process.cwd(), 'node_modules/openmoji/color/svg');

describe('pictures', () => {
  it('every word has its OpenMoji file in public/pictures (npm run pictures), and no other file', () => {
    const used = new Set([...wordPictures.values()].map((p) => p.hexcode));
    expect(curriculum.words.every((w) => wordPictures.has(w.id))).toBe(true);
    expect(new Set(readdirSync(PUBLIC))).toEqual(new Set([...used].map((h) => `${h}.svg`)));
    for (const hexcode of used) {
      const copied = readFileSync(join(PUBLIC, `${hexcode}.svg`));
      expect(copied.equals(readFileSync(join(PACKAGE, `${hexcode}.svg`)))).toBe(true);
    }
  });

  it('repeats the emoji for plurals and never shows the word as text (G3)', () => {
    const plural = [...wordPictures].find(([, p]) => p.copies > 1);
    if (plural === undefined) throw new Error('no plural picture');
    const [word, picture] = plural;
    const { container } = render(<Picture word={word} />);
    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(picture.copies);
    expect(images[0]?.getAttribute('src')).toBe(`/pictures/${picture.hexcode}.svg`);
    expect(images[0]?.getAttribute('alt')).toBe('');
    expect(screen.getByTestId(`picture-${word}`).textContent).toBe('');
  });
});
