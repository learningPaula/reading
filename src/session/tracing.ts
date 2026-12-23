/**
 * E9: a ball of yarn that a finger leads along the strokes of a letter. Pure: the screen gives the
 * positions of the fingers in the units of the strokes (src/content/strokes.ts, 1000 = font size).
 *
 * There are no errors. The ball goes on only along the stroke and only forwards; a finger that leaves
 * the letter, comes from the wrong end or lifts leaves the ball where it is.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The middle line of a stroke as points at equal distances; a dot has one point. */
export interface StrokeLine {
  readonly points: readonly Point[];
  /** Units from one point to the next. */
  readonly step: number;
}

export interface Tracing {
  /** The stroke being written; as many as the letter has when all are done. */
  readonly stroke: number;
  /** The point of that stroke under the ball. */
  readonly at: number;
  /** The finger that has the ball: its pointer id. */
  readonly finger: number | null;
}

export const START: Tracing = { stroke: 0, at: 0, finger: null };

/** Units between the points of a line, at most. */
const STEP = 4;
/** A finger this near takes the ball; a dot is smaller, so from a little further. */
const BALL_REACH = 110;
const DOT_REACH = 140;
/** A finger this far from the ball has lost it: it must come back for it. */
const LOST = 220;
/** The finger may be so far from the middle of the stroke: 55-80 px, half as wide again as the road. */
const TOLERANCE = 110;
/** The ball catches up with a finger at most so far ahead: other parts of the letter do not catch it. */
const AHEAD = 240;
/**
 * So near to its end a stroke counts as written: a finger seldom goes to the very end. For a short one
 * (the line of Ś) a part of it, or it could be written from its end.
 */
const FINISH = 80;
const FINISH_PART = 0.37;
/** The way between two positions of a finger is followed in steps of at most this. */
const SAMPLE = 15;

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

const between = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** The path (M, L and C, absolute) as points that lie close together, not yet at equal distances. */
function flatten(path: string): Point[] {
  const out: Point[] = [];
  for (const [, command, args = ''] of path.matchAll(/([MLC])([^MLC]*)/g)) {
    const numbers = args
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const given = Array.from({ length: numbers.length / 2 }, (_, i) => ({
      x: numbers[2 * i] ?? NaN,
      y: numbers[2 * i + 1] ?? NaN,
    }));
    const from = out.at(-1);
    if (command !== 'C' || from === undefined) {
      out.push(...given);
      continue;
    }
    const PIECES = 64;
    for (let k = 1; k <= PIECES; k++) {
      // de Casteljau: halfway points of halfway points, down to one
      let curve: Point[] = [from, ...given];
      while (curve.length > 1) {
        curve = curve.slice(1).map((next, i) => between(curve[i] ?? next, next, k / PIECES));
      }
      out.push(...curve);
    }
  }
  return out;
}

export function strokeLine(path: string): StrokeLine {
  const corners = flatten(path);
  const first = corners[0];
  const last = corners.at(-1);
  if (first === undefined || last === undefined) throw new Error(`no stroke: ${path}`);
  const lengths = [0];
  corners.slice(1).forEach((point, i) => {
    lengths.push((lengths[i] ?? 0) + distance(corners[i] ?? point, point));
  });
  const total = lengths.at(-1) ?? 0;
  if (total === 0) return { points: [first], step: 0 };
  const count = Math.ceil(total / STEP);
  const points: Point[] = [first];
  let k = 1;
  for (let i = 1; i < count; i++) {
    const at = (total * i) / count;
    while ((lengths[k] ?? total) < at) k += 1;
    const before = lengths[k - 1] ?? 0;
    const here = corners[k] ?? last;
    points.push(
      between(corners[k - 1] ?? here, here, (at - before) / ((lengths[k] ?? total) - before)),
    );
  }
  return { points: [...points, last], step: total / count };
}

/** Around the strokes: half of the bold line and the ball, which is wider. */
const MARGIN = 140;
/** Width of the card for its height, at least: no narrow strip for I. */
const NARROWEST = 0.8;

/** The part of the plane that shows the letter: the view box of its card. */
export function frameOf(lines: readonly StrokeLine[]) {
  const points = lines.flatMap((line) => line.points);
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const [left, top] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN];
  const h = Math.max(...ys) + MARGIN - top;
  const wide = Math.max(...xs) + MARGIN - left;
  const w = Math.max(wide, h * NARROWEST);
  return { x: left - (w - wide) / 2, y: top, w, h };
}

/** The whole letter is written. */
export function isWritten(lines: readonly StrokeLine[], { stroke }: Tracing): boolean {
  return stroke >= lines.length;
}

/** Where the ball is; null when the letter is written. */
export function ballOf(lines: readonly StrokeLine[], { stroke, at }: Tracing): Point | null {
  return lines[stroke]?.points[at] ?? null;
}

