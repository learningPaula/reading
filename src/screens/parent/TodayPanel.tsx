import { useContext, useEffect, useState } from 'react';
import { strings } from '../../content/strings.pl';
import { isFinished } from '../../engine/album';
import type { TodaySession } from '../../engine/session';
import { todaySession } from '../../session/runner';
import { RunnerDepsContext } from '../../session/runnerDeps';
import { updateSettings } from '../../session/settings';
import { errorName } from '../../storage/types';
import { withLimit } from '../../storage/withLimit';
import styles from './ParentScreen.module.css';

const s = strings.parent.today;

interface Status {
  which: TodaySession;
  /** Finished today. */
  sessions: number;
  oneADay: boolean;
  extraUsed: boolean;
}

function textOf({ which, sessions, oneADay, extraUsed }: Status): string {
  if (extraUsed) return s.extraUsed;
  if (oneADay) return s.states[which];
  if (which === 'resume') return sessions > 0 ? s.unlimited.left(sessions) : s.states.resume;
  return sessions > 0 ? s.unlimited.done(sessions) : s.unlimited.none;
}

/**
 * Today's sessions for the parent: how many, and whether one waits or was interrupted. With one session
 * a day also the extra one (SPEC §3.5, G16: settings.extraSessionDate = today). Part of the settings:
 * they are read again when `version` changes.
 */
export function TodayPanel({ version }: { version: number }) {
  const deps = useContext(RunnerDepsContext);
  const [status, setStatus] = useState<Status | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allowed, setAllowed] = useState(0);

  useEffect(() => {
    if (deps === null) return;
    let alive = true;
    const today = deps.today();
    withLimit(Promise.all([todaySession(deps), deps.repository.loadSnapshot(today)])).then(
      ([which, { sessions, settings }]) => {
        if (!alive) return;
        setStatus({
          which,
          sessions: sessions.filter((other) => other.date === today && isFinished(other)).length,
          oneADay: settings.oneSessionADay,
          extraUsed: which === 'doneForToday' && settings.extraSessionDate === today,
        });
        setUnreadable(false);
        setError(null); // about a change before the one that led here
      },
      () => {
        if (alive) setUnreadable(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [deps, version, allowed]);

  if (deps === null) return null;
  if (unreadable) return <p role="alert">{strings.settings.unavailable}</p>;
  if (status === null) return null;
  const { which, oneADay, extraUsed } = status;

  const allowExtra = () => {
    withLimit(updateSettings(deps.repository, { extraSessionDate: deps.today() })).then(
      () => {
        setError(null);
        setAllowed((n) => n + 1);
      },
      (reason: unknown) => setError(errorName(reason)),
    );
  };

  return (
    <section data-testid="today-panel">
      <h2>{oneADay ? s.title : s.unlimited.title}</h2>
      <p data-testid="today-status" data-today={which}>
        {textOf(status)}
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
