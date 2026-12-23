import { act, render, screen } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { curriculum, wordPictures } from '../../src/content/curriculum';
import { CONTENT_INDEX } from '../../src/session/runnerDeps';
import { createWordStore, WordStoreContext } from '../../src/session/wordStore';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { Picture } from '../../src/ui/Picture';
import { DRAWING, own } from '../personalWords.helper';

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

describe('pictures of the words of the parent', () => {
  const photo = { kind: 'photo', mimeType: 'image/jpeg' } as const;
  const ZOSIA = own('ZOSIA', { picture: { ...photo, bytes: new Uint8Array([1, 2]).buffer } });

  async function setup(...words: ReturnType<typeof own>[]) {
    const store = createWordStore(createMemoryRepository(), CONTENT_INDEX, {
      getKeys: () => new Set(),
      dropped: () => undefined,
    });
    for (const word of words) await store.save(word);
    render(
      <WordStoreContext.Provider value={store}>
        {words.map(({ id }) => (
          <Picture key={id} word={id} />
        ))}
      </WordStoreContext.Provider>,
    );
    const imagesOf = (word: ReturnType<typeof own>) =>
      [...(screen.queryByTestId(`picture-${word.id}`)?.querySelectorAll('img') ?? [])].map((img) =>
        img.getAttribute('src'),
      );
    return { store, imagesOf };
  }

  it('a photo comes from the stored bytes, without a request', async () => {
    const { store, imagesOf } = await setup(ZOSIA);
    expect(imagesOf(ZOSIA)).toEqual(['data:image/jpeg;base64,AQI=']);
    const other = { ...photo, bytes: new Uint8Array([3]).buffer };
    await act(() => store.save({ ...ZOSIA, picture: other }));
    expect(imagesOf(ZOSIA)).toEqual(['data:image/jpeg;base64,Aw==']);
    await act(() => store.remove(ZOSIA));
    expect(imagesOf(ZOSIA)).toEqual([]);
  });

  it('a drawing of the app is repeated when there are many of them (G13)', async () => {
    const shoe = { kind: 'drawing', hexcode: '1F45F' } as const;
    const glasses = { kind: 'drawing', hexcode: '1F453' } as const;
    const AZOR = own('AZOR', { picture: DRAWING });
    const BUTKI = own('BUTKI', { number: 'pl', picture: shoe });
    const BRYLE = own('BRYLE', { number: 'pl', picture: glasses });
    const PIESKI = own('PIESKI', { number: 'pl', picture: DRAWING });
    const { imagesOf } = await setup(AZOR, BUTKI, BRYLE, PIESKI);
    expect(imagesOf(AZOR)).toEqual(['/pictures/1F436.svg']);
    // as the program draws shoes, and one pair of glasses is „okulary”
    expect(imagesOf(BUTKI)).toEqual(['/pictures/1F45F.svg', '/pictures/1F45F.svg']);
    expect(imagesOf(BRYLE)).toEqual(['/pictures/1F453.svg']);
    expect(imagesOf(PIESKI)).toHaveLength(3);
  });
});
