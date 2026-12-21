import type { WordId } from '../content/types';
import { wordPictures } from '../content/curriculum';
import styles from './Picture.module.css';
import { picturePath } from './picturePath';

interface PictureProps {
  word: WordId;
  className?: string;
}

/**
 * A word's picture. Plurals repeat the emoji (G13). Decorative for assistive technology: the
 * child hears the word, and a cue word's text must never be shown (G3), not even as alt text.
 */
export function Picture({ word, className }: PictureProps) {
  const picture = wordPictures.get(word);
  if (picture === undefined) return null;
  const src = picturePath(picture.hexcode);
  return (
    <span
      className={[styles.picture, className].filter(Boolean).join(' ')}
      data-copies={picture.copies}
      data-testid={`picture-${word}`}
      aria-hidden="true"
    >
      {Array.from({ length: picture.copies }, (_, i) => (
        <img key={i} src={src} alt="" draggable={false} />
      ))}
    </span>
  );
}
