import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';

vi.mock('../../src/audio/sfx', () => ({ playSfx: vi.fn(), sfxDurationMs: () => 300 }));

import { playSfx } from '../../src/audio/sfx';
import type { E6Task } from '../../src/engine/types';
import { IDLE_MS } from '../../src/screens/session/useTaskRuntime';
import { run, showTask, TASK_BASE } from './exerciseHarness';

const tile = (syllable: string) => ({
  item: `syl:${syllable}` as const,
  text: syllable.toUpperCase(),
  image: null,
  audio: `syl:${syllable}` as const,
});
const PROMPT = ['phr:to_sa', 'word:lody', 'phr:uloz_to_slowo'] as const;
const LODY: E6Task = {
  ...TASK_BASE,
  exercise: 'E6_BUILD_WORD',
  target: 'word:lody',
  image: '1F368',
  prompt: PROMPT,
  tiles: [tile('dy'), tile('ma'), tile('lo')],
  solution: [2, 0],
};
const [DY, MA, LO] = [0, 1, 2];

/** Slots at y 200..300, tiles at y 400..500; column i at x = i * 120. */
function rectOf(el: Element): DOMRect {
  const [, kind, n] = /^(slot|tile)-(\d)$/.exec(el.getAttribute('data-testid') ?? '') ?? [];
  if (kind === undefined) return new DOMRect(0, 0, 0, 0);
  const moved = /^(-?[\d.]+)px (-?[\d.]+)px$/.exec((el as HTMLElement).style.translate);
  const x = Number(n) * 120 + Number(moved?.[1] ?? 0);
  const y = (kind === 'slot' ? 200 : 400) + Number(moved?.[2] ?? 0);
  return new DOMRect(x, y, 100, 100);
}

const tileEl = (i: number) => screen.getByTestId(`tile-${String(i)}`);
const slots = () => [0, 1].map((i) => screen.getByTestId(`slot-${String(i)}`).textContent);
const at = (i: number, row: 'slot' | 'tile') => ({
  clientX: i * 120 + 50,
  clientY: row === 'slot' ? 250 : 450,
});

function lift(i: number, pointerId = 1) {
  fireEvent.pointerDown(tileEl(i), { pointerId, button: 0, ...at(i, 'tile') });
}
function moveTo(i: number, to: { clientX: number; clientY: number }, pointerId = 1) {
  fireEvent.pointerMove(tileEl(i), { pointerId, ...to });
}
/** The browser sends a click after pointerup when the finger is still over the tile. */
function dropAt(i: number, to: { clientX: number; clientY: number }, pointerId = 1) {
  moveTo(i, to, pointerId);
  fireEvent.pointerUp(tileEl(i), { pointerId, ...to });
  fireEvent.click(tileEl(i), { detail: 1, ...to });
}
function drag(i: number, slot: number) {
  lift(i);
  dropAt(i, at(slot, 'slot'));
}

