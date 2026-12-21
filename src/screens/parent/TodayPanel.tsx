import { useContext, useEffect, useState } from 'react';
import { strings } from '../../content/strings.pl';
import type { TodaySession } from '../../engine/session';
import { todaySession } from '../../session/runner';
import { RunnerDepsContext } from '../../session/runnerDeps';
import styles from './ParentScreen.module.css';

const s = strings.parent.today;

/**
 * Today's session for the parent: done, waiting or interrupted; and the extra session (SPEC §3.5,
 * G16: settings.extraSessionDate = today). Etap 7 moves the button to the settings.
 */
export function TodayPanel() {
  const deps = useContext(RunnerDepsContext);
  const [which, setWhich] = useState<TodaySession | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (deps === null) return;
    let cancelled = false;
    todaySession(deps).then(
      (w) => {
        if (!cancelled) setWhich(w);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [deps, version]);

  if (deps === null || which === null) return null;

  const allowExtra = async () => {
    const today = deps.today();
    const { settings } = await deps.repository.loadSnapshot(today);
    await deps.repository.commit({ settings: { ...settings, extraSessionDate: today } });
    setVersion((v) => v + 1);
  };

  return (
    <section data-testid="today-panel">
      <h2>{s.title}</h2>
      <p data-testid="today-status" data-today={which}>
        {s.states[which]}
      </p>
      {which === 'doneForToday' && (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.button}
            data-testid="allow-extra"
            onClick={() => void allowExtra()}
          >
            {s.allowExtra}
          </button>
        </div>
      )}
    </section>
  );
}
