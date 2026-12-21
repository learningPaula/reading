import type { ContentIndex, ItemId, LetterId, ProgressMap, SessionRecord } from './types';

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

/** Letter stickers in the order they were earned (the same day: program order). */
export function letterStickers(index: ContentIndex, progress: ProgressMap): LetterId[] {
  const day = (id: LetterId): string => progress[id]?.masteredAt ?? '';
  return index.content.steps
    .flatMap((step) => (step.letter === null ? [] : [step.letter]))
    .filter((id) => day(id) !== '')
    .sort((a, b) => (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : 0));
}

/**
 * Letters with a sticker that no reward has handed over yet, oldest first. A finished session lists
 * in `mastered` everything its reward named, so nothing here depends on the device's clock.
 */
export function unannounced(
  index: ContentIndex,
  progress: ProgressMap,
  sessions: readonly SessionRecord[],
): LetterId[] {
  const named = new Set<ItemId>(sessions.filter(isClosed).flatMap((s) => s.mastered));
  return letterStickers(index, progress).filter((id) => !named.has(id));
}