describe('E6: building a word', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return rectOf(this);
    });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.mocked(playSfx).mockClear();
  });

  it('dragging: every tile is read, then success and the whole word', async () => {
    const { keys, started, answers, onDone } = showTask(LODY, 200);
    await run(700);
    drag(LO, 0);
    expect(slots()).toEqual(['LO', '']);
    await run(300);
    drag(DY, 1);
    expect(answers).toMatchObject([{ answer: 'correct' }]);
    expect(answers[0]?.attempts).toHaveLength(1);
    await run(3000);
    expect(keys()).toEqual([PROMPT.join(' '), 'syl:lo', 'syl:dy', 'word:lody']);
    // "dy", a pause, "lody": without it the child hears "dylody"
    const [tile, word] = started.slice(-2).map(({ at }) => at);
    expect((word ?? 0) - (tile ?? 0)).toBeGreaterThanOrEqual(200 + 100);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a right tile is confirmed by a sound before it speaks: NIE would say "no"', async () => {
    const { keys } = showTask(LODY);
    await run(700);
    drag(LO, 0);
    expect(vi.mocked(playSfx).mock.calls).toEqual([['placed']]);
    await run(150);
    expect(keys()).toHaveLength(1);
    await run(100);
    expect(keys().slice(1)).toEqual(['syl:lo']);
    drag(DY, 1);
    expect(vi.mocked(playSfx).mock.calls).toEqual([['placed'], ['success']]);
    expect(keys()).toHaveLength(2);
    await run(250);
    expect(keys().slice(1)).toEqual(['syl:lo', 'syl:dy']);
  });

  it('the slot under the tile counts: the last syllable may go first', async () => {
    const { answers, attempts } = showTask(LODY);
    await run(700);
    drag(DY, 1);
    expect(slots()).toEqual(['', 'DY']);
    drag(LO, 0);
    expect(attempts).toEqual([]);
    expect(answers).toMatchObject([{ answer: 'correct' }]);
  });

  it('a wrong drop goes back, is read, then the word again; it counts as the first error', async () => {
    const { keys, attempts, answers } = showTask(LODY);
    await run(700);
    drag(MA, 1);
    expect(slots()).toEqual(['', '']);
    expect(tileEl(MA).style.translate).toBe('');
    expect(tileEl(MA)).toHaveAttribute('data-shake', 'true');
    expect(attempts).toMatchObject([{ chosen: 'syl:ma', expected: 'syl:dy', attemptNo: 1 }]);
    await run(1000);
    expect(keys().at(-1)).toBe('syl:ma word:lody');
    drag(LO, 0);
    drag(DY, 1);
    expect(answers).toMatchObject([{ answer: 'secondTry' }]);
  });

  it('a drop outside the slots is no answer', async () => {
    const { attempts, keys } = showTask(LODY);
    await run(700);
    lift(LO);
    dropAt(LO, { clientX: 600, clientY: 100 });
    expect(slots()).toEqual(['', '']);
    expect(tileEl(LO).style.translate).toBe('');
    expect(attempts).toEqual([]);
    expect(playSfx).not.toHaveBeenCalled();
    expect(keys()).toHaveLength(1);
  });

  it('a tap with a wobbling finger is one tap: the tile goes into the first empty slot', async () => {
    const { keys } = showTask(LODY);
    await run(700);
    lift(LO);
    const near = { clientX: at(LO, 'tile').clientX + 15, clientY: at(LO, 'tile').clientY + 12 };
    dropAt(LO, near);
    expect(slots()).toEqual(['LO', '']);
    expect(tileEl(LO).style.translate).toBe('');
    await run(300);
    expect(keys().slice(1)).toEqual(['syl:lo']);
  });

  /** A real event with its own time stamp (fireEvent cannot set it). */
  function fire(
    i: number,
    type: string,
    pointerId: number,
    timeStamp: number,
    where: { clientX: number; clientY: number } = at(i, 'tile'),
  ) {
    const event = new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      pointerId,
      ...where,
    });
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    act(() => {
      tileEl(i).dispatchEvent(event);
    });
    return event;
  }
  const press = (i: number, pointerId: number, timeStamp: number) =>
    fire(i, 'pointerdown', pointerId, timeStamp);
  const lift1 = (i: number, pointerId: number, timeStamp: number) =>
    fire(i, 'pointerup', pointerId, timeStamp);

  it('a palm resting on another tile neither blocks the drag nor answers', async () => {
    const { attempts } = showTask(LODY);
    await run(700);
    press(MA, 1, 1000);
    press(LO, 2, 1200);
    moveTo(LO, at(0, 'slot'), 2);
    fireEvent.pointerUp(tileEl(LO), { pointerId: 2, ...at(0, 'slot') });
    expect(slots()).toEqual(['LO', '']);
    lift1(MA, 1, 9000);
    expect(attempts).toEqual([]);
  });

  it('a palm that lifts while a tile is dragged is no answer', async () => {
    const { attempts, answers } = showTask(LODY);
    await run(700);
    press(MA, 1, 1000);
    press(LO, 2, 1200);
    fire(LO, 'pointermove', 2, 1700, at(0, 'slot'));
    lift1(MA, 1, 1900);
    expect(slots()).toEqual(['', '']);
    fire(LO, 'pointerup', 2, 2100, at(0, 'slot'));
    expect(slots()).toEqual(['LO', '']);
    drag(DY, 1);
    expect(attempts).toEqual([]);
    expect(answers).toMatchObject([{ answer: 'correct' }]);
  });

  it('a palm that comes down during a drag and stays after it is no answer', async () => {
    const { attempts } = showTask(LODY);
    await run(700);
    press(LO, 2, 1000);
    fire(LO, 'pointermove', 2, 1400, at(0, 'slot'));
    press(MA, 1, 1500);
    fire(LO, 'pointerup', 2, 1800, at(0, 'slot'));
    expect(slots()).toEqual(['LO', '']);
    lift1(MA, 1, 3300);
    expect(attempts).toEqual([]);
  });

  it('a slow tap counts while a palm rests on another tile', async () => {
    const { attempts } = showTask(LODY);
    await run(700);
    press(MA, 1, 1000);
    press(LO, 2, 2000);
    lift1(LO, 2, 2450);
    expect(slots()).toEqual(['LO', '']);
    lift1(MA, 1, 9000);
    expect(attempts).toEqual([]);
  });

  /** The palm on MA, at first `dx` px beside the place where it came down. */
  const slide = (i: number, pointerId: number, timeStamp: number, dx: number) => {
    const { clientX, clientY } = at(i, 'tile');
    fire(i, 'pointermove', pointerId, timeStamp, { clientX: clientX + dx, clientY });
  };

  it('a palm that slid a little is no drag: a slow tap still counts', async () => {
    const { attempts } = showTask(LODY);
    await run(700);
    press(MA, 1, 1000);
    slide(MA, 1, 1500, 30);
    press(LO, 2, 2000);
    slide(MA, 1, 2200, 33); // it trembles meanwhile
    lift1(LO, 2, 2450);
    expect(slots()).toEqual(['LO', '']);
    lift1(MA, 1, 9000);
    expect(attempts).toEqual([]);
  });

  it('a palm that lifts while the finger holds another tile is no answer', async () => {
    for (const dx of [0, 12]) {
      const { attempts } = showTask(LODY);
      await run(700);
      press(MA, 1, 1000);
      press(LO, 2, 3000);
      slide(LO, 2, 3050, dx);
      lift1(MA, 1, 3150);
      expect(slots()).toEqual(['', '']);
      lift1(LO, 2, 3300);
      expect(slots()).toEqual(['LO', '']);
      expect(attempts).toEqual([]);
      cleanup();
    }
  });

  it('a palm that comes down just after the finger and stays is no answer', async () => {
    const { attempts } = showTask(LODY);
    await run(700);
    press(LO, 2, 1000);
    press(MA, 1, 1150);
    lift1(LO, 2, 1500);
    lift1(MA, 1, 2150);
    expect(slots()).toEqual(['LO', '']);
    expect(attempts).toEqual([]);
  });

  it('a palm that comes just before a slow finger: no answer rather than a wrong one', async () => {
    const { attempts } = showTask(LODY);
    await run(700);
    press(MA, 1, 1000);
    press(LO, 2, 1150);
    lift1(LO, 2, 1550);
    lift1(MA, 1, 5000);
    expect(slots()).toEqual(['', '']);
    expect(attempts).toEqual([]);
  });

  it('a palm that touches a tile while another one hovers over its slot is no answer', async () => {
    const { attempts } = showTask(LODY);
    await run(700);
    press(LO, 2, 1000);
    fire(LO, 'pointermove', 2, 1400, at(0, 'slot'));
    press(MA, 1, 1800);
    lift1(MA, 1, 2300);
    fire(LO, 'pointerup', 2, 2600, at(0, 'slot'));
    expect(slots()).toEqual(['LO', '']);
    expect(attempts).toEqual([]);
  });

  it('says that it took the press, so nobody adds a click to it (platform/taps.ts)', async () => {
    showTask(LODY);
    await run(700);
    press(LO, 1, 1000);
    expect(lift1(LO, 1, 1900).defaultPrevented).toBe(true);
    drag(DY, 1);
    // after the answer a press is the browser's again: its click skips the praise
    press(MA, 1, 3000);
    expect(lift1(MA, 1, 3900).defaultPrevented).toBe(false);
  });

  it('two quick thumbs are two taps', async () => {
    const { answers } = showTask(LODY);
    await run(700);
    press(LO, 1, 1000);
    press(DY, 2, 1050);
    lift1(LO, 1, 1100);
    lift1(DY, 2, 1150);
    expect(slots()).toEqual(['LO', 'DY']);
    expect(answers).toMatchObject([{ answer: 'correct' }]);
  });

  it('a double tap on a wrong tile is one error', async () => {
    const { attempts } = showTask(LODY);
    await run(700);
    const tap = () => {
      lift(MA);
      dropAt(MA, at(MA, 'tile'));
    };
    tap();
    await run(150);
    tap();
    expect(attempts).toHaveLength(1);
    await run(1500);
    tap(); // later it is a new answer
    expect(attempts).toHaveLength(2);
  });

  it('a click that comes after the next press is not a second tap', async () => {
    const { attempts } = showTask(LODY);
    await run(700);
    lift(MA);
    fireEvent.pointerUp(tileEl(MA), { pointerId: 1, ...at(MA, 'tile') });
    lift(LO, 2);
    await run(900); // past the double-tap guard
    const click = new MouseEvent('click', { bubbles: true, detail: 1 });
    Object.defineProperty(click, 'timeStamp', { value: performance.now() - 850 });
    act(() => {
      tileEl(MA).dispatchEvent(click);
    });
    expect(attempts).toHaveLength(1);
  });

  it('a hint given is stored at once and an interrupted task stays hinted', async () => {
    const first = showTask(LODY);
    await run(700);
    for (let i = 0; i < 3; i++) await run(IDLE_MS + 700);
    expect(tileEl(LO)).toHaveAttribute('data-pulse', 'true');
    expect(first.saveHint).toHaveBeenCalledTimes(1);
    cleanup();
    const again = showTask(LODY, 200, { priorHint: true });
    await run(700);
    drag(LO, 0);
    drag(DY, 1);
    expect(again.answers).toMatchObject([{ answer: 'hinted' }]);
  });

  it('nobody answers for about two minutes: the session rests', async () => {
    const { rest, keys } = showTask(LODY);
    await run(700);
    for (let i = 0; i < 12; i++) await run(IDLE_MS + 600);
    expect(rest).not.toHaveBeenCalled();
    const spoken = keys().length;
    await run(IDLE_MS + 600);
    expect(rest).toHaveBeenCalledTimes(1);
    expect(keys()).toHaveLength(spoken);
  });

  it('the second tap of a double tap on ▶ after a pause is no answer', async () => {
    const { provide, attempts } = showTask(LODY);
    await run(700);
    provide({ paused: true });
    await run(5000);
    provide({ paused: false, replay: 1 });
    await run(150);
    lift(MA);
    dropAt(MA, at(MA, 'tile'));
    expect(attempts).toEqual([]);
  });

  it('a tap after the word skips the rest with the click, not before', async () => {
    const { onDone, keys } = showTask(LODY);
    await run(700);
    drag(LO, 0);
    await run(300);
    drag(DY, 1);
    await run(100);
    fireEvent.click(tileEl(MA), { detail: 1 }); // the word was not read yet: nothing to skip
    await run(700);
    expect(keys().slice(-2)).toEqual(['syl:dy', 'word:lody']);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.pointerDown(tileEl(MA), { pointerId: 3, button: 0, ...at(MA, 'tile') });
    fireEvent.pointerUp(tileEl(MA), { pointerId: 3, ...at(MA, 'tile') });
    expect(onDone).not.toHaveBeenCalled(); // its click would answer the next task
    fireEvent.click(tileEl(MA), { detail: 1 });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows which slot would take the tile', async () => {
    showTask(LODY);
    await run(700);
    lift(LO);
    moveTo(LO, at(1, 'slot'));
    expect(screen.getByTestId('slot-1')).toHaveAttribute('data-over', 'true');
    moveTo(LO, { clientX: 600, clientY: 100 });
    expect(screen.getByTestId('slot-1')).not.toHaveAttribute('data-over');
  });

  it('after two errors only the pulsing tile is taken, into its own slot', async () => {
    const { answers } = showTask(LODY);
    await run(700);
    drag(MA, 0);
    await run(1000);
    drag(MA, 1);
    expect(tileEl(LO)).toHaveAttribute('data-pulse', 'true');
    drag(DY, 1);
    expect(slots()).toEqual(['', '']);
    drag(LO, 1);
    expect(slots()).toEqual(['LO', '']);
    drag(DY, 1);
    expect(answers).toMatchObject([{ answer: 'wrong' }]);
  });

  it('the idle prompt waits while a tile is held', async () => {
    const { keys } = showTask(LODY);
    await run(700);
    lift(LO);
    moveTo(LO, at(0, 'slot'));
    await run(IDLE_MS + 100);
    expect(keys()).toHaveLength(1);
    dropAt(LO, { clientX: 600, clientY: 100 });
    await run(IDLE_MS + 100);
    expect(keys()).toHaveLength(2);
  });

  it('the pause screen and a lost pointer put the tile back without an answer', async () => {
    const { provide, attempts } = showTask(LODY);
    await run(700);
    lift(LO);
    moveTo(LO, at(1, 'slot'));
    provide({ paused: true });
    expect(tileEl(LO).style.translate).toBe('');
    expect(screen.getByTestId('slot-1')).not.toHaveAttribute('data-over');
    dropAt(LO, at(1, 'slot'));
    provide({ paused: false, replay: 1 });
    await run(700);
    lift(LO);
    moveTo(LO, at(1, 'slot'));
    fireEvent.pointerCancel(tileEl(LO), { pointerId: 1 });
    expect(tileEl(LO).style.translate).toBe('');
    expect(attempts).toEqual([]);
    expect(slots()).toEqual(['', '']);
  });
});
