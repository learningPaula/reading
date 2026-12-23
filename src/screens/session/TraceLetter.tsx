import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { strokesOf } from '../../content/strokes';
import { E9_TURN, itemAudioKey } from '../../engine/prompts';
import type { E9Task } from '../../engine/types';
import { ungradedResult } from '../../session/taskMachine';
import {
  ballOf,
  demoAt,
  distance,
  follow,
  frameOf,
  headingAt,
  isWritten,
  letGo,
  press,
  START,
  strokeLine,
  takesBack,
  wentOn,
  type Point,
  type StrokeLine,
  type Tracing,
} from '../../session/tracing';
import styles from './TraceLetter.module.css';
import { useSessionUi } from './sessionUi';
import { useTaskRuntime } from './useTaskRuntime';

interface TraceLetterProps {
  task: E9Task;
  onDone: () => void;
}

/** In the units of the strokes: 1000 is the font size. */
const BALL_R = 80;
const DOT_EVERY = 70;
/** The arrow and the dots begin so far from the middle of the ball, clear of the ring around it. */
const ARROW_AHEAD = 160;
const DOTS_AHEAD = 230;
/** No arrow when so little of the stroke is left: the ball hides it. */
const ARROW_FROM = 100;
/** A finger that led the ball on so lately keeps it: what comes down beside it is a knuckle or a palm. */
const LEADING_MS = 500;

