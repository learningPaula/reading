import {
  personalWordId,
  type PersonalPicture,
  type PersonalWord,
} from '../src/content/personalWords';
import { splitWord } from '../src/content/syllables';
import type { ContentIndex, Task } from '../src/engine/types';

/** The picture of PIES. */
export const DRAWING: PersonalPicture = { kind: 'drawing', hexcode: '1F436' };
/** Another photo for every text: words with the same one never stand side by side. */
export const photoOf = (text: string): PersonalPicture => ({
  kind: 'photo',
  bytes: Uint16Array.from([...text], (sign) => sign.charCodeAt(0)).buffer,
  mimeType: 'image/jpeg',
});

/** A word as the parent adds it: a name with a photo of its own, divided by the app. */
export function own(text: string, fields: Partial<PersonalWord> = {}): PersonalWord {
  return {
    id: personalWordId(text),
    text,
    parts: splitWord(text),
    name: true,
    number: 'sg',
    picture: photoOf(text),
    createdAt: 1,
    ...fields,
  };
}

/** Names and other words for the tests that play sessions: every way of spelling, some drawings. */
export const FAMILY: readonly PersonalWord[] = [
  ...'ALA OLA MAMUSIA ZOSIA KASIA JAŚ ADAM TOMEK MIMI ŁUKASZ KRZYŚ MARIA MAŁGOSIA GRAŻYNA ANTEK'
    .split(' ')
    .map((text) => own(text)),
  own('AZOR', { picture: DRAWING }),
  own('ROWEREK', { name: false, picture: DRAWING }),
  own('BUTKI', { name: false, number: 'pl' }),
];

/**
 * A name of the parent keeps its capital among small letters: „Zosia”, its first tile „Zo”. The texts of
 * the task as if it did not, so the other rules hold for them, and what is wrong with the capital.
 */
export function withoutCapital(
  index: ContentIndex,
  task: Task,
  known: ReadonlySet<string>,
): { display: string[]; problems: string[] } {
  const display = [...task.display];
  const word = index.content.words.find(({ id }) => id === task.target);
  const small = display.some((text) => text !== text.toUpperCase());
  if (word?.own?.name !== true || !small) return { display, problems: [] };
  const [first = 0] = task.exercise === 'E6_BUILD_WORD' ? task.solution : [];
  const text = display[first] ?? '';
  const capital = text.charAt(0);
  display[first] = text.toLowerCase();
  const problems: string[] = [];
  if (!word.text.startsWith(text.toUpperCase()) || capital !== word.text.charAt(0)) {
    problems.push(`no capital at the beginning of the name: ${task.display.join(',')}`);
  }
  if (!known.has(capital)) problems.push(`13.4 "${text}": grapheme ${capital} is not known yet`);
  return { display, problems };
}
