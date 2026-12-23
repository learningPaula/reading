import { stickerAt } from '../content/stickers';
import { strings } from '../content/strings.pl';
import type { LetterDef } from '../content/types';
import { picturePath } from './picturePath';
import styles from './Sticker.module.css';

/** The sticker of the n-th finished session. The picture's word is never shown or named (G3). */
export function Sticker({ n, className }: { n: number; className?: string }) {
  const { picture, edge } = stickerAt(n);
  return (
    <span
      className={[styles.sticker, className].filter(Boolean).join(' ')}
      data-edge={edge}
      data-testid={`sticker-${String(n)}`}
      role="img"
      aria-label={strings.album.sticker}
    >
      <img src={picturePath(picture)} alt="" draggable={false} />
    </span>
  );
}

/** The sticker of a mastered letter or digraph (SPEC §3.4). */
export function LetterSticker({ letter, className }: { letter: LetterDef; className?: string }) {
  return (
    <span
      className={[styles.letter, className].filter(Boolean).join(' ')}
      data-testid={`mastered-${letter.id}`}
      role="img"
      aria-label={strings.reward.mastered(letter.glyph)}
    >
      {letter.glyph.length > 1 ? <small>{letter.glyph}</small> : letter.glyph}
    </span>
  );
}
