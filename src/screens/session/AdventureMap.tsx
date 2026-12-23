import { useState } from 'react';
import { strings } from '../../content/strings.pl';
import type { AdventureMap as MapData, MapIsland } from '../../engine/adventureMap';
import { Mascot, type MascotMood } from '../../ui/Mascot';
import { PlayIcon } from '../../ui/icons';
import styles from './AdventureMap.module.css';
import { widthEm } from './fit';
import { MAP_HEIGHT, MAP_WIDTH, mapLayout, type MapPoint } from './mapLayout';

interface AdventureMapProps {
  map: MapData;
  mood: MascotMood;
  onPlay: () => void;
}

/**
 * The adventure map (SPEC §3.2): one island per step of the program, one land at a time (later
 * lands have other colours, and the path leads there). It only informs: nothing on
 * it can be chosen. ▶ merely shortens it, and so does the island where the child is: it pulses,
 * and everywhere else in the app that means "touch me". The first task comes by itself after the
 * greeting, so the child needs no instruction here.
 */
export function AdventureMap({ map, mood, onPlay }: AdventureMapProps) {
  const [layout] = useState(() =>
    mapLayout(map.islands.length, { from: map.land > 0, on: map.more }),
  );
  const { points, radius, path } = layout;
  const end = points.at(-1);
  return (
    <div className={styles.map} data-testid="adventure-map" data-land={map.land}>
      <svg
        className={styles.sea}
        viewBox={`0 0 ${String(MAP_WIDTH)} ${String(MAP_HEIGHT)}`}
        role="img"
        aria-label={strings.map.title}
      >
        <path className={styles.path} d={path} />
        {map.complete && end !== undefined && <Flag at={end} radius={radius} />}
        {map.islands.map((island, i) => {
          const point = points[i];
          return point === undefined ? null : (
            <Island
              key={island.step}
              island={island}
              point={point}
              radius={radius}
              onPlay={i === map.here ? onPlay : null}
            />
          );
        })}
      </svg>
      <div className={styles.strip}>
        <Mascot mood={mood} pose="peek" className={styles.mascot} testId="map-mascot" />
        <button
          type="button"
          className={styles.play}
          aria-label={strings.map.play}
          data-testid="map-play"
          onClick={onPlay}
        >
          <PlayIcon />
        </button>
      </div>
    </div>
  );
}

/** In map units: at least 96 px to touch (SPEC §9) also where a small tablet shrinks the map. */
const TOUCH_RADIUS = 62;

interface IslandProps {
  island: MapIsland;
  point: MapPoint;
  radius: number;
  /** Only for the island where the child is. */
  onPlay: (() => void) | null;
}

function Island({ island, point, radius, onPlay }: IslandProps) {
  const here = onPlay !== null;
  const { label, won } = island;
  const state = won ? 'won' : label === null ? 'unknown' : 'open';
  const size = radius * Math.min(1.22, 1.7 / widthEm(label ?? strings.map.unknown));
  return (
    <g
      transform={`translate(${point.x.toFixed(1)} ${point.y.toFixed(1)})`}
      className={styles.island}
      data-state={state}
      data-here={here || undefined}
      onClick={onPlay ?? undefined}
      data-testid={`island-${island.step}`}
    >
      {here && <circle className={styles.touch} r={Math.max(radius * 1.1, TOUCH_RADIUS)} />}
      {here && <circle className={styles.here} r={radius * 1.1} />}
      <ellipse className={styles.sand} cy={radius * 0.35} rx={radius * 1.05} ry={radius * 0.8} />
      <circle className={styles.top} r={radius * 0.86} />
      <text className={styles.label} dy="0.36em" fontSize={size}>
        {label ?? strings.map.unknown}
      </text>
      {won && (
        <path
          className={styles.star}
          transform={`translate(${String(radius * 0.4)} ${String(-radius * 1.2)}) scale(${String(radius / 38)})`}
          d="m12 2.8 2.8 5.7 6.3.9-4.5 4.4 1 6.3L12 17.2l-5.6 2.9 1-6.3-4.5-4.4 6.3-.9L12 2.8Z"
        />
      )}
    </g>
  );
}

/** The end of the adventure (M6). */
function Flag({ at, radius }: { at: MapPoint; radius: number }) {
  const top = at.y - radius * 2.6;
  return (
    <g className={styles.flag} data-testid="map-flag">
      <path d={`M${String(at.x)} ${String(at.y)}V${String(top)}`} />
      <path
        d={`M${String(at.x)} ${String(top)}l${String(-radius)} ${String(radius * 0.4)}l${String(radius)} ${String(radius * 0.4)}Z`}
      />
    </g>
  );
}
