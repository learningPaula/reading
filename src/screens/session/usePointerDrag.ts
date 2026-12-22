import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { contactDown, contactUp, endsAsTap, TAP_MAX_PX, type Contact } from '../../platform/taps';

/** Finger travel after which the tile follows the finger. */
export const DRAG_START_PX = 10;
/** Farther than a palm slides: such a tile is being dragged, also while it hovers over a slot. */
const DRAG_SURE_PX = 100;
/** The browser's own click follows pointerup within this time; the press was already handled. */
const CLICK_AFTER_MS = 700;

interface Point {
  x: number;
  y: number;
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

interface Press extends Contact {
  /** The index of its tile. */
  control: number;
  el: HTMLElement;
  start: Point;
  here: Point;
  /** Where it was when the latest press on any tile began. */
  mark: Point;
  /** Farthest distance from the start so far. */
  far: number;
  dragging: boolean;
  /** Put back by cancel() or never followed; kept until the finger lifts, to know its click. */
  cancelled: boolean;
}

/** Where a dragged tile is now. */
export interface DragPoint {
  index: number;
  tile: DOMRect;
  x: number;
  y: number;
}

interface PointerDragOptions {
  /** False: presses are left to the browser, and its click calls onTap (skipping the feedback). */
  enabled: () => boolean;
  onTap: (index: number) => void;
  onMove?: (point: DragPoint) => void;
  /** Returns true when the tile was accepted (it does not glide back). */
  onDrop: (point: DragPoint) => boolean;
  /** Every drag ends with this, also one the browser or a pause took away. */
  onEnd?: () => void;
}

/** Puts the tile back; without `glide` at once, because it was accepted and is gone. */
function release(p: Press, glide: boolean): void {
  if (glide) delete p.el.dataset.dragging;
  p.el.style.translate = '';
  if (!glide) {
    void p.el.offsetWidth; // apply the new place without a transition
    delete p.el.dataset.dragging;
  }
}

function pointOf(p: Press, event: PointerEvent<HTMLElement>): DragPoint {
  return {
    index: p.control,
    tile: p.el.getBoundingClientRect(),
    x: event.clientX,
    y: event.clientY,
  };
}

/**
 * Tap or drag a tile with a finger, a mouse or a pen (Pointer Events). Our own hook instead of
 * dnd-kit (docs/UWAGI-DO-SPECYFIKACJI.md, Etap 5): dnd-kit loses taps that wobble by 5 px and all
 * input while a palm rests on the screen, and adds 33 KB. Rules:
 * - tapping stays a full alternative, so a short press is a tap even when the tile moved a little;
 * - every pointer has its own press: a palm or thumb resting on one tile blocks no other tile and
 *   is no answer when it lifts, before or after the finger. Time tells them apart (platform/taps.ts)
 *   and so does a drag: a tile that travels is under the finger, so everything else is a palm;
 * - the tile needs `touch-action: none`, or Chromium takes the pointer away for scrolling;
 * - it moves with `translate`, because the pulse and shake animations own `transform`.
 */
export function usePointerDrag({ enabled, onTap, onMove, onDrop, onEnd }: PointerDragOptions) {
  /** By pointerId. */
  const [presses] = useState(() => new Map<number, Press>());
  /**
   * Tiles whose press was handled at pointerup, with the time: one click each is still to come.
   * By tile, because with two fingers the click may arrive after the next pointerdown.
   */
  const [clicksToCome] = useState(() => new Map<number, number>());
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  });

  const cancelPress = useCallback((p: Press) => {
    if (p.cancelled) return;
    p.cancelled = true;
    release(p, true);
    if (p.dragging) onEndRef.current?.();
  }, []);

  /** Puts every tile back without an answer (the pause screen). */
  const cancel = useCallback(() => {
    for (const p of presses.values()) cancelPress(p);
  }, [cancelPress, presses]);

  useEffect(
    () => () => {
      presses.clear();
    },
    [presses],
  );

  const doubtOthers = (p: Press) => {
    for (const other of presses.values()) if (other !== p) other.doubtful = true;
  };

  const lost = (event: PointerEvent<HTMLElement>) => {
    const p = presses.get(event.pointerId);
    if (p === undefined) return;
    presses.delete(event.pointerId);
    cancelPress(p);
  };

  const takeClick = (index: number, event: MouseEvent): boolean => {
    const at = clicksToCome.get(index);
    if (at === undefined || event.detail === 0) return false;
    clicksToCome.delete(index);
    return event.timeStamp - at < CLICK_AFTER_MS;
  };

  /**
   * For the background: the click a browser sends after a press on a tile was handled. After a
   * drag it may land on whatever lies behind the tile.
   */
  const isOwnClick = (event: MouseEvent): boolean =>
    [...clicksToCome.keys()].filter((index) => takeClick(index, event)).length > 0;

  const tileProps = (index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      const el = event.currentTarget;
      if (event.button !== 0 || el.disabled || !enabled()) return;
      const others = [...presses.values()].filter((other) => !other.cancelled);
      const here = { x: event.clientX, y: event.clientY };
      const p: Press = {
        control: index,
        el,
        start: here,
        here,
        mark: here,
        far: 0,
        at: event.timeStamp,
        dragging: false,
        cancelled: others.some((other) => other.control === index), // a second finger on the tile
        doubtful: others.some((other) => other.far >= DRAG_SURE_PX),
      };
      contactDown(p, others);
      for (const other of others) other.mark = other.here;
      presses.set(event.pointerId, p);
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // The pointer is already gone: pointerup or pointercancel ends the press.
      }
    },
    onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
      const p = presses.get(event.pointerId);
      if (p === undefined || p.cancelled) return;
      p.here = { x: event.clientX, y: event.clientY };
      p.far = Math.max(p.far, distance(p.start, p.here));
      // not one that slid earlier and rests now: every slow tap would be lost while it stays
      if (distance(p.mark, p.here) >= TAP_MAX_PX) doubtOthers(p);
      if (!p.dragging) {
        if (p.far < DRAG_START_PX) return;
        p.dragging = true;
        p.el.dataset.dragging = 'true';
      }
      p.el.style.translate = `${String(p.here.x - p.start.x)}px ${String(p.here.y - p.start.y)}px`;
      onMove?.(pointOf(p, event));
    },
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
      const p = presses.get(event.pointerId);
      if (p === undefined) return;
      presses.delete(event.pointerId);
      event.preventDefault(); // ours: no click has to be added (platform/taps.ts)
      contactUp(p, presses.values());
      // also after a cancelled press: the click that follows it is no tap
      clicksToCome.set(p.control, event.timeStamp);
      if (p.cancelled) return;
      if (p.far < TAP_MAX_PX) {
        release(p, true);
        if (p.dragging) onEnd?.();
        if (endsAsTap(p, event.timeStamp)) onTap(p.control);
        return;
      }
      doubtOthers(p);
      const accepted = onDrop(pointOf(p, event));
      release(p, !accepted);
      onEnd?.();
    },
    onPointerCancel: lost,
    onLostPointerCapture: lost,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (!takeClick(index, event)) onTap(index); // keyboard, assistive technology, or not enabled
    },
  });

  const isDragging = useCallback(
    () => [...presses.values()].some((p) => p.dragging && !p.cancelled),
    [presses],
  );

  return { tileProps, isOwnClick, cancel, isDragging };
}
