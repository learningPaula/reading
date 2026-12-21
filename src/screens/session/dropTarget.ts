type Rect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

/** The finger may end this far outside a slot. */
const FINGER_MARGIN_PX = 16;
/** Or the tile covers at least this part of the slot (ANALIZA §4: "duża tolerancja upuszczenia"). */
const MIN_COVER = 0.2;

/**
 * The slot a dropped tile belongs to: the one it covers most, or the one under the finger; null
 * when it missed them all. A null target is a slot that takes nothing (already filled).
 */
export function dropTarget(
  tile: Rect,
  finger: { x: number; y: number },
  targets: readonly (Rect | null)[],
): number | null {
  let best: number | null = null;
  let bestScore = 0;
  targets.forEach((t, i) => {
    if (t === null) return;
    const width = Math.min(tile.right, t.right) - Math.max(tile.left, t.left);
    const height = Math.min(tile.bottom, t.bottom) - Math.max(tile.top, t.top);
    const area = (t.right - t.left) * (t.bottom - t.top);
    const cover = width > 0 && height > 0 && area > 0 ? (width * height) / area : 0;
    const under =
      finger.x >= t.left - FINGER_MARGIN_PX &&
      finger.x <= t.right + FINGER_MARGIN_PX &&
      finger.y >= t.top - FINGER_MARGIN_PX &&
      finger.y <= t.bottom + FINGER_MARGIN_PX;
    const score = cover + (under ? 1 : 0);
    if ((under || cover >= MIN_COVER) && score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}
