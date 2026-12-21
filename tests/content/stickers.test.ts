import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STICKER_PICTURES, stickerAt } from '../../src/content/stickers';

describe('stickers', () => {
  it('72 pictures without a repeat, then the same with a gold and a rainbow edge', () => {
    const first = Array.from({ length: 72 }, (_, n) => stickerAt(n));
    expect(new Set(first.map((s) => s.picture)).size).toBe(72);
    expect(first.every((s) => s.edge === 'white')).toBe(true);
    expect(stickerAt(72)).toEqual({ ...stickerAt(0), edge: 'gold' });
    expect(stickerAt(144)).toEqual({ ...stickerAt(0), edge: 'rainbow' });
    expect(stickerAt(216)).toEqual(stickerAt(0));
  });

  it('a sticker already earned never changes: the released order is frozen', () => {
    const order = Array.from({ length: 72 }, (_, n) => stickerAt(n).picture).join(' ');
    expect(order).toMatchInlineSnapshot(
      `"1F680 1F981 1F366 1F308 1F3F0 1F42C 1F682 1F98B 1F382 1F916 1F99C 1F388 1F43C 1F697 1F34C 1F451 1F994 1F6F8 1F349 1F428 1F681 1F337 1F988 1F3B8 1F98A 2708 1F35F 1F993 2764 1F9A3 1F3E0 1F989 1F6B2 1F34E 1F9F8 1F43A 1F3CD 1FAD0 1F99B 1F3C5 1F41F 1F34D 1F9DD 1F999 1F3A8 1F410 1F9C3 1F40D 1F5FA 1F42D 2602 1F95D 1F98D 1F3B5 1F414 1F453 1F345 1F9AD 1F3D8 1F951 1F983 1F45F 1F34B 1FACF 1F4A7 1F9C0 1FABC 1F50D 1F372 1FAB1 1F95A 1F408"`,
    );
  });

  it('every picture is shipped', () => {
    for (const picture of STICKER_PICTURES) {
      expect(existsSync(join(process.cwd(), 'public/pictures', `${picture}.svg`))).toBe(true);
    }
  });
});
