const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

function isEditable(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(EDITABLE_SELECTOR) !== null;
}

/**
 * Blocks browser gestures a small child triggers by accident: pinch-zoom (Safari gesture*
 * events and multi-touch moves; iOS ignores user-scalable=no in Safari tabs), double-tap zoom,
 * the long-press menu, text selection and native image drag.
 * Editable fields keep native behaviour so the parent can type and paste.
 * CSS does the rest (touch-action, user-select, -webkit-touch-callout, overscroll-behavior).
 * Returns a cleanup function.
 */
export function installGestureGuards(doc: Document = document): () => void {
  const preventAlways = (event: Event) => event.preventDefault();
  const preventOutsideEditable = (event: Event) => {
    if (!isEditable(event.target)) event.preventDefault();
  };
  const preventMultiTouch = (event: Event) => {
    if ((event as TouchEvent).touches.length > 1) event.preventDefault();
  };

  const listeners: ReadonlyArray<readonly [string, (event: Event) => void]> = [
    ['gesturestart', preventAlways],
    ['gesturechange', preventAlways],
    ['gestureend', preventAlways],
    ['touchmove', preventMultiTouch],
    ['contextmenu', preventOutsideEditable],
    ['selectstart', preventOutsideEditable],
    ['dragstart', preventOutsideEditable],
    ['dblclick', preventOutsideEditable],
  ];
  const options: AddEventListenerOptions = { passive: false };

  for (const [type, listener] of listeners) doc.addEventListener(type, listener, options);
  return () => {
    for (const [type, listener] of listeners) doc.removeEventListener(type, listener, options);
  };
}
