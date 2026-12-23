import { inSmall } from '../content/graphemes';
import { smallOf } from './ids';
import { knowsSmall } from './program';
import type { ContentIndex, ItemId, LetterId, ProgressMap, SessionRecord, SmallId } from './types';

/**
 * The sticker album (SPEC §3.4) is not stored: it follows from the sessions and the progress, so
 * it cannot disagree with them and needs no migration.
 */

const isClosed = (s: SessionRecord): boolean => typeof s.endedAt === 'number';
export const slotOf = (s: SessionRecord): string => `${s.date} ${s.kind}`;

/** Days and kinds whose session is over: nothing of them is open any more. */
export function finishedSlots(sessions: readonly SessionRecord[]): Set<string> {
  const slots = new Set(sessions.map(slotOf));
  for (const s of sessions) if (!isClosed(s)) slots.delete(slotOf(s));
  return slots;
}

/**
 * Stickers for sessions: one per day and kind (regular, extra). Counting records would give two on
 * a day when a session was replaced (it is closed too, with an ordinary end reason).
 */
export function sessionStickers(sessions: readonly SessionRecord[]): number {
  return finishedSlots(sessions).size;
}

/** The mastered ones in the order they were earned (the same day: as given). */
function earned<Id extends ItemId>(progress: ProgressMap, ids: readonly Id[]): Id[] {
  const day = (id: Id): string => progress[id]?.masteredAt ?? '';
  return ids
    .filter((id) => day(id) !== '')
    .sort((a, b) => (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : 0));
}

const letterIds = (index: ContentIndex): LetterId[] =>
  index.content.steps.flatMap((step) => (step.letter === null ? [] : [step.letter]));

/** Letter stickers in the order they were earned (the same day: program order). */
export function letterStickers(index: ContentIndex, progress: ProgressMap): LetterId[] {
  return earned(progress, letterIds(index));
}

/**
 * The small letter on a letter's sticker: „A” becomes „A a” when the child has mastered the small a. Ł
 * has no small item: its sticker shows both as soon as the child knows the small l.
 */
export function smallOnSticker(
  index: ContentIndex,
  progress: ProgressMap,
  id: LetterId,
): string | null {
  const small = smallOf(index, id);
  if (small !== undefined) return progress[small.id]?.masteredAt == null ? null : small.glyph;
  const glyph = index.letters.get(id)?.glyph;
  return glyph !== undefined && knowsSmall(progress, glyph) ? inSmall(glyph) : null;
}

/**
 * Letters, then small letters, with a sticker that no reward has handed over yet, oldest first. A small
 * letter waits for its capital: „A a” is one sticker, and the album has a place only for a mastered A. A
 * finished session lists in `mastered` everything its reward named, so nothing here depends on the
 * device's clock.
 */
export function unannounced(
  index: ContentIndex,
  progress: ProgressMap,
  sessions: readonly SessionRecord[],
): (LetterId | SmallId)[] {
  const named = new Set<ItemId>(sessions.filter(isClosed).flatMap((s) => s.mastered));
  const small = index.content.smallLetters
    .filter(({ letter }) => progress[letter]?.masteredAt != null)
    .map(({ id }) => id);
  return [...letterStickers(index, progress), ...earned(progress, small)].filter(
    (id) => !named.has(id),
  );
}
