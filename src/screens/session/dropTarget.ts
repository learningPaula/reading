type Rect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

/** The tile covers at least this part of the slot (ANALIZA §4: "z dużą tolerancją upuszczenia"). */
const MIN_COVER = 0.2;
/** The finger inside a slot decides between two slots covered about equally. */
const FINGER_BONUS = 0.3;
/** When the tile covers no slot enough, the finger may end this far outside one. */
const FINGER_MARGIN_PX = 16;

/**
 * The slot a dropped tile belongs to: the one it covers most, because that is what the child sees;
 * null when it missed them all. A null target is a slot that takes nothing (already filled).
 */
export function dropTarget(
  tile: Rect,
  finger: { x: number; y: number },
  targets: readonly (Rect | null)[],
): number | null {
  /** How far the finger is outside the slot, in px; 0 = inside. */
  const outside = (t: Rect) =>
    Math.max(t.left - finger.x, finger.x - t.right, t.top - finger.y, finger.y - t.bottom, 0);
  let best: number | null = null;
  let bestScore = 0;
  let nearest: number | null = null;
  let nearestPx = FINGER_MARGIN_PX;
  targets.forEach((t, i) => {
    if (t === null) return;
    const width = Math.min(tile.right, t.right) - Math.max(tile.left, t.left);
    const height = Math.min(tile.bottom, t.bottom) - Math.max(tile.top, t.top);
    const area = (t.right - t.left) * (t.bottom - t.top);
    const cover = width > 0 && height > 0 && area > 0 ? (width * height) / area : 0;
    const score = cover + (outside(t) === 0 ? FINGER_BONUS : 0);
    if (score >= MIN_COVER && score > bestScore) {
      best = i;
      bestScore = score;
    }
    if (outside(t) <= nearestPx) {
      nearest = i;
      nearestPx = outside(t);
    }
  });
  return best ?? nearest;
}
