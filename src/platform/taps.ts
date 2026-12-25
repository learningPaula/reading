/** A press that never got farther than this from its start is a tap: a child's finger wobbles. */
export const TAP_MAX_PX = 24;
/** A contact this short is always a tap; a longer one next to others may be a resting palm. */
export const REST_MS = 300;
/** The browser's own click follows the end of a touch within this time, if it comes at all. */
export const CLICK_WAIT_MS = 80;
/** A click that comes still later belongs to the touch that was answered without it. */
const LATE_CLICK_MS = 700;
/**
 * A tap this soon after a screen or a task appeared was meant for the one before it: a child taps
 * fast, and often twice. In a task it is no answer, as nobody has heard the prompt yet.
 */
export const SETTLE_MS = 400;

/** A finger, a palm or a thumb on the glass. */
export interface Contact {
  /** What it came down on, the same value for the same control; null beside all of them. */
  control: unknown;
  /** Time stamp of its pointerdown. */
  at: number;
  /** Maybe a palm: once it lasted REST_MS, lifting it is no tap. */
  doubtful: boolean;
}

/** `a` lies beside all controls and `b` on one: `b` is the finger, whatever their times. */
const isBeside = (a: Contact, b: Contact) => a.control === null && b.control !== null;

/**
 * Which of several contacts is the finger? Time tells: a palm or a thumb was there long before it,
 * or stays after it. Two long presses that began together on two controls cannot be told apart, so
 * neither is a tap: the child repeats a lost tap, but a wrong answer is stored. A lone long press
 * stays a tap, because small children press long.
 */
export function contactDown(contact: Contact, others: Iterable<Contact>): void {
  for (const other of others) {
    if (isBeside(contact, other)) contact.doubtful = true;
    else if (contact.at - other.at > REST_MS) other.doubtful = true;
    else if (!isBeside(other, contact) && other.control !== contact.control) {
      contact.doubtful = true;
    }
  }
}

/** The contacts that came before this one and are still there. */
export function contactUp(contact: Contact, others: Iterable<Contact>): void {
  for (const other of others) {
    if (other.at <= contact.at && !isBeside(contact, other)) other.doubtful = true;
  }
}

/** Whether lifting the contact now is a tap, as far as the other contacts can tell. */
export function endsAsTap({ doubtful, at }: Contact, now: number): boolean {
  return !doubtful || now - at <= REST_MS;
}

interface Press extends Contact {
  target: Element;
  x: number;
  y: number;
  /** Farthest distance from the start so far. */
  far: number;
}

/** A tap whose click from the browser has not come yet. */
interface Tap {
  press: Press;
  up: PointerEvent;
  timer: ReturnType<typeof setTimeout>;
}

const controlOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest('button') : null;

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
  /** In the order of the touches. */
  const waiting: Tap[] = [];
  let answeredAt = -Infinity;
  let sending = false;

  const sendClick = ({ press: { target }, up: { clientX, clientY } }: Tap) => {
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

  /** Takes the first `count` taps out of the queue. */
  const take = (count: number): Tap[] => {
    const taps = waiting.splice(0, count);
    for (const { timer } of taps) clearTimeout(timer);
    return taps;
  };

  const onDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || !(event.target instanceof Element)) return;
    const press: Press = {
      target: event.target,
      control: controlOf(event.target),
      x: event.clientX,
      y: event.clientY,
      at: event.timeStamp,
      far: 0,
      doubtful: false,
    };
    contactDown(press, presses.values());
    presses.set(event.pointerId, press);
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
    contactUp(press, presses.values());
    if (!endsAsTap(press, event.timeStamp) || press.far >= TAP_MAX_PX) return;
    if (event.defaultPrevented) return;
    // the first in the queue by then: every tap waits equally long
    const timer = setTimeout(() => take(1).forEach(sendClick), CLICK_WAIT_MS);
    waiting.push({ press, up: event, timer });
  };

  const onCancel = (event: PointerEvent) => {
    presses.delete(event.pointerId);
  };

  const onClick = (event: MouseEvent) => {
    if (sending) return;
    if (waiting.length > 0) {
      const control = controlOf(event.target);
      const own = waiting.findIndex(({ press }) => press.control === control);
      // no control matches when the browser aimed at a neighbour: the click of the last touch
      const taps = take(own < 0 ? waiting.length : own + 1);
      taps.pop();
      // the touches before it get no click any more, and the child made them first
      taps.forEach(sendClick);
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
    take(waiting.length);
    doc.removeEventListener('pointerdown', onDown, true);
    doc.removeEventListener('pointermove', onMove, true);
    doc.removeEventListener('pointerup', onUp);
    doc.removeEventListener('pointercancel', onCancel, true);
    doc.removeEventListener('click', onClick, true);
  };
}
