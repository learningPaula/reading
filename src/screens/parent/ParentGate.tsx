import { useEffect, useState } from 'react';
import { strings } from '../../content/strings.pl';
import { HouseIcon } from '../../ui/icons';
import { gateQuestion } from './gateQuestion';
import styles from './ParentGate.module.css';

const s = strings.gate;

/** G31: a wrong answer closes the gate for this long and brings a new question. */
export const GATE_LOCK_MS = 30_000;
/** Nobody answers: probably a child held the lock. Back to Start. */
export const GATE_IDLE_MS = 60_000;

interface ParentGateProps {
  /** Until when the gate stays closed; kept by the app, so leaving does not shorten it. */
  lockedUntil: number;
  /** Locks the gate for GATE_LOCK_MS. */
  onWrong: () => void;
  onPass: () => void;
  onClose: () => void;
  random?: () => number;
}

/**
 * The second step of the parent gate (SPEC §3.5, decision 8), after the 3 s hold: touch the number
 * written as a word. Silent, because it is not for the child, who leaves with the house button.
 */
export function ParentGate({
  lockedUntil,
  onWrong,
  onPass,
  onClose,
  random = Math.random,
}: ParentGateProps) {
  const [question, setQuestion] = useState(() => gateQuestion(random));
  const [now, setNow] = useState(() => Date.now());
  // never more than one lock: `now` may be old, and the device's clock may change
  const waitMs = Math.min(GATE_LOCK_MS, lockedUntil - now);
  const locked = waitMs > 0;

  useEffect(() => {
    if (!locked) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [locked]);

  useEffect(() => {
    const timer = window.setTimeout(onClose, GATE_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [onClose, question]);

  const answer = (n: number) => {
    if (n === question.answer) {
      onPass();
      return;
    }
    setQuestion(gateQuestion(random, question.answer));
    onWrong();
  };

  return (
    <main className={styles.screen} data-testid="parent-gate">
      <h1>{s.title}</h1>
      {locked ? (
        <p className={styles.question} role="status" data-testid="gate-locked">
          {s.locked(Math.ceil(waitMs / 1000))}
        </p>
      ) : (
        <>
          <p className={styles.question} data-testid="gate-question">
            {s.question} <strong>{question.word}</strong>
          </p>
          <div className={styles.options}>
            {question.options.map((n) => (
              <button key={n} type="button" onClick={() => answer(n)}>
                {n}
              </button>
            ))}
          </div>
        </>
      )}
      <button
        type="button"
        className={styles.close}
        aria-label={s.close}
        data-testid="gate-close"
        onClick={onClose}
      >
        <HouseIcon />
      </button>
    </main>
  );
}
