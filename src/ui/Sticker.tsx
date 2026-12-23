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

interface LetterStickerProps {
  letter: LetterDef;
  /** Its small shape, when the child has it too: „A a”. */
  small?: string | null;
  className?: string;
}

/** The sticker of a mastered letter or digraph (SPEC §3.4). */
export function LetterSticker({
  letter: { id, glyph },
  small = null,
  className,
}: LetterStickerProps) {
  return (
    <span
      className={[styles.letter, className].filter(Boolean).join(' ')}
      data-testid={`mastered-${id}`}
      data-digraph={glyph.length > 1 || undefined}
      data-pair={small !== null || undefined}
      role="img"
      aria-label={strings.reward.mastered(small === null ? glyph : `${glyph} ${small}`)}
    >
      <span>{glyph}</span>
      {small !== null && <span>{small}</span>}
    </span>
  );
}
