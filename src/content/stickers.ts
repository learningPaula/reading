/**
 * Stickers for sessions (SPEC §3.4): OpenMoji pictures the app ships anyway. The n-th finished
 * session always gives the n-th sticker, so a released series never changes: a new one may only be
 * added at the end. Pictures are named by hexcode, not by word, because a word may get another one.
 */

export type StickerEdge = 'white' | 'gold' | 'rainbow';

export interface Sticker {
  /** File name in public/pictures. */
  picture: string;
  edge: StickerEdge;
}

/** 72 pictures a child likes to collect; the order is frozen (tests/content/stickers.test.ts). */
// prettier-ignore
const PICTURES: readonly string[] = [
  '1F680', '1F981', '1F366', '1F308', '1F3F0', '1F42C', '1F682', '1F98B', '1F382', '1F916', '1F99C', '1F388',
  '1F43C', '1F697', '1F34C', '1F451', '1F994', '1F6F8', '1F349', '1F428', '1F681', '1F337', '1F988', '1F3B8',
  '1F98A', '2708', '1F35F', '1F993', '2764', '1F9A3', '1F3E0', '1F989', '1F6B2', '1F34E', '1F9F8', '1F43A',
  '1F3CD', '1FAD0', '1F99B', '1F3C5', '1F41F', '1F34D', '1F9DD', '1F999', '1F3A8', '1F410', '1F9C3', '1F40D',
  '1F5FA', '1F42D', '2602', '1F95D', '1F98D', '1F3B5', '1F414', '1F453', '1F345', '1F9AD', '1F3D8', '1F951',
  '1F983', '1F45F', '1F34B', '1FACF', '1F4A7', '1F9C0', '1FABC', '1F50D', '1F372', '1FAB1', '1F95A', '1F408',
];

/** Rounds: the same pictures come back with another edge. Append only. */
const SERIES: readonly { edge: StickerEdge; pictures: readonly string[] }[] = [
  { edge: 'white', pictures: PICTURES },
  { edge: 'gold', pictures: PICTURES },
  { edge: 'rainbow', pictures: PICTURES },
];

const ALL: readonly Sticker[] = SERIES.flatMap(({ edge, pictures }) =>
  pictures.map((picture) => ({ picture, edge })),
);

export const STICKER_PICTURES: ReadonlySet<string> = new Set(ALL.map((s) => s.picture));

/** The sticker of the n-th finished session (from 0). After the last series it starts again. */
export function stickerAt(n: number): Sticker {
  const sticker = ALL[n % ALL.length];
  if (sticker === undefined) throw new RangeError(`no sticker ${String(n)}`);
  return sticker;
}
