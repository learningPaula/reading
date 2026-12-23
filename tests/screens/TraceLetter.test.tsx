import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';

vi.mock('../../src/audio/sfx', () => ({ playSfx: vi.fn(), sfxDurationMs: () => 300 }));

import { playSfx } from '../../src/audio/sfx';
import { strokesOf } from '../../src/content/strokes';
import type { E9Task } from '../../src/engine/types';
import { IDLE_MS, IDLE_REPEATS_BEFORE_REST } from '../../src/screens/session/useTaskRuntime';
import { frameOf, strokeLine, type Point } from '../../src/session/tracing';
import { run, showTask, TASK_BASE } from './exerciseHarness';

const PROMPT = ['phr:popatrz_jak_sie_pisze', 'ph:t'] as const;
/** Two straight strokes. */
const T: E9Task = {
  ...TASK_BASE,
  exercise: 'E9_TRACE_LETTER',
  target: 'letter:t',
  source: 'trace',
  graded: false,
  prompt: PROMPT,
  glyph: 'T',
};
const lines = (strokesOf('T') ?? []).map(strokeLine);
const frame = frameOf(lines);

/** The card on the screen: 100 px from the left, 50 px from the top, half a pixel for a unit. */
const onScreen = ({ x, y }: Point) => ({
  clientX: 100 + (x - frame.x) / 2,
  clientY: 50 + (y - frame.y) / 2,
});
const pointOf = (stroke: number, part: number): Point => {
  const { points } = lines[stroke] ?? { points: [] };
  const point = points[Math.round(part * (points.length - 1))];
  if (point === undefined) throw new Error('no point');
  return point;
};
const exercise = () => screen.getByTestId('exercise');
const press = (at: Point, pointerId = 1) =>
  fireEvent.pointerDown(exercise(), { pointerId, button: 0, ...onScreen(at) });
const move = (at: Point, pointerId = 1) =>
  fireEvent.pointerMove(exercise(), { pointerId, ...onScreen(at) });
/** The browser sends its click after pointerup. */
const lift = (at: Point, pointerId = 1) => {
  fireEvent.pointerUp(exercise(), { pointerId, ...onScreen(at) });
  fireEvent.click(exercise(), { detail: 1, ...onScreen(at) });
};
/** From the ball along a part of a stroke; the finger stays down. */
const lead = (stroke: number, to = 1, from = 0) => {
  press(pointOf(stroke, from));
  for (let k = 1; k <= 10; k++) move(pointOf(stroke, from + ((to - from) * k) / 10));
};
const write = (stroke: number) => {
  lead(stroke);
  lift(pointOf(stroke, 1));
};
const ball = () => screen.getByTestId('trace-ball');
const place = () => (ball().getAttribute('transform') ?? '').match(/-?[\d.]+/g)?.map(Number);
const paw = () => screen.queryByTestId('trace-paw');

