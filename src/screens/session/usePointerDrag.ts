import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

/** Finger travel after which the tile follows the finger. */
export const DRAG_START_PX = 10;
/** A press that never got farther than this from its start is a tap: a child's finger wobbles. */
export const TAP_MAX_PX = 24;
/** The browser's own click follows pointerup within this time; the press was already handled. */
const CLICK_AFTER_MS = 700;

interface Press {
  pointer: number;
  index: number;
  el: HTMLElement;
  x: number;
  y: number;
  dragging: boolean;
  /** Put back by cancel(); kept until the finger is lifted, so the click that follows is known. */
  cancelled: boolean;
  /** Farthest distance from the start so far. */
  far: number;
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

/**
 * Tap or drag a tile with a finger, a mouse or a pen (Pointer Events). Our own hook instead of
 * dnd-kit (docs/UWAGI-DO-SPECYFIKACJI.md, Etap 5): dnd-kit loses taps that wobble by 5 px and all
 * input while a palm rests on the screen, and adds 33 KB. Rules:
 * - tapping stays a full alternative, so a short press is a tap even when the tile moved a little;
 * - no isPrimary check: a palm that touched the screen first must not block the finger;
 * - the tile needs `touch-action: none`, or Chromium takes the pointer away for scrolling;
 * - it moves with `translate`, because the pulse and shake animations own `transform`.
 */
export function usePointerDrag({ enabled, onTap, onMove, onDrop, onEnd }: PointerDragOptions) {
  const press = useRef<Press | null>(null);
  const handledAt = useRef(-Infinity);

  const release = (p: Press, glide: boolean) => {
    if (glide) delete p.el.dataset.dragging;
    p.el.style.translate = '';
    if (!glide) {
      void p.el.offsetWidth; // apply the new place without a transition
      delete p.el.dataset.dragging;
    }
  };

  /** Puts the tile back without an answer (the pause screen, the browser took the pointer). */
  const cancel = useCallback(() => {
    const p = press.current;
    if (p === null || p.cancelled) return;
    p.cancelled = true;
    release(p, true);
    if (p.dragging) onEnd?.();
  }, [onEnd]);

  useEffect(
    () => () => {
      press.current = null;
    },
    [],
  );

  const pointOf = (p: Press, event: PointerEvent<HTMLElement>): DragPoint => ({
    index: p.index,
    tile: p.el.getBoundingClientRect(),
    x: event.clientX,
    y: event.clientY,
  });

  const lost = (event: PointerEvent<HTMLElement>) => {
    if (press.current?.pointer !== event.pointerId) return;
    cancel();
    press.current = null;
  };

  /**
   * The click a browser sends after a press on a tile was handled. After a drag it may land on
   * the tile or on whatever lies behind it, so the background has to ask too.
   */
  const isOwnClick = (event: MouseEvent) =>
    event.detail !== 0 && event.timeStamp - handledAt.current < CLICK_AFTER_MS;

  const tileProps = (index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      const el = event.currentTarget;
      const held = press.current;
      if (event.button !== 0 || (held !== null && !held.cancelled) || el.disabled) return;
      handledAt.current = -Infinity;
      if (!enabled()) return;
      press.current = {
        pointer: event.pointerId,
        index,
        el,
        x: event.clientX,
        y: event.clientY,
        dragging: false,
        cancelled: false,
        far: 0,
      };
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // The pointer is already gone: pointerup or pointercancel ends the press.
      }
    },
    onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
      const p = press.current;
      if (p === null || p.cancelled || p.pointer !== event.pointerId) return;
      const dx = event.clientX - p.x;
      const dy = event.clientY - p.y;
      p.far = Math.max(p.far, Math.hypot(dx, dy));
      if (!p.dragging) {
        if (p.far < DRAG_START_PX) return;
        p.dragging = true;
        p.el.dataset.dragging = 'true';
      }
      p.el.style.translate = `${String(dx)}px ${String(dy)}px`;
      onMove?.(pointOf(p, event));
    },
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
      const p = press.current;
      if (p === null || p.pointer !== event.pointerId) return;
      press.current = null;
      // also after a cancelled press: the click that follows it is no tap
      handledAt.current = event.timeStamp;
      if (p.cancelled) return;
      if (p.far < TAP_MAX_PX) {
        release(p, true);
        if (p.dragging) onEnd?.();
        onTap(p.index);
        return;
      }
      const accepted = onDrop(pointOf(p, event));
      release(p, !accepted);
      onEnd?.();
    },
    onPointerCancel: lost,
    onLostPointerCapture: lost,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (!isOwnClick(event)) onTap(index); // keyboard or assistive technology
    },
  });

  const isDragging = useCallback(
    () => press.current?.dragging === true && !press.current.cancelled,
    [],
  );

  return { tileProps, isOwnClick, cancel, isDragging };
}
