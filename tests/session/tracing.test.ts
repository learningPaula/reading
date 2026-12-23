// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { strokesOf, WRITTEN_SHAPES } from '../../src/content/strokes';
import {
  ballOf,
  demoAt,
  follow,
  frameOf,
  headingAt,
  isWritten,
  letGo,
  press,
  START,
  strokeLine,
  type Point,
  type StrokeLine,
  type Tracing,
} from '../../src/session/tracing';

const linesOf = (glyph: string) => (strokesOf(glyph) ?? []).map(strokeLine);
const lengthOf = ({ points, step }: StrokeLine) => (points.length - 1) * step;
const lastOf = <T>(list: readonly T[]): T => {
  const last = list.at(-1);
  if (last === undefined) throw new Error('empty');
  return last;
};

/** The finger goes through these points without leaving the screen. */
function draw(lines: readonly StrokeLine[], from: Tracing, way: readonly Point[], finger = 1) {
  const [start, ...rest] = way;
  if (start === undefined) return from;
  let state = press(lines, from, finger, start);
  let last = start;
  for (const point of rest) {
    state = follow(lines, state, finger, last, point);
    last = point;
  }
  return letGo(state, finger);
}

/** Every `every`-th point of a stroke, moved by (dx, dy), and its end. */
const along = ({ points }: StrokeLine, every = 5, dx = 0, dy = 0): Point[] =>
  [...points.filter((_, i) => i % every === 0), lastOf(points)].map(({ x, y }) => ({
    x: x + dx,
    y: y + dy,
  }));

