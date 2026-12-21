import { appConfig } from '../config/app.config';
import styles from './Mascot.module.css';

export type MascotMood = 'idle' | 'happy';

interface MascotProps {
  mood?: MascotMood;
  className?: string;
  testId?: string;
}

/** The owl mascot. Etap 6 adds more moods (thinking, waving). */
export function Mascot({ mood = 'idle', className, testId = 'mascot' }: MascotProps) {
  return (
    <svg
      viewBox="0 0 240 260"
      className={[styles.mascot, className].filter(Boolean).join(' ')}
      data-mood={mood}
      data-testid={testId}
      role="img"
      aria-label={appConfig.mascot.name}
    >
      <g className={styles.body}>
        <path d="M62 66 L44 18 L102 48 Z" fill="#7A4E2D" />
        <path d="M178 66 L196 18 L138 48 Z" fill="#7A4E2D" />
        <path
          className={styles.wingLeft}
          d="M38 126 C14 170 24 216 60 232 C54 196 52 160 38 126 Z"
          fill="#6E4527"
        />
        <path
          className={styles.wingRight}
          d="M202 126 C226 170 216 216 180 232 C186 196 188 160 202 126 Z"
          fill="#6E4527"
        />
        <ellipse cx="120" cy="140" rx="86" ry="104" fill="#8B5E3C" />
        <ellipse cx="120" cy="172" rx="58" ry="66" fill="#F3D9B1" />
        <path
          d="M96 170 q7 9 14 0 M116 170 q7 9 14 0 M106 190 q7 9 14 0 M126 190 q7 9 14 0 M86 190 q7 9 14 0"
          stroke="#D9B98C"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
        <g className={styles.eyesOpen}>
          <circle cx="86" cy="98" r="34" fill="#FFFFFF" />
          <circle cx="154" cy="98" r="34" fill="#FFFFFF" />
          <circle cx="90" cy="102" r="15" fill="#1B1B3A" />
          <circle cx="150" cy="102" r="15" fill="#1B1B3A" />
          <circle cx="95" cy="95" r="5" fill="#FFFFFF" />
          <circle cx="155" cy="95" r="5" fill="#FFFFFF" />
        </g>
        <g className={styles.eyesHappy}>
          <path
            d="M58 106 Q86 74 114 106"
            stroke="#1B1B3A"
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M126 106 Q154 74 182 106"
            stroke="#1B1B3A"
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
          />
          <ellipse cx="66" cy="134" rx="12" ry="7" fill="#F7A1A1" />
          <ellipse cx="174" cy="134" rx="12" ry="7" fill="#F7A1A1" />
        </g>
        <path d="M108 122 L132 122 L120 144 Z" fill="#F4A340" />
        <path
          d="M98 242 l-6 12 M106 244 l0 12 M114 242 l6 12 M126 242 l-6 12 M134 244 l0 12 M142 242 l6 12"
          stroke="#F4A340"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
