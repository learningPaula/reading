import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { strings } from '../content/strings.pl';
import { LockIcon } from '../ui/icons';
import styles from './ParentLockButton.module.css';

interface ParentLockButtonProps {
  onUnlock: () => void;
  /** Show a dot, e.g. when an app update is waiting. */
  badge?: boolean;
  holdMs?: number;
}

/**
 * Small corner button that opens the parent area after a continuous hold.
 * Etap 7 adds the second step of the gate (tap the number written in words).
 */
export function ParentLockButton({
  onUnlock,
  badge = false,
  holdMs = 3000,
}: ParentLockButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number | null>(null);
  const [holding, setHolding] = useState(false);

  // The parent screen replaces this button while the finger is still down. Cancelling touchstart
  // stops the browser from turning the end of the hold into a click on whatever is under the
  // finger then (the new screen). React's touch listeners are passive, hence a native one.
  // Pointer events still fire, so the hold below keeps working.
  useEffect(() => {
    const element = buttonRef.current;
    if (!element) return;
    const block = (event: TouchEvent) => event.preventDefault();
    element.addEventListener('touchstart', block, { passive: false });
    return () => element.removeEventListener('touchstart', block);
  }, []);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  }, []);

  const start = useCallback(() => {
    cancel();
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      onUnlock();
    }, holdMs);
  }, [cancel, holdMs, onUnlock]);

  useEffect(() => cancel, [cancel]);

  return (
    <button
      ref={buttonRef}
      type="button"
      className={styles.lock}
      style={{ '--hold-ms': `${holdMs}ms` } as CSSProperties}
      aria-label={strings.parentLock.label}
      data-testid="parent-lock"
      data-holding={holding ? 'true' : undefined}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) start();
      }}
      onKeyUp={cancel}
      onBlur={cancel}
    >
      <LockIcon />
      <svg className={styles.ring} viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="16" pathLength={100} />
      </svg>
      {badge && <span className={styles.badge} data-testid="parent-lock-badge" />}
    </button>
  );
}