const pathOf = (points: readonly Point[]): string => {
  const [first, ...rest] = points;
  if (first === undefined) return '';
  // a dot: a line without length would not be drawn everywhere
  if (rest.length === 0) return `M${String(first.x)} ${String(first.y)}h.1`;
  return `M${points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
};

/**
 * Where the stroke goes from the ball: an arrow in front of it, then dots to the end. None close to the
 * ball: at the beginning of O the last ones would show the other way round.
 */
function Way({ line, at }: { line: StrokeLine; at: number }) {
  const ball = line.points[at];
  if (ball === undefined || line.points.length === 1) return null;
  const end = line.points.length - 1;
  const every = Math.round(DOT_EVERY / line.step);
  const tip = Math.min(end, at + Math.round(ARROW_AHEAD / line.step));
  const arrow = (end - at) * line.step < ARROW_FROM ? undefined : line.points[tip];
  return (
    <>
      {line.points.map(
        (p, i) =>
          i > at &&
          i % every === 0 &&
          distance(p, ball) >= DOTS_AHEAD && (
            <circle key={i} className={styles.dot} cx={p.x} cy={p.y} r="13" />
          ),
      )}
      {arrow !== undefined && (
        <path
          className={styles.arrow}
          d="M-16 -32L16 0L-16 32"
          transform={`translate(${String(arrow.x)} ${String(arrow.y)}) rotate(${String(headingAt(line, tip))})`}
        />
      )}
    </>
  );
}

/**
 * The arm of the cat, from the lower right like the hand of someone who shows it: there it hides the least
 * of what is still to be written. The card cuts it at its edge.
 */
function Paw() {
  return (
    <g data-testid="trace-paw">
      <path d="M52 46L1452 1246" stroke="#A9A4A6" strokeWidth="104" />
      <circle cx="46" cy="42" r="60" fill="#FFFFFF" stroke="#A9A4A6" strokeWidth="10" />
      <path
        d="M2 34L30 50M20 2L40 26M56 -10L60 20"
        stroke="#4B4D63"
        strokeWidth="9"
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * E9: a ball of yarn lies where the letter begins; the child leads it with a finger along the strokes,
 * and the thread stays behind. A cat's paw shows it first, and again when nothing happens for a while.
 * There are no errors (src/session/tracing.ts) and no grade: the hand helps to remember the shape.
 *
 * The fingers are followed on the whole stage and not on the ball: what is under a finger changes all
 * the time here, and Chromium and WebKit send the touch to the element it began on, also a removed one.
 */
export function TraceLetter({ task, onDone }: TraceLetterProps) {
  const ui = useSessionUi();
  const runtime = useTaskRuntime(onDone);
  const { say, sfx, animate, stillness, armIdle, stopIdle, finish, isFinished, skip, tooSoon } =
    runtime;
  const { lines, frame } = useMemo(() => {
    const all = (strokesOf(task.glyph) ?? []).map(strokeLine);
    return { lines: all, frame: frameOf(all) };
  }, [task.glyph]);

  /** What the child has written. */
  const [state, setState] = useState<Tracing>(START);
  const stateRef = useRef(state);
  /** What the paw shows now. */
  const [demo, setDemo] = useState<Tracing | null>(null);
  const demoRef = useRef(demo);
  const show = (next: Tracing | null) => {
    demoRef.current = next;
    setDemo(next);
  };
  const [hops, setHops] = useState(0);
  const card = useRef<SVGSVGElement>(null);
  /** Where each finger was last, by pointer id. */
  const fingers = useRef(new Map<number, Point>());
  /** Demonstrations so far: only the newest one goes on to "Teraz ty!". */
  const intros = useRef(0);
  /** When a finger last led the ball on. */
  const ledAt = useRef(-Infinity);
  /** The finger came down after the letter was done: its click may skip the praise. */
  const newTap = useRef(false);

  const intro = async () => {
    if (isFinished()) return;
    stopIdle();
    const mine = ++intros.current;
    // the paw takes the ball from the finger; a finger that goes on takes it back
    const from: Tracing = { ...stateRef.current, finger: null };
    stateRef.current = from;
    setState(from);
    show(from);
    const shown = animate((ms) => {
      const next = demoAt(lines, from, ms);
      show(next);
      return next !== null;
    });
    const [said] = await Promise.all([say(task.prompt), shown]);
    if (!said || mine !== intros.current) return;
    if (!wentOn(from, stateRef.current) && !(await say(E9_TURN))) return;
    armIdle(() => void intro());
  };

  useEffect(() => {
    void intro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.replay]);

  const update = (next: Tracing) => {
    const before = stateRef.current;
    if (next === before) return;
    // the child takes over from the paw: the ball goes back to where its finger left it
    stillness();
    show(null);
    stateRef.current = next;
    setState(next);
    // only taking the ball, or losing it: a child who tries the wrong way is still to be shown the way
    if (!wentOn(before, next)) return;
    ledAt.current = performance.now();
    if (isWritten(lines, next)) {
      ui.setMood('happy');
      finish(ungradedResult(task.id, ui.now()), {
        effect: 'success',
        keys: [itemAudioKey(task.target, ui.index)],
        praise: ui.nextPraise(),
      });
      return;
    }
    if (next.stroke > before.stroke) void sfx('placed');
    armIdle(() => void intro());
  };

  const pointOf = ({ clientX, clientY }: PointerEvent): Point => {
    const { left, top, width, height } = card.current?.getBoundingClientRect() ?? new DOMRect();
    return {
      x: frame.x + ((clientX - left) / width) * frame.w,
      y: frame.y + ((clientY - top) / height) * frame.h,
    };
  };

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    newTap.current = isFinished();
    if (event.button !== 0 || isFinished()) return;
    const at = pointOf(event);
    fingers.current.set(event.pointerId, at);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // the pointer is already gone, or the test's DOM has no capture
    }
    if (tooSoon()) return; // it may stay and take the ball later
    const before = stateRef.current;
    const { finger } = before;
    const led = finger !== null && performance.now() - ledAt.current < LEADING_MS;
    if (led && finger !== event.pointerId) return;
    const next = press(lines, before, event.pointerId, at);
    if (next === before) setHops((n) => n + 1);
    else update(next);
  };

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const last = fingers.current.get(event.pointerId);
    if (last === undefined || isFinished()) return;
    const at = pointOf(event);
    // the finger may still be on the glass behind the pause screen
    if (!ui.paused && !tooSoon()) {
      const before = stateRef.current;
      const next = follow(lines, before, event.pointerId, last, at);
      // The paw is seen also under a finger that only rests on the ball, or pulls it the wrong way. How
      // far it goes counts from where it was when the paw came.
      if (demoRef.current !== null && !takesBack(lines, before, next)) return;
      update(next);
    }
    fingers.current.set(event.pointerId, at);
  };

  const onEnd = ({ pointerId }: PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(pointerId);
    if (isFinished()) return;
    stateRef.current = letGo(stateRef.current, pointerId);
    setState(stateRef.current);
  };

  const shown = demo ?? state;
  const written = isWritten(lines, state);
  const line = lines[shown.stroke];
  const ball = ballOf(lines, shown);
  return (
    <div
      className={styles.stage}
      data-testid="exercise"
      data-exercise={task.exercise}
      data-target={task.target}
      data-glyph={task.glyph}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      onClick={() => {
        if (newTap.current) skip();
      }}
    >
      <div
        className={styles.card}
        style={{ '--w': frame.w, '--h': frame.h } as CSSProperties}
        data-testid="trace-card"
      >
        <svg
          ref={card}
          viewBox={[frame.x, frame.y, frame.w, frame.h].join(' ')}
          role="img"
          aria-label={task.glyph}
        >
          <path className={styles.line} d={`M${String(frame.x)} 0h${String(frame.w)}`} />
          <text
            className={styles.letter}
            data-testid="trace-letter"
            data-written={written || undefined}
            fontSize="1000"
          >
            {task.glyph}
          </text>
          {!written && (
            <>
              {line !== undefined && <Way line={line} at={shown.at} />}
              {lines.slice(0, shown.stroke).map(({ points }, i) => (
                <path
                  key={i}
                  className={styles.thread}
                  data-dot={points.length === 1 || undefined}
                  d={pathOf(points)}
                />
              ))}
              {line !== undefined && shown.at > 0 && (
                <path className={styles.thread} d={pathOf(line.points.slice(0, shown.at + 1))} />
              )}
              {ball !== null && (
                <g
                  data-testid="trace-ball"
                  transform={`translate(${String(ball.x)} ${String(ball.y)})`}
                >
                  <g key={hops} className={styles.ball} data-hops={hops}>
                    {demo === null && shown.finger === null && (
                      <circle className={styles.ring} r={BALL_R + 22} />
                    )}
                    <g
                      transform={`rotate(${String((shown.at * (line?.step ?? 0) * 180) / (Math.PI * BALL_R))})`}
                    >
                      <circle r={BALL_R} className={styles.yarn} />
                      <path
                        className={styles.winding}
                        d="M-66 -34Q0 6 66 -34M-76 2Q0 44 76 2M-62 42Q0 78 62 42M-30 -72Q-52 0 -22 74M30 -72Q52 0 22 74"
                      />
                    </g>
                  </g>
                  {demo !== null && <Paw />}
                </g>
              )}
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
