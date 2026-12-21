import { appConfig } from '../config/app.config';
import styles from './Mascot.module.css';

/** thinking: after a wrong answer and with a hint; waving: hello and goodbye (SPEC §11, Etap 6). */
export type MascotMood = 'idle' | 'happy' | 'thinking' | 'waving';

interface MascotProps {
  mood?: MascotMood;
  /** full: the whole long cat; peek: head and paws, looking out from the bottom edge. */
  pose?: 'full' | 'peek';
  className?: string;
  testId?: string;
}

/** Around the drawing: room for raised paws, the tail and the thought bubbles. */
const VIEW_BOX = { full: '-20 -22 290 640', peek: '-20 -22 290 246' } as const;

/**
 * The mascot: a long, slim plush cat, grey with a white belly (our own drawing). Every mood is
 * the same drawing; Mascot.module.css turns the paws and picks the eyes and the mouth.
 */
export function Mascot({
  mood = 'idle',
  pose = 'full',
  className,
  testId = 'mascot',
}: MascotProps) {
  return (
    <svg
      viewBox={VIEW_BOX[pose]}
      className={[styles.mascot, className].filter(Boolean).join(' ')}
      data-mood={mood}
      data-pose={pose}
      data-testid={testId}
      role="img"
      aria-label={appConfig.mascot.name}
    >
      <g className={styles.body}>
        <path
          className={styles.tail}
          d="M176 548 C206 556 226 552 246 536"
          fill="none"
          stroke="#A9A4A6"
          strokeWidth="24"
          strokeLinecap="round"
        />
        <path d="M214 554 l-3 -23 M229 549 l-6 -22" stroke="#4B4D63" strokeWidth="7" fill="none" />
        <path
          d="M238 542 L246 536"
          stroke="#4B4D63"
          strokeWidth="24"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M84 560 L82 588" stroke="#A9A4A6" strokeWidth="42" strokeLinecap="round" />
        <path d="M156 560 L158 588" stroke="#A9A4A6" strokeWidth="42" strokeLinecap="round" />
        <path
          d="M61 586 a21 21 0 0 0 42 0 q-21 -14 -42 0 Z M137 586 a21 21 0 0 0 42 0 q-21 -14 -42 0 Z"
          fill="#FFFFFF"
        />
        <path
          d="M120 24 C170 24 194 56 194 100 C194 128 188 142 188 164 C188 300 196 400 194 510 C193 560 166 576 120 576 C74 576 47 560 46 510 C44 400 52 300 52 164 C52 142 46 128 46 100 C46 56 70 24 120 24 Z"
          fill="#A9A4A6"
        />
        <path
          d="M120 150 C160 150 178 168 176 200 C174 250 146 262 146 306 C146 352 180 372 180 452 C180 520 160 562 120 562 C80 562 60 520 60 452 C60 372 94 352 94 306 C94 262 66 250 64 200 C62 168 80 150 120 150 Z"
          fill="#FFFFFF"
        />
        <g className={styles.head}>
          <path d="M58 66 L52 14 Q52 4 62 9 L104 34 Z" fill="#A9A4A6" />
          <path d="M182 66 L188 14 Q188 4 178 9 L136 34 Z" fill="#A9A4A6" />
          <path d="M65 52 L62 21 L88 37 Z" fill="#F59BB4" />
          <path d="M175 52 L178 21 L152 37 Z" fill="#F59BB4" />
          <path
            d="M120 22 C172 22 200 56 200 98 C200 140 168 162 120 162 C72 162 40 140 40 98 C40 56 72 22 120 22 Z"
            fill="#A9A4A6"
          />
          <path
            d="M120 58 C130 70 134 88 152 98 C176 108 190 112 192 122 C184 148 156 162 120 162 C84 162 56 148 48 122 C50 112 64 108 88 98 C106 88 110 70 120 58 Z"
            fill="#FFFFFF"
          />
          <path
            d="M120 28 L120 48 M100 31 L102 47 M140 31 L138 47 M44 84 L58 88 M43 100 L57 102 M196 84 L182 88 M197 100 L183 102"
            stroke="#4B4D63"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
          />
          <g className={styles.eyesOpen}>
            <circle cx="84" cy="92" r="10.5" fill="#1B1B3A" />
            <circle cx="156" cy="92" r="10.5" fill="#1B1B3A" />
            <circle cx="87.5" cy="88" r="3.6" fill="#FFFFFF" />
            <circle cx="159.5" cy="88" r="3.6" fill="#FFFFFF" />
          </g>
          <g
            className={styles.eyesHappy}
            fill="none"
            stroke="#1B1B3A"
            strokeWidth="6"
            strokeLinecap="round"
          >
            <path d="M71 97 Q84 80 97 97" />
            <path d="M143 97 Q156 80 169 97" />
          </g>
          <g className={styles.eyesThinking}>
            <circle cx="88" cy="88" r="10.5" fill="#1B1B3A" />
            <circle cx="160" cy="88" r="10.5" fill="#1B1B3A" />
            <circle cx="93" cy="83" r="3.6" fill="#FFFFFF" />
            <circle cx="165" cy="83" r="3.6" fill="#FFFFFF" />
            <path
              d="M72 73 Q84 65 96 71 M146 67 Q158 58 171 67"
              fill="none"
              stroke="#4B4D63"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </g>
          <g className={styles.cheeks} fill="#F9B9C8">
            <ellipse cx="66" cy="118" rx="12" ry="8" />
            <ellipse cx="174" cy="118" rx="12" ry="8" />
          </g>
          <path d="M111 107 Q120 102 129 107 Q128 117 120 119 Q112 117 111 107 Z" fill="#F0709A" />
          <path
            className={styles.mouth}
            d="M106 126 Q113 134 120 126 Q127 134 134 126"
            fill="none"
            stroke="#4B4D63"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            className={styles.mouthHappy}
            d="M104 124 Q120 148 136 124 Z"
            fill="#C94F76"
            stroke="#4B4D63"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        </g>
        <g className={styles.armLeft}>
          <path d="M64 196 L64 134" stroke="#A9A4A6" strokeWidth="42" strokeLinecap="round" />
          <path d="M43 134 a21 21 0 0 1 42 0 q-21 14 -42 0 Z" fill="#FFFFFF" />
          <g fill="#F0709A">
            <ellipse cx="64" cy="134" rx="8" ry="6" />
            <circle cx="54" cy="125" r="3.4" />
            <circle cx="64" cy="121" r="3.4" />
            <circle cx="74" cy="125" r="3.4" />
          </g>
        </g>
        <g className={styles.armRight}>
          <path d="M176 196 L176 134" stroke="#A9A4A6" strokeWidth="42" strokeLinecap="round" />
          <path d="M155 134 a21 21 0 0 1 42 0 q-21 14 -42 0 Z" fill="#FFFFFF" />
          <g fill="#F0709A">
            <ellipse cx="176" cy="134" rx="8" ry="6" />
            <circle cx="166" cy="125" r="3.4" />
            <circle cx="176" cy="121" r="3.4" />
            <circle cx="186" cy="125" r="3.4" />
          </g>
        </g>
      </g>
      <g className={styles.thought} fill="#FFFFFF" stroke="#4B4D63" strokeWidth="3">
        <circle cx="212" cy="46" r="6" />
        <circle cx="228" cy="26" r="9" />
        <circle cx="250" cy="0" r="13" />
      </g>
    </svg>
  );
}