/** Degrees, clockwise from „to the right”: where the stroke goes from this point. */
export function headingAt({ points }: StrokeLine, at: number): number {
  const from = points[Math.min(at, points.length - 2)];
  const to = points[Math.min(at + 1, points.length - 1)];
  if (from === undefined || to === undefined) return 0;
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

/** One position of the finger: it takes a ball within reach, and the ball comes along. */
function step(lines: readonly StrokeLine[], state: Tracing, finger: number, p: Point): Tracing {
  const line = lines[state.stroke];
  const ball = ballOf(lines, state);
  if (line === undefined || ball === null) return state;
  const away = distance(ball, p);
  if (state.finger === null) {
    if (away > (line.points.length === 1 ? DOT_REACH : BALL_REACH)) return state;
  } else if (away > LOST) return letGo(state, finger);
  const end = line.points.length - 1;
  const limit = Math.min(end, state.at + Math.ceil(AHEAD / line.step));
  let at = state.at;
  let best = Math.min(away, TOLERANCE);
  for (let i = at + 1; i <= limit; i++) {
    const here = distance(line.points[i] ?? ball, p);
    if (here < best) [at, best] = [i, here];
  }
  if ((end - at) * line.step <= Math.min(FINISH, end * line.step * FINISH_PART)) {
    return { stroke: state.stroke + 1, at: 0, finger: null };
  }
  return at === state.at && state.finger === finger ? state : { ...state, at, finger };
}

/** The finger moved; the same state when it does not have the ball and did not come to it. */
export function follow(
  lines: readonly StrokeLine[],
  state: Tracing,
  finger: number,
  from: Point,
  to: Point,
): Tracing {
  if (state.finger !== null && state.finger !== finger) return state;
  const samples = Math.max(1, Math.ceil(distance(from, to) / SAMPLE));
  let next = state;
  for (let k = 1; k <= samples; k++)
    next = step(lines, next, finger, between(from, to, k / samples));
  return next;
}

/** The ball went on, and not only from one finger to another. */
export function wentOn(from: Tracing, to: Tracing): boolean {
  return to.stroke !== from.stroke || to.at !== from.at;
}

/** So far a finger must lead the ball to take it back from the paw: resting on it is not enough. */
const TAKE_BACK = 40;

/** While the paw shows the way: the finger goes on by itself, and does not only tremble on the ball. */
export function takesBack(lines: readonly StrokeLine[], from: Tracing, to: Tracing): boolean {
  return (
    to.stroke !== from.stroke || (to.at - from.at) * (lines[to.stroke]?.step ?? 0) >= TAKE_BACK
  );
}

/**
 * The finger came down. On the ball it takes it, also from another finger: that one may be a palm, or
 * one whose end the system never reported.
 */
export function press(
  lines: readonly StrokeLine[],
  state: Tracing,
  finger: number,
  at: Point,
): Tracing {
  const taken = step(lines, { ...state, finger: null }, finger, at);
  return taken.finger === null && taken.stroke === state.stroke ? state : taken;
}

export function letGo(state: Tracing, finger: number): Tracing {
  return state.finger === finger ? { ...state, finger: null } : state;
}

/** The paw that shows the way: units per ms, or faster when the letter is long. */
const PAW_SPEED = 0.6;
const PAW_MS = 3400;
/** Before the first stroke, before each next one, on a dot, and with the whole letter to look at. */
const PAW_START_MS = 400;
const PAW_HOP_MS = 350;
const PAW_DOT_MS = 300;
const PAW_END_MS = 600;

/**
 * Where the paw has the ball `ms` after it began to show the rest of the letter; null when it is done
 * and the ball goes back to the child.
 */
export function demoAt(lines: readonly StrokeLine[], from: Tracing, ms: number): Tracing | null {
  const rest = lines.slice(from.stroke).map((line, i) => {
    const start = i === 0 ? from.at : 0;
    return { start, step: line.step, points: line.points.length - 1 - start };
  });
  const total = rest.reduce((sum, { points, step }) => sum + points * step, 0);
  const speed = Math.max(PAW_SPEED, total / PAW_MS);
  let left = ms - PAW_START_MS;
  for (const [i, { start, points, step }] of rest.entries()) {
    const stroke = from.stroke + i;
    if (left < 0) return { stroke, at: start, finger: null };
    const takes = points === 0 ? PAW_DOT_MS : (points * step) / speed;
    if (left < takes) {
      return { stroke, at: start + Math.floor((left / takes) * points), finger: null };
    }
    left -= takes + PAW_HOP_MS;
  }
  return left < PAW_END_MS - PAW_HOP_MS ? { stroke: lines.length, at: 0, finger: null } : null;
}
