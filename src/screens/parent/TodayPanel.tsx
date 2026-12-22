import { useContext, useEffect, useState } from 'react';
import { strings } from '../../content/strings.pl';
import type { TodaySession } from '../../engine/session';
import { todaySession } from '../../session/runner';
import { RunnerDepsContext } from '../../session/runnerDeps';
import { updateSettings } from '../../session/settings';
import { errorName } from '../../storage/types';
import { withLimit } from '../../storage/withLimit';
import styles from './ParentScreen.module.css';

const s = strings.parent.today;

/**
 * Today's session for the parent: done, waiting or interrupted; and the extra session (SPEC §3.5,
 * G16: settings.extraSessionDate = today), one a day. Part of the settings.
 */
export function TodayPanel() {
  const deps = useContext(RunnerDepsContext);
  const [status, setStatus] = useState<{ which: TodaySession; extraUsed: boolean } | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (deps === null) return;
    let alive = true;
    const today = deps.today();
    withLimit(Promise.all([todaySession(deps), deps.repository.loadSnapshot(today)])).then(
      ([which, { settings }]) => {
        if (!alive) return;
        const extraUsed = which === 'doneForToday' && settings.extraSessionDate === today;
        setStatus({ which, extraUsed });
        setUnreadable(false);
      },
      () => {
        if (alive) setUnreadable(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [deps, version]);

  if (deps === null) return null;
  if (unreadable) return <p role="alert">{strings.settings.unavailable}</p>;
  if (status === null) return null;
  const { which, extraUsed } = status;

  const allowExtra = () => {
    withLimit(updateSettings(deps.repository, { extraSessionDate: deps.today() })).then(
      () => {
        setError(null);
        setVersion((v) => v + 1);
      },
      (reason: unknown) => setError(errorName(reason)),
    );
  };

  return (
    <section data-testid="today-panel">
      <h2>{s.title}</h2>
      <p data-testid="today-status" data-today={which}>
        {extraUsed ? s.extraUsed : s.states[which]}
      </p>
      {error !== null && (
        <p className={styles.warning} role="alert">
          {strings.settings.failed(error)}
        </p>
      )}
      {which === 'doneForToday' && !extraUsed && (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.button}
            data-testid="allow-extra"
            onClick={allowExtra}
          >
            {s.allowExtra}
          </button>
        </div>
      )}
    </section>
  );
}