describe('strokeLine: a path as points at equal distances', () => {
  it('a straight stroke', () => {
    const line = strokeLine('M100 -650L100 -50');
    expect(lengthOf(line)).toBeCloseTo(600);
    expect(line.points[0]).toEqual({ x: 100, y: -650 });
    expect(lastOf(line.points)).toEqual({ x: 100, y: -50 });
    expect(line.step).toBeLessThanOrEqual(4);
  });

  it('a curve: every point is as far from the next as the others', () => {
    const line = strokeLine('M0 0C0 -200 300 -200 300 0L300 100');
    const steps = line.points.slice(1).map((p, i) => {
      const before = line.points[i] ?? p;
      return Math.hypot(p.x - before.x, p.y - before.y);
    });
    expect(Math.max(...steps)).toBeLessThan(line.step * 1.02);
    expect(Math.min(...steps)).toBeGreaterThan(line.step * 0.9);
    expect(lastOf(line.points)).toEqual({ x: 300, y: 100 });
  });

  it('a dot is one point', () => {
    expect(strokeLine('M156 -676')).toEqual({ points: [{ x: 156, y: -676 }], step: 0 });
  });

  it('every stroke of every letter can be read', () => {
    for (const glyph of WRITTEN_SHAPES) {
      for (const line of linesOf(glyph)) {
        expect(line.points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(
          true,
        );
        // a dot, or long enough to be led with a finger
        expect(line.points.length === 1 || lengthOf(line) > 150, glyph).toBe(true);
      }
    }
  });
});

describe('writing with a finger', () => {
  it.each(WRITTEN_SHAPES)('%s: a finger that goes along the strokes writes the letter', (glyph) => {
    const lines = linesOf(glyph);
    let state = START;
    lines.forEach((line, i) => {
      expect(state.stroke).toBe(i);
      // M: the last stroke begins where the finger is, so it already has the next ball
      expect(state.at * line.step).toBeLessThan(110);
      state = draw(lines, state, along(line));
    });
    expect(isWritten(lines, state)).toBe(true);
    expect(ballOf(lines, state)).toBeNull();
  });

  it.each(WRITTEN_SHAPES)('%s: also a finger that runs beside them, and fast', (glyph) => {
    const lines = linesOf(glyph);
    for (const [dx, dy] of [
      [60, 40],
      [-60, 40],
      [-50, -50],
      [50, -50],
    ] as const) {
      const state = lines.reduce(
        (before, line) => draw(lines, before, [...along(line, 30, dx, dy), lastOf(line.points)]),
        START,
      );
      expect(isWritten(lines, state), `${String(dx)}, ${String(dy)}`).toBe(true);
    }
  });

  it.each(WRITTEN_SHAPES)('%s: no stroke is written from its end', (glyph) => {
    const lines = linesOf(glyph);
    let state = START;
    lines.forEach((line, i) => {
      const way = along(line);
      const closed = Math.hypot((way[0]?.x ?? 0) - lastOf(way).x, (way[0]?.y ?? 0) - lastOf(way).y);
      if (closed > 150) {
        const back = draw(lines, state, [...way].reverse());
        // at most as far as a finger reaches from the beginning
        expect(back.stroke, `stroke ${String(i + 1)}`).toBe(i);
        expect(back.at * line.step).toBeLessThan(170);
      }
      state = draw(lines, state, way);
    });
  });

  it('B: the two bellies may be written like a "3", without going back to the stem', () => {
    const lines = linesOf('B');
    const [down, bellies] = lines as [StrokeLine, StrokeLine];
    const written = draw(lines, START, along(down));
    const way = along(bellies, 1);
    const waist = ({ y }: Point) => y > -400 && y < -350;
    const leftmost = Math.min(...way.filter(waist).map(({ x }) => x));
    const notch = way.findIndex((p) => waist(p) && p.x === leftmost);
    for (const turn of [300, 340, 370, 400]) {
      const short = (p: Point, i: number) => !(waist(p) && p.x < turn && Math.abs(i - notch) < 60);
      const state = draw(lines, written, way.filter(short));
      expect(isWritten(lines, state), `turned at ${String(turn)}`).toBe(true);
    }
  });

  it('the line above a letter is short: a flick over two thirds of it is enough', () => {
    for (const glyph of [...'ĆŃÓŚŹćńóśź']) {
      const lines = linesOf(glyph);
      const line = lastOf(lines);
      const state = { stroke: lines.length - 1, at: 0, finger: null };
      const flick = line.points.slice(0, Math.round(line.points.length * 0.66));
      expect(isWritten(lines, draw(lines, state, flick)), glyph).toBe(true);
    }
  });

  const I = linesOf('I');
  const [stem] = I as [StrokeLine];

  it('the ball waits where the finger left it, and goes on from there', () => {
    const half = draw(I, START, along(stem).slice(0, 15));
    expect(half).toMatchObject({ stroke: 0, finger: null });
    expect(half.at).toBe(70);
    expect(ballOf(I, half)).toEqual(stem.points[70]);
    // the finger comes back too far below the ball: the ball stays
    const below = { x: 250, y: (stem.points[70]?.y ?? 0) + 200 };
    expect(draw(I, half, [below, { x: 250, y: -60 }])).toEqual(half);
    expect(draw(I, half, along(stem).slice(14))).toMatchObject({ stroke: 1, at: 0 });
  });

  it('a finger that comes from beside takes the ball on its way', () => {
    const way = [{ x: 500, y: -400 }, ...along(stem)];
    expect(draw(I, START, way)).toMatchObject({ stroke: 1 });
  });

  it('a finger that leaves the letter leaves the ball, and must come back for it', () => {
    const [first, second] = [along(stem).slice(0, 15), along(stem).slice(15)];
    const away = { x: 600, y: -350 };
    let state = press(I, START, 1, first[0] ?? away);
    let last = first[0] ?? away;
    for (const point of [...first, away]) {
      state = follow(I, state, 1, last, point);
      last = point;
    }
    expect(state.at).toBeGreaterThanOrEqual(70);
    expect(state.at).toBeLessThan(90); // it went with the finger as far as it could
    expect(state.finger).toBeNull();
    const farBelow = { x: 250, y: -100 };
    expect(follow(I, state, 1, away, farBelow)).toBe(state);
    for (const point of second) {
      state = follow(I, state, 1, last, point);
      last = point;
    }
    expect(state.stroke).toBe(1);
  });

  it('a touch beside the ball changes nothing', () => {
    const touched = press(I, START, 1, { x: 250, y: -200 });
    expect(touched).toBe(START);
    expect(follow(I, START, 1, { x: 600, y: -200 }, { x: 600, y: -100 })).toBe(START);
  });

  it('a dot is written by touching it', () => {
    const lines = linesOf('i');
    const dotNext = draw(lines, START, along(lines[0] as StrokeLine));
    expect(dotNext).toMatchObject({ stroke: 1 });
    expect(isWritten(lines, press(lines, dotNext, 1, { x: 400, y: -600 }))).toBe(false);
    expect(isWritten(lines, press(lines, dotNext, 1, { x: 210, y: -600 }))).toBe(true);
  });

  it('a palm does not take the ball from the finger; the newest finger on the ball does', () => {
    let state = press(I, START, 1, { x: 250, y: -655 });
    expect(state.finger).toBe(1);
    // the palm lies on the lower part of the letter and moves
    state = press(I, state, 2, { x: 260, y: -300 });
    state = follow(I, state, 2, { x: 260, y: -300 }, { x: 260, y: -450 });
    expect(state).toEqual({ stroke: 0, at: 0, finger: 1 });
    expect(letGo(state, 2).finger).toBe(1);
    // its end was never reported (a system gesture): the ball is not lost
    state = press(I, state, 3, { x: 250, y: -650 });
    expect(state.finger).toBe(3);
    expect(follow(I, state, 1, { x: 250, y: -650 }, { x: 250, y: -500 })).toEqual(state);
  });

  it('a part of the letter that comes close does not catch the ball', () => {
    // „e” begins in the middle, 200 units from its lower and its upper arc
    const lines = linesOf('e');
    const state = press(lines, START, 1, { x: 130, y: -264 });
    const round = follow(lines, state, 1, { x: 130, y: -264 }, { x: 115, y: -150 });
    expect(round.at).toBeLessThan(5);
  });
});

describe('the paw that shows the way', () => {
  const lines = linesOf('A');
  /** Frames of 16 ms. */
  const show = (from: Tracing) => {
    const frames: Tracing[] = [];
    for (let ms = 0; ms < 20_000; ms += 16) {
      const frame = demoAt(lines, from, ms);
      if (frame === null) return frames;
      frames.push(frame);
    }
    throw new Error('it never ends');
  };

  it('leads the ball through all strokes, in order, and then gives it back', () => {
    const frames = show(START);
    expect(frames[0]).toEqual(START);
    expect(isWritten(lines, lastOf(frames))).toBe(true);
    const order = frames.map(({ stroke, at }) => stroke * 1000 + at);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // not a jump, and not slower than a child can wait
    const jumps = order.slice(1).map((now, i) => (now - (order[i] ?? 0)) % 1000);
    expect(Math.max(...jumps.filter((jump) => jump < 300))).toBeLessThan(8);
    expect(frames.length * 16).toBeLessThan(6000);
  });

  it('from where the child left the ball', () => {
    const frames = show({ stroke: 2, at: 40, finger: null });
    expect(frames[0]).toMatchObject({ stroke: 2, at: 40 });
    expect(frames.length).toBeLessThan(show(START).length / 2);
  });

  it('takes at most 6 seconds for the longest letter', () => {
    for (const glyph of WRITTEN_SHAPES) {
      expect(demoAt(linesOf(glyph), START, 6000), glyph).toBeNull();
    }
  });
});

describe('the arrow', () => {
  it('points where the stroke goes on', () => {
    const [left, right, bar] = linesOf('A') as [StrokeLine, StrokeLine, StrokeLine];
    expect(headingAt(left, 0)).toBeGreaterThan(90); // degrees, clockwise from „to the right”
    expect(headingAt(left, 0)).toBeLessThan(180);
    expect(headingAt(right, 0)).toBeLessThan(90);
    expect(headingAt(bar, 10)).toBeCloseTo(0);
    expect(headingAt(bar, bar.points.length - 1)).toBeCloseTo(0);
  });
});

describe('frameOf: the part of the plane that the card shows', () => {
  it.each(WRITTEN_SHAPES)(
    '%s: all of the letter with room for the ball, the line below it',
    (glyph) => {
      const { x, y, w, h } = frameOf(linesOf(glyph));
      for (const point of linesOf(glyph).flatMap(({ points }) => points)) {
        expect(point.x - x).toBeGreaterThanOrEqual(130);
        expect(x + w - point.x).toBeGreaterThanOrEqual(130);
        expect(point.y - y).toBeGreaterThanOrEqual(130);
        expect(y + h - point.y).toBeGreaterThanOrEqual(130);
      }
      expect(y + h).toBeGreaterThan(70); // the line the letters stand on is y = 0
      expect(w / h).toBeGreaterThanOrEqual(0.8); // no narrow strip for I
    },
  );
});
