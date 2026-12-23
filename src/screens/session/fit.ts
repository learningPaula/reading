import type { CSSProperties } from 'react';

/** Widest text of 1, 2 and 3 letters in bold Andika, in em: W, WO, DOM (measured, both engines). */
const WIDTH_EM = [1.04, 1.78, 2.36] as const;

/** Room for any text as long as this one. */
export function widthEm({ length }: { length: number }): number {
  return WIDTH_EM[length - 1] ?? length * 0.8;
}

/**
 * Sizes for a row of `count` tiles: exercises.module.css computes the tile width from them, so
 * that the row fits the screen and the longest text fits its tile. All tiles of a task get the
 * same size: the size never gives the answer away.
 */
export function fitTiles(texts: readonly (string | null)[], count = texts.length): CSSProperties {
  const longest = Math.max(1, ...texts.map((text) => text?.length ?? 1));
  const em = widthEm({ length: longest });
  return { '--n': count, '--em': em, '--letters': longest } as CSSProperties;
}
