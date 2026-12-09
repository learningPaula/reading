import { strings } from '../content/strings.pl';
import { TabletIcon } from '../ui/icons';
import styles from './RotateOverlay.module.css';

/**
 * Shown by a pure CSS media query whenever the viewport is portrait (iPad cannot lock
 * orientation). The child cannot read, so the animated tablet carries the message; the small
 * line is for the parent (rotation lock on, or the app in a window / split screen that is
 * taller than wide while the tablet lies in landscape).
 */
export function RotateOverlay() {
  return (
    <div className={styles.overlay} data-testid="rotate-overlay" role="status">
      <div className={styles.device}>
        <TabletIcon />
      </div>
      <p className={styles.text}>{strings.rotate.message}</p>
      <p className={styles.hint}>{strings.rotate.parentHint}</p>
    </div>
  );
}
