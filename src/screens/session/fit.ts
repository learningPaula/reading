import type { CSSProperties } from 'react';
import type { Task } from '../../engine/types';

/** Widths of the letters of bold Andika in 1/100 em, rounded up; an accent or a tail adds nothing. */
const LETTERS = new Map(
  (
    'A73 B68 C68 D73 E60 F59 G72 H74 I52 J51 K70 L56 Ł57 M91 N76 O74 P63 R68 S61 T62 U73 W105 Y67 Z62 ' +
    'a62 b60 c50 d62 e55 f40 g58 h61 i32 j33 k56 l32 ł42 m86 n61 o57 p61 r49 s51 t44 u61 w77 y54 z52 .35'
  )
    .split(' ')
    .map((entry) => [entry.charAt(0), Number(entry.slice(1))]),
);

/** The letters of a text side by side, in em. Adds whole hundredths: as fractions A + F < AF. */
export function lettersEm(text: string): number {
  const letters = [...text.normalize('NFD')];
  return letters.reduce((sum, letter) => sum + (LETTERS.get(letter) ?? 0), 0) / 100;
}

/**
 * Widest tile of 1, 2, 3… letters in the program, in em: W, WO, WAN, MRÓW, GRUSZ, ŚWIECZ, DŹWIEDŹ.
 * Tiles with as many letters have the same size in every task; only a tile of a word the parent
 * adds (MWY) can need more room. e2e/layout.spec.ts measures both, in both engines.
 */
const WIDTH_EM = [1.04, 1.78, 2.52, 3.35, 3.35, 4.04, 4.82] as const;

/** Room for this text, and for any text of the program as long as this one. */
export function widthEm(text: string): number {
  return Math.max(WIDTH_EM[text.length - 1] ?? 0, lettersEm(text));
}

/**
 * Sizes for a row of `count` tiles: exercises.module.css computes the tile width from them, so
 * that the row fits the screen and the longest text fits its tile. All tiles of a task get the
 * same size: the size never gives the answer away.
 */
export function fitTiles(texts: readonly (string | null)[], count = texts.length): CSSProperties {
  const em = Math.max(WIDTH_EM[0], ...texts.map((text) => widthEm(text ?? '')));
  return { '--n': count, '--em': Number(em.toFixed(2)) } as CSSProperties;
}

/** Between two words of a sentence: more than a space, so that a child sees where a word ends. */
const WORD_GAP_EM = 0.5;

/** Letters are up to 1/50 wider where the system rounds them to whole pixels. */
const SPARE = 1.02;

/** The size of a sentence (E8): it stands on one line, as big as the screen allows. */
export function fitSentence(words: readonly string[]): CSSProperties {
  const em = lettersEm(words.join('')) * SPARE + (words.length - 1) * WORD_GAP_EM;
  return { '--em': em.toFixed(2), columnGap: `${String(WORD_GAP_EM)}em` } as CSSProperties;
}

/** The space after each letter of the word to read (E7), as in exercises.module.css. */
const SPACING_EM = 0.04;

/** The width of the word to read (E7): a long one of the parent's gets smaller letters. */
export function fitWord(text: string): CSSProperties {
  const em = lettersEm(text) * SPARE + text.length * SPACING_EM;
  return { '--em': em.toFixed(2) } as CSSProperties;
}

/** For data-small: the task is written in small letters, which stand higher on their tiles. */
export function inSmallLetters({ display }: Pick<Task, 'display'>): true | undefined {
  return display.some((text) => text !== text.toUpperCase()) || undefined;
}
