import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLICK_WAIT_MS, installTapRescue, REST_MS, TAP_MAX_PX } from '../../src/platform/taps';

let uninstall: () => void;
let clicks: string[];

/** A pointer event of one finger; `t` is its time stamp (ms). */
function finger(type: string, id: string, t: number, init: PointerEventInit = {}): PointerEvent {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerType: 'touch',
    pointerId: 1,
    ...init,
  });
  Object.defineProperty(event, 'timeStamp', { value: t });
  document.getElementById(id)?.dispatchEvent(event);
  return event;
}
const press = (id: string, from: number, to: number, init: PointerEventInit = {}) => {
  finger('pointerdown', id, from, init);
  finger('pointerup', id, to, init);
};
const browserClick = (id: string) => document.getElementById(id)?.click();

beforeEach(() => {
  vi.useFakeTimers();
  clicks = [];
  document.body.innerHTML =
    '<main id="screen"><button id="a"><i id="icon"></i></button><button id="b"></button></main>';
  for (const el of document.querySelectorAll('main, button')) {
    el.addEventListener('click', (event) => {
      clicks.push(el.id);
      if (el.id !== 'screen') event.stopPropagation();
    });
  }
  uninstall = installTapRescue(document);
});
afterEach(() => {
  uninstall();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('installTapRescue', () => {
  it('sends the click that the browser leaves out after a long press', () => {
    press('icon', 0, 1500);
    expect(clicks).toEqual([]);
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    expect(clicks).toEqual(['a']);
    vi.advanceTimersByTime(5000);
    expect(clicks).toEqual(['a']);
  });

  it('adds nothing when the browser sends the click itself', () => {
    press('a', 0, 100);
    browserClick('a');
    vi.advanceTimersByTime(5000);
    expect(clicks).toEqual(['a']);
  });

  it('drops a click of the same touch that comes too late, but not the next one', () => {
    press('a', 0, 900);
    vi.advanceTimersByTime(CLICK_WAIT_MS + 50);
    browserClick('a'); // e.g. a slow tablet, or already on another screen
    expect(clicks).toEqual(['a']);
    browserClick('b');
    expect(clicks).toEqual(['a', 'b']);
  });

  it('a click long after the rescued tap counts', () => {
    press('a', 0, 900);
    vi.advanceTimersByTime(CLICK_WAIT_MS + 1000);
    browserClick('b');
    expect(clicks).toEqual(['a', 'b']);
  });

  it('a finger that wobbles taps; one that slides away does not', () => {
    finger('pointerdown', 'a', 0, { clientX: 50 });
    finger('pointermove', 'a', 50, { clientX: 50 + TAP_MAX_PX - 1 });
    finger('pointerup', 'a', 100, { clientX: 60 });
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    expect(clicks).toEqual(['a']);
    finger('pointerdown', 'a', 2000, { clientX: 50 });
    finger('pointermove', 'a', 2050, { clientX: 50 + TAP_MAX_PX });
    finger('pointerup', 'a', 2100, { clientX: 50 });
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    expect(clicks).toEqual(['a']);
  });

  it('a palm on the glass blocks no tap, and is none when it lifts', () => {
    finger('pointerdown', 'b', 0, { pointerId: 7 });
    press('a', 1000, 1450); // also a slow one
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    expect(clicks).toEqual(['a']);
    finger('pointerup', 'b', 5000, { pointerId: 7 });
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    expect(clicks).toEqual(['a']);
  });

  it('a palm that came just before the finger is none either', () => {
    finger('pointerdown', 'b', 0, { pointerId: 7 });
    press('a', REST_MS - 100, REST_MS);
    finger('pointerup', 'b', 5000, { pointerId: 7 });
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    expect(clicks).toEqual(['a']);
  });

  it('a palm that lifts while the finger still presses is no tap; the finger is', () => {
    finger('pointerdown', 'b', 0, { pointerId: 7 });
    finger('pointerdown', 'a', 1000);
    finger('pointerup', 'b', 1200, { pointerId: 7 });
    finger('pointerup', 'a', 1700);
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    expect(clicks).toEqual(['a']);
  });

  it('the finger taps also when the palm of its own hand comes down after it', () => {
    finger('pointerdown', 'a', 0);
    finger('pointerdown', 'screen', 150, { pointerId: 7 });
    finger('pointerup', 'a', 500);
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    expect(clicks).toEqual(['a']);
  });

  it('two quick thumbs are two taps', () => {
    finger('pointerdown', 'a', 0);
    finger('pointerdown', 'b', 50, { pointerId: 2 });
    finger('pointerup', 'a', 100);
    finger('pointerup', 'b', 150, { pointerId: 2 });
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    expect(clicks).toEqual(['a', 'b']);
  });

  /** Two contacts, both lifted: the finger on `a`, the other one where `on` says. */
  function together(a: [number, number], on: string, other: [number, number]): string[] {
    const events: Array<[number, () => void]> = [
      [a[0], () => finger('pointerdown', 'a', a[0])],
      [a[1], () => finger('pointerup', 'a', a[1])],
      [other[0], () => finger('pointerdown', on, other[0], { pointerId: 7 })],
      [other[1], () => finger('pointerup', on, other[1], { pointerId: 7 })],
    ];
    for (const [, fire] of events.sort(([s], [t]) => s - t)) fire();
    vi.advanceTimersByTime(CLICK_WAIT_MS);
    return clicks;
  }

  it('a contact beside all buttons never takes the tap away, whenever it comes and goes', () => {
    expect(together([0, 500], 'screen', [150, 1500])).toEqual(['a']);
    clicks = [];
    expect(together([2000, 2600], 'screen', [2350, 2900])).toEqual(['a']);
    clicks = [];
    expect(together([4500, 4900], 'screen', [4000, 5200])).toEqual(['a']);
    clicks = [];
    // a short one is a tap of its own there, as with one finger
    expect(together([6000, 6500], 'screen', [6150, 6350])).toEqual(['screen', 'a']);
  });

  it('long presses on two buttons at once: no guess, because a wrong answer would be stored', () => {
    expect(together([0, 700], 'b', [150, 550])).toEqual([]);
    expect(together([2150, 2650], 'b', [2000, 3500])).toEqual([]);
  });

  it('the first of two contacts on two buttons counts when it also ends first', () => {
    expect(together([0, 500], 'b', [150, 1500])).toEqual(['a']);
  });

  it('two contacts on the same button are one tap', () => {
    expect(together([0, 700], 'icon', [150, 550])).toEqual(['a']);
  });

  it("another finger's click does not swallow the tap before it, and comes second", () => {
    press('a', 0, 900);
    vi.advanceTimersByTime(CLICK_WAIT_MS - 50);
    press('b', 930, 945, { pointerId: 2 });
    browserClick('b');
    expect(clicks).toEqual(['a', 'b']);
    vi.advanceTimersByTime(5000);
    expect(clicks).toEqual(['a', 'b']);
  });

  it('two taps on one button, of which the browser clicks only the second, are two', () => {
    press('a', 0, 900);
    press('a', 920, 960);
    browserClick('a');
    vi.advanceTimersByTime(5000);
    expect(clicks).toEqual(['a', 'a']);
  });

  it('a click that the browser aims at a neighbour is still the click of that touch', () => {
    press('screen', 0, 60); // beside the small button
    browserClick('a');
    vi.advanceTimersByTime(5000);
    expect(clicks).toEqual(['a']);
  });

  it('leaves the mouse, a cancelled touch and a press the control took itself alone', () => {
    press('a', 0, 900, { pointerType: 'mouse' });
    finger('pointerdown', 'a', 1000);
    finger('pointercancel', 'a', 1500);
    finger('pointerup', 'a', 1600);
    const own = (event: Event) => event.preventDefault();
    document.getElementById('b')?.addEventListener('pointerup', own);
    press('b', 2000, 2900);
    vi.advanceTimersByTime(5000);
    expect(clicks).toEqual([]);
  });

  it('sends nothing to a control that is gone or switched off by then', () => {
    press('a', 0, 900);
    document.getElementById('a')?.remove();
    press('b', 1000, 1900);
    document.getElementById('b')?.setAttribute('disabled', '');
    vi.advanceTimersByTime(5000);
    expect(clicks).toEqual([]);
  });

  it('stops with its cleanup, also in the middle of a press', () => {
    press('a', 0, 900);
    finger('pointerdown', 'b', 950);
    uninstall();
    finger('pointerup', 'b', 1900);
    vi.advanceTimersByTime(5000);
    expect(clicks).toEqual([]);
  });
});
