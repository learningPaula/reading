import type { ImageId, WordId } from '../content/types';
import { curriculum, wordPictures } from '../content/curriculum';
import type { PersonalPicture, PersonalWord } from '../content/personalWords';
import { usePersonalWord } from '../session/wordStore';
import { bytesToBase64 } from '../storage/base64';
import styles from './Picture.module.css';
import { picturePath } from './picturePath';

/** How the program repeats the emoji of a plural (G13): 👟 twice, 👓 once. */
const PLURALS: ReadonlyMap<ImageId, number> = new Map(
  curriculum.words
    .filter(({ number }) => number === 'pl')
    .map(({ id, image }) => [image, wordPictures.get(id)?.copies ?? 1]),
);
const COPIES = 3;

const photos = new WeakMap<ArrayBuffer, string>();

/** Not a `blob:` address: WebKit forgets those when iPadOS ends its network process in the background. */
function photoUrl({ bytes, mimeType }: Extract<PersonalPicture, { kind: 'photo' }>): string {
  const url = photos.get(bytes) ?? `data:${mimeType};base64,${bytesToBase64(bytes)}`;
  photos.set(bytes, url);
  return url;
}

interface ImagesProps {
  src: string;
  copies: number;
  testId: string;
  photo?: boolean;
}

/**
 * Decorative for assistive technology: the child hears the word, and a cue word's text must never be
 * shown (G3), not even as alt text.
 */
function Images({ src, copies, testId, photo }: ImagesProps) {
  return (
    <span
      className={styles.picture}
      data-copies={copies}
      data-photo={photo}
      data-testid={testId}
      aria-hidden="true"
    >
      {Array.from({ length: copies }, (_, i) => (
        <img key={i} src={src} alt="" draggable={false} />
      ))}
    </span>
  );
}

interface OwnPictureProps extends Pick<PersonalWord, 'picture' | 'number'> {
  testId: string;
}

/** What the parent chose for a word: a photo, or a drawing of the app. */
export function OwnPicture({ picture, number, testId }: OwnPictureProps) {
  if (picture.kind === 'photo') {
    return <Images src={photoUrl(picture)} copies={1} testId={testId} photo />;
  }
  const { hexcode } = picture;
  const copies = number === 'sg' ? 1 : (PLURALS.get(hexcode) ?? COPIES);
  return <Images src={picturePath(hexcode)} copies={copies} testId={testId} />;
}

/** The picture of a word: of the program or of the parent. */
export function Picture({ word }: { word: WordId }) {
  const own = usePersonalWord(word);
  const testId = `picture-${word}`;
  if (own !== null) return <OwnPicture picture={own.picture} number={own.number} testId={testId} />;
  const picture = wordPictures.get(word);
  if (picture === undefined) return null;
  return <Images src={picturePath(picture.hexcode)} copies={picture.copies} testId={testId} />;
}
