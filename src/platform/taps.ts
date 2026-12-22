/** A press that never got farther than this from its start is a tap: a child's finger wobbles. */
export const TAP_MAX_PX = 24;
/**
 * A palm or thumb rests on the glass when it was there this long before another finger came, or
 * when it stayed after that finger for this long in all. A lone long press stays a tap: small
 * children press long.
 */
export const REST_MS = 300;
/** The browser's own click follows the end of a touch within this time, if it comes at all. */
export const CLICK_WAIT_MS = 80;
/** A click that comes still later belongs to the touch that was answered without it. */
const LATE_CLICK_MS = 700;

interface Press {
  target: Element;
  x: number;
  y: number;
  at: number;
  /** Farthest distance from the start so far. */
  far: number;
  resting: boolean;
  /** Another press began later and ended earlier. */
  outlived: boolean;
}

/**
 * Sends the click that the browser leaves out. Chromium gives none when a finger stays on the glass
 * for more than about 0.7 s, wobbles by more than 15 px, or while a palm rests anywhere on it.
 * Small children do all of that, and to them the button would look broken. So every control keeps
 * its plain onClick, also for ▶ (where the browser's own click, the usual case, unlocks the sound),
 * and only a press that ended without one gets it from here.
 *
 * For the child's screens; the parent's keep the browser's rules. A control that acts on the press
 * itself (the tiles of E6, usePointerDrag.ts) says so with preventDefault() on pointerup.
 */
export function installTapRescue(doc: Document = document): () => void {
  /** By pointerId. */
  const presses = new Map<number, Press>();
  const waiting = new Set<ReturnType<typeof setTimeout>>();
  let answeredAt = -Infinity;
  let sending = false;

  const stopWaiting = () => {
    for (const timer of waiting) clearTimeout(timer);
    waiting.clear();
  };

  const sendClick = (target: Element, { clientX, clientY }: PointerEvent) => {
    if (!target.isConnected || target.closest(':disabled') !== null) return;
    answeredAt = performance.now();
    sending = true;
    try {
      target.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX, clientY }),
      );
    } finally {
      sending = false;
    }
  };

  const onDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || !(event.target instanceof Element)) return;
    const at = event.timeStamp;
    for (const other of presses.values()) if (at - other.at > REST_MS) other.resting = true;
    presses.set(event.pointerId, {
      target: event.target,
      x: event.clientX,
      y: event.clientY,
      at,
      far: 0,
      resting: false,
      outlived: false,
    });
  };

  const onMove = (event: PointerEvent) => {
    const press = presses.get(event.pointerId);
    if (press === undefined) return;
    press.far = Math.max(press.far, Math.hypot(event.clientX - press.x, event.clientY - press.y));
  };

  const onUp = (event: PointerEvent) => {
    const press = presses.get(event.pointerId);
    if (press === undefined) return;
    onMove(event);
    presses.delete(event.pointerId);
    for (const other of presses.values()) if (other.at <= press.at) other.outlived = true;
    const rested = press.resting || (press.outlived && event.timeStamp - press.at > REST_MS);
    if (rested || press.far >= TAP_MAX_PX || event.defaultPrevented) return;
    const timer = setTimeout(() => {
      waiting.delete(timer);
      sendClick(press.target, event);
    }, CLICK_WAIT_MS);
    waiting.add(timer);
  };

  const onCancel = (event: PointerEvent) => {
    presses.delete(event.pointerId);
  };

  const onClick = (event: MouseEvent) => {
    if (sending) return;
    if (waiting.size > 0) {
      stopWaiting();
      return;
    }
    if (performance.now() - answeredAt > LATE_CLICK_MS) return;
    answeredAt = -Infinity;
    event.stopImmediatePropagation();
    event.preventDefault();
  };

  doc.addEventListener('pointerdown', onDown, true);
  doc.addEventListener('pointermove', onMove, true);
  // the bubble phase: after the control's own handler, which may have taken the press
  doc.addEventListener('pointerup', onUp);
  doc.addEventListener('pointercancel', onCancel, true);
  doc.addEventListener('click', onClick, true);
  return () => {
    stopWaiting();
    doc.removeEventListener('pointerdown', onDown, true);
    doc.removeEventListener('pointermove', onMove, true);
    doc.removeEventListener('pointerup', onUp);
    doc.removeEventListener('pointercancel', onCancel, true);
    doc.removeEventListener('click', onClick, true);
  };
}
