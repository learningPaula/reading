/** The map's drawing area: fits above the bottom strip on every tablet (scaled as one picture). */
export const MAP_WIDTH = 976;
export const MAP_HEIGHT = 540;
const PER_ROW = 9;
const WOBBLE = 14;

export interface MapPoint {
  x: number;
  y: number;
}

export interface MapLayout {
  points: readonly MapPoint[];
  /** Radius of an island. */
  radius: number;
  /** The dotted path through all islands. */
  path: string;
}

/** The neighbours of a land: the path comes in over the left edge and leaves over the right one. */
export interface MapNeighbours {
  from: boolean;
  on: boolean;
}

/**
 * Islands in rows, every row from left to right (the direction the child learns to read in). The
 * first row ends early: the parent's lock is in the corner above it.
 */
export function mapLayout(
  count: number,
  { from: comesIn, on: goesOn }: MapNeighbours = { from: false, on: false },
): MapLayout {
  const rows = Math.max(1, Math.ceil(count / PER_ROW));
  const spacing = MAP_HEIGHT / rows;
  const radius = Math.min(44, spacing * 0.245);
  const base = Math.floor(count / rows);
  const extra = count % rows;
  const points: MapPoint[] = [];
  let path = '';
  for (let row = 0; row < rows; row++) {
    // the rows after the first take the islands that do not divide evenly
    const size = base + (row > 0 && row <= extra ? 1 : 0);
    const y = spacing * (row + 0.5);
    const [from, to] = [60, row === 0 ? 800 : MAP_WIDTH - 52];
    for (let i = 0; i < size; i++) {
      const p = {
        x: size === 1 ? from : from + ((to - from) * i) / (size - 1),
        y: y + (i % 2 === 0 ? -WOBBLE : WOBBLE),
      };
      const last = points.at(-1);
      if (last === undefined) path = comesIn ? `M${at({ ...p, x: -20 })}L${at(p)}` : `M${at(p)}`;
      else if (i > 0) path += `L${at(p)}`;
      else {
        // down between the rows, back to the left, and down to the next island
        const mid = y - spacing / 2 + WOBBLE;
        path += `Q${at({ x: last.x, y: mid })} ${at({ x: last.x - 50, y: mid })}`;
        path += `L${at({ x: p.x + 50, y: mid })}Q${at({ x: p.x, y: mid })} ${at(p)}`;
      }
      points.push(p);
    }
  }
  const end = points.at(-1);
  if (goesOn && end !== undefined) path += `L${at({ ...end, x: MAP_WIDTH + 20 })}`;
  return { points, radius, path };
}

const at = (p: MapPoint): string => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