describe('E9: writing a letter with a finger', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(100, 50, frame.w / 2, frame.h / 2),
    );
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.mocked(playSfx).mockClear();
  });

  it("the paw shows the way while the voice says the sound; then it is the child's turn", async () => {
    const { keys, answers } = showTask(T);
    expect(exercise()).toHaveAttribute('data-target', 'letter:t');
    await run(100);
    expect(keys()).toEqual([PROMPT.join(' ')]);
    expect(paw()).not.toBeNull();
    await run(1000);
    expect(place()?.[1]).toBeGreaterThan(-600); // on its way down
    await run(4000);
    expect(paw()).toBeNull();
    // the ball is back at the beginning
    expect(place()).toEqual([pointOf(0, 0).x, pointOf(0, 0).y]);
    expect(keys()).toEqual([PROMPT.join(' '), 'phr:teraz_ty']);
    expect(answers).toEqual([]);
  });

  it('a finger leads the ball along the strokes; the whole letter says its sound', async () => {
    const setMood = vi.fn();
    const { keys, answers, onDone } = showTask(T, 200, { setMood });
    await run(6000);
    write(0);
    expect(vi.mocked(playSfx).mock.calls).toEqual([['placed']]);
    expect(place()).toEqual([pointOf(1, 0).x, pointOf(1, 0).y]);
    expect(answers).toEqual([]);
    write(1);
    expect(answers).toMatchObject([{ taskId: T.id, answer: 'ungraded', attempts: [] }]);
    expect(vi.mocked(playSfx).mock.calls).toEqual([['placed'], ['success']]);
    expect(setMood).toHaveBeenCalledWith('happy');
    expect(screen.getByTestId('trace-letter')).toHaveAttribute('data-written', 'true');
    expect(screen.queryByTestId('trace-ball')).toBeNull();
    await run(2500);
    expect(keys().at(-1)).toBe('ph:t');
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('the child may begin at once: the voice goes on, and nobody says "Teraz ty!"', async () => {
    const { keys, cut } = showTask(T);
    await run(600);
    expect(paw()).not.toBeNull();
    lead(0, 0.5);
    expect(paw()).toBeNull();
    const at = place();
    expect(at?.[1]).toBeCloseTo(pointOf(0, 0.5).y, -1);
    await run(5000);
    expect(place()).toEqual(at);
    expect(keys()).toEqual([PROMPT.join(' ')]);
    expect(cut).toEqual([]);
  });

  it('a touch that takes no ball leaves the paw and the voice alone', async () => {
    const { keys, cut } = showTask(T);
    await run(900);
    const { x, y } = pointOf(0, 1);
    for (const at of [pointOf(1, 1), pointOf(0, 0.6), { x: x + 900, y }, { x, y: y + 400 }]) {
      press(at);
      lift(at);
      expect(paw()).not.toBeNull();
      await run(300);
    }
    await run(5000);
    expect(paw()).toBeNull();
    expect(keys()).toEqual([PROMPT.join(' '), 'phr:teraz_ty']);
    expect(cut).toEqual([]);
  });

  it('a tap on the ball stops the paw, but the child still hears what to do', async () => {
    const { keys } = showTask(T);
    await run(900);
    press(pointOf(0, 0));
    lift(pointOf(0, 0));
    expect(paw()).toBeNull();
    await run(3000);
    expect(keys()).toEqual([PROMPT.join(' '), 'phr:teraz_ty']);
  });

  it('a touch beside the ball changes nothing; the ball hops to say where it is', async () => {
    const { answers } = showTask(T);
    await run(6000);
    const before = ball().querySelector('[data-hops]')?.getAttribute('data-hops');
    press(pointOf(1, 1));
    expect(place()).toEqual([pointOf(0, 0).x, pointOf(0, 0).y]);
    expect(ball().querySelector('[data-hops]')?.getAttribute('data-hops')).not.toBe(before);
    lift(pointOf(1, 1));
    expect(answers).toEqual([]);
  });

  it('lifting the finger leaves the ball where it is; the next touch goes on from there', async () => {
    const { answers } = showTask(T);
    await run(6000);
    lead(0, 0.6);
    lift(pointOf(0, 0.6));
    const at = place();
    move(pointOf(0, 0.9)); // no finger on the glass: a mouse without its button
    expect(place()).toEqual(at);
    lead(0, 1, 0.6);
    lift(pointOf(0, 1));
    expect(place()).toEqual([pointOf(1, 0).x, pointOf(1, 0).y]);
    write(1);
    expect(answers).toHaveLength(1);
  });

  it('a touch in the first 400 ms belongs to the task before; if the finger stays, it takes the ball', async () => {
    showTask(T);
    await run(200);
    lead(0, 0.4);
    expect(paw()).not.toBeNull();
    await run(300);
    for (const part of [0, 0.1, 0.2, 0.3]) move(pointOf(0, part));
    expect(paw()).toBeNull();
    expect(place()?.[1]).toBeCloseTo(pointOf(0, 0.3).y, -1);
  });

  it('8 seconds without progress: the paw shows the rest of the letter', async () => {
    const { keys } = showTask(T);
    await run(6000);
    lead(0, 0.5);
    await run(IDLE_MS - 1000);
    move(pointOf(0, 0.7)); // still at it
    await run(IDLE_MS - 1000);
    expect(paw()).toBeNull();
    await run(1200);
    expect(paw()).not.toBeNull();
    expect(place()?.[1]).toBeCloseTo(pointOf(0, 0.7).y, -1);
    expect(keys().slice(2)).toEqual([PROMPT.join(' ')]);
    // the finger goes on: it has the ball again
    move(pointOf(0, 0.8));
    expect(paw()).toBeNull();
    expect(place()?.[1]).toBeCloseTo(pointOf(0, 0.8).y, -1);
  });

  it('a finger that only rests on the ball does not stop the paw', async () => {
    const { keys } = showTask(T);
    await run(6000);
    lead(0, 0.5);
    const { x, y } = pointOf(0, 0.5);
    await run(IDLE_MS + 500);
    for (let k = 0; k < 14; k++) {
      // it trembles, and once it pulls the wrong way and comes back
      move(k === 7 ? { x: x + 180, y } : { x: x + (k % 2) * 6, y: y + (k % 3) * 6 });
      expect(paw()).not.toBeNull();
      await run(100);
    }
    await run(4000);
    expect(paw()).toBeNull();
    expect(place()?.[1]).toBeCloseTo(y, -1);
    expect(keys().slice(2)).toEqual([PROMPT.join(' '), 'phr:teraz_ty']);
    move(pointOf(0, 0.8));
    expect(place()?.[1]).toBeCloseTo(pointOf(0, 0.8).y, -1);
  });

  it('a child who keeps trying the wrong way is shown the way', async () => {
    showTask(T);
    await run(6000);
    const { x, y } = pointOf(0, 0);
    let shown = 0;
    for (let k = 0; k < 10; k++) {
      press({ x, y });
      for (const right of [60, 120, 180, 240, 300]) move({ x: x + right, y });
      lift({ x: x + 300, y });
      await run(1200);
      if (paw() !== null) shown += 1;
    }
    expect(place()).toEqual([x, y]);
    expect(shown).toBeGreaterThan(0);
  });

  it('🔊 while the paw still moves: the whole instruction again, and only then the turn', async () => {
    const { keys, cut, provide } = showTask(T);
    await run(1500); // the voice is over, the paw is not
    expect(paw()).not.toBeNull();
    provide({ replay: 1 });
    await run(7000);
    expect(keys()).toEqual([PROMPT.join(' '), PROMPT.join(' '), 'phr:teraz_ty']);
    expect(cut).toEqual([]);
  });

  it('a knuckle beside the ball does not take it from the finger that leads it', async () => {
    showTask(T);
    await run(6000);
    lead(0, 0.3);
    const hops = () => ball().querySelector('[data-hops]')?.getAttribute('data-hops');
    const before = hops();
    const { x, y } = pointOf(0, 0.3);
    press({ x: x + 90, y }, 2);
    press({ x: x + 700, y }, 3); // a palm far away
    expect(hops()).toBe(before);
    for (const part of [0.4, 0.5, 0.6]) move(pointOf(0, part));
    expect(place()?.[1]).toBeCloseTo(pointOf(0, 0.6).y, -1);
    // a finger that has stopped leading (its end may be lost) gives the ball to a new one
    await run(1000);
    press(pointOf(0, 0.6), 4);
    for (const part of [0.7, 0.8]) move(pointOf(0, part), 4);
    expect(place()?.[1]).toBeCloseTo(pointOf(0, 0.8).y, -1);
  });

  it('nobody there: after 12 repeats the session rests', async () => {
    const { rest } = showTask(T);
    await run((IDLE_REPEATS_BEFORE_REST + 1) * (IDLE_MS + 6000));
    expect(rest).toHaveBeenCalledTimes(1);
  });

  it('the pause takes the ball from the finger; then the paw shows the rest', async () => {
    const { provide, keys } = showTask(T);
    await run(6000);
    lead(0, 0.5);
    provide({ paused: true });
    move(pointOf(0, 0.8));
    const at = place();
    expect(at?.[1]).toBeCloseTo(pointOf(0, 0.5).y, -1);
    provide({ paused: false, replay: 1 });
    await run(100);
    expect(paw()).not.toBeNull();
    expect(keys().at(-1)).toBe(PROMPT.join(' '));
    await run(6000);
    expect(place()).toEqual(at);
  });

  it('the finger that wrote the letter does not skip its sound; a new tap does', async () => {
    const { onDone } = showTask(T, 200, { nextPraise: () => 'phr:brawo' });
    await run(6000);
    write(0);
    lead(1);
    await run(500); // the sound was heard, the praise begins
    lift(pointOf(1, 1));
    expect(onDone).not.toHaveBeenCalled();
    press(pointOf(0, 0));
    lift(pointOf(0, 0));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a dot needs only a touch', async () => {
    const i: E9Task = { ...T, target: 'small:i', glyph: 'i' };
    const drawn = (strokesOf('i') ?? []).map(strokeLine);
    const card = frameOf(drawn);
    vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue(
      new DOMRect(0, 0, card.w, card.h),
    );
    const { answers } = showTask(i);
    await run(6000);
    const [stem, dot] = drawn;
    const there = (p?: Point) => ({
      clientX: (p?.x ?? 0) - card.x,
      clientY: (p?.y ?? 0) - card.y,
    });
    fireEvent.pointerDown(exercise(), { pointerId: 1, button: 0, ...there(stem?.points[0]) });
    for (const p of stem?.points ?? []) {
      fireEvent.pointerMove(exercise(), { pointerId: 1, ...there(p) });
    }
    fireEvent.pointerUp(exercise(), { pointerId: 1, ...there(stem?.points.at(-1)) });
    expect(answers).toEqual([]);
    fireEvent.pointerDown(exercise(), { pointerId: 2, button: 0, ...there(dot?.points[0]) });
    expect(answers).toHaveLength(1);
  });
});
