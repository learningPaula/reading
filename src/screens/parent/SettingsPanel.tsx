import { useContext, useEffect, useState } from 'react';
import { AudioServicesContext } from '../../audio/audioServices';
import { strings } from '../../content/strings.pl';
import type { LetterId, SmallId } from '../../content/types';
import { itemText } from '../../engine/ids';
import type { ProgressMap } from '../../engine/types';
import { RunnerDepsContext } from '../../session/runnerDeps';
import { updateSettings } from '../../session/settings';
import { withLimit } from '../../storage/withLimit';
import { errorName, progressMapOf, type Settings } from '../../storage/types';
import parentStyles from './ParentScreen.module.css';
import styles from './SettingsPanel.module.css';
import { TodayPanel } from './TodayPanel';

const s = strings.settings;
const NAME_MAX = 30;
/** Quieter than this the child would not hear the instructions, and it cannot read them. */
const VOLUME_MIN = 0.2;

/** The parent's settings (SPEC §3.5). Every change is stored at once; there is no "Save". */
export function SettingsPanel({ onOpenBackup }: { onOpenBackup: () => void }) {
  const deps = useContext(RunnerDepsContext);
  const player = useContext(AudioServicesContext)?.player;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [unreadable, setUnreadable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Read again after a reset. */
  const [version, setVersion] = useState(0);
  /** The same for what ▶ does today: also after a change of the limit. */
  const [today, setToday] = useState(0);

  useEffect(() => {
    if (deps === null) return;
    let alive = true;
    withLimit(deps.repository.loadSnapshot(deps.today())).then(
      (snapshot) => {
        if (!alive) return;
        setSettings(snapshot.settings);
        setProgress(progressMapOf(snapshot.progress));
      },
      () => {
        if (alive) setUnreadable(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [deps, version]);

  const failed = error !== null && (
    <p className={parentStyles.warning} role="alert">
      {s.failed(error)}
    </p>
  );
  if (deps === null || unreadable) return <p role="alert">{s.unavailable}</p>;
  if (settings === null) return null;

  const change = (patch: Partial<Settings>, onStored?: () => void) => {
    setSettings({ ...settings, ...patch });
    withLimit(updateSettings(deps.repository, patch)).then(
      () => {
        setError(null);
        onStored?.();
      },
      (reason: unknown) => setError(errorName(reason)),
    );
  };

  const toggleLetter = (id: LetterId | SmallId) => {
    const { knownLetters } = settings;
    change({
      knownLetters: knownLetters.includes(id)
        ? knownLetters.filter((other) => other !== id)
        : [...knownLetters, id],
    });
  };

  const { index } = deps.ctx;
  const { steps } = index.content;
  const known = (ids: readonly (LetterId | SmallId)[]) => (
    <div className={styles.letters}>
      {ids.map((id) => {
        const started = progress[id] !== undefined;
        return (
          <button
            key={id}
            type="button"
            data-testid={`known-${id}`}
            aria-pressed={started || settings.knownLetters.includes(id)}
            disabled={started}
            onClick={() => toggleLetter(id)}
          >
            {itemText(index, id)}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={styles.panel} data-testid="settings-panel">
      {failed}
      <div className={parentStyles.columns}>
        <div>
          <section>
            <h2>{s.childTitle}</h2>
            <label className={styles.field}>
              {s.childName}
              <input
                type="text"
                value={settings.childName}
                maxLength={NAME_MAX}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                onChange={(event) => change({ childName: event.target.value })}
              />
            </label>
            <p className={styles.hint}>{s.childNameHint}</p>
          </section>
          <section>
            <h2>{s.lengthTitle}</h2>
            <div className={styles.choices}>
              {(['short', 'normal'] as const).map((length) => (
                <button
                  key={length}
                  type="button"
                  aria-pressed={settings.sessionLength === length}
                  onClick={() => change({ sessionLength: length })}
                >
                  {s.lengths[length](deps.ctx.params.session.length[length])}
                </button>
              ))}
            </div>
            <p className={styles.hint}>{s.lengthHint}</p>
          </section>
          <section>
            <h2>{s.limitTitle}</h2>
            <div className={styles.choices}>
              {(['none', 'one'] as const).map((limit) => (
                <button
                  key={limit}
                  type="button"
                  data-testid={`sessions-${limit}`}
                  aria-pressed={settings.oneSessionADay === (limit === 'one')}
                  onClick={() =>
                    change({ oneSessionADay: limit === 'one' }, () => setToday((n) => n + 1))
                  }
                >
                  {s.limits[limit]}
                </button>
              ))}
            </div>
            <p className={styles.hint}>{s.limitHint}</p>
          </section>
          <TodayPanel version={today} />
        </div>
        <div>
          <section>
            <h2>{s.soundTitle}</h2>
            <label className={styles.field}>
              {s.volume(Math.round(settings.volume * 100))}
              <input
                type="range"
                min={VOLUME_MIN}
                max={1}
                step={0.1}
                value={settings.volume}
                onChange={(event) => {
                  const volume = Number(event.target.value);
                  player?.setVolume(volume);
                  change({ volume });
                }}
              />
            </label>
            <button
              type="button"
              className={parentStyles.button}
              onClick={() => void player?.play('phr:brawo')}
            >
              {s.listen}
            </button>
            <p className={styles.hint}>{s.volumeHint}</p>
          </section>
          <section>
            <h2>{s.caseTitle}</h2>
            <div className={styles.choices}>
              {(['lower', 'both', 'upper'] as const).map((letterCase) => (
                <button
                  key={letterCase}
                  type="button"
                  data-testid={`case-${letterCase}`}
                  aria-pressed={settings.letterCase === letterCase}
                  onClick={() => change({ letterCase })}
                >
                  {s.cases[letterCase]}
                </button>
              ))}
            </div>
            <p className={styles.hint}>{s.caseHint}</p>
          </section>
          <section>
            <h2>{s.mapTitle}</h2>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={settings.showMap}
                onChange={(event) => change({ showMap: event.target.checked })}
              />
              {s.showMap}
            </label>
          </section>
          <section>
            <h2>{s.tracingTitle}</h2>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={settings.tracing}
                onChange={(event) => change({ tracing: event.target.checked })}
              />
              {s.tracing}
            </label>
            <p className={styles.hint}>{s.tracingHint}</p>
          </section>
        </div>
      </div>
      <section>
        <h2>{s.knownTitle}</h2>
        <p className={styles.hint}>{s.knownHint}</p>
        {known(steps.flatMap(({ letter }) => letter ?? []))}
        {settings.letterCase !== 'upper' && (
          <>
            <h3>{s.knownSmall}</h3>
            {known(steps.flatMap(({ small }) => small))}
          </>
        )}
      </section>
      <ResetProgress
        onOpenBackup={onOpenBackup}
        onReset={async () => {
          // The new start has nothing to add to: it begins with a regular session. Written first, so
          // that "not saved" is true when either step fails.
          await withLimit(updateSettings(deps.repository, { extraSessionDate: null }));
          await withLimit(deps.repository.resetProgress());
          setVersion((v) => v + 1);
          setToday((n) => n + 1);
        }}
      />
    </div>
  );
}

type ResetState =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'busy' }
  | { kind: 'done' }
  | { kind: 'error'; name: string };

/** Two steps, and the first one offers a backup: the child's album goes with the progress. */
function ResetProgress({
  onReset,
  onOpenBackup,
}: {
  onReset: () => Promise<void>;
  onOpenBackup: () => void;
}) {
  const [state, setState] = useState<ResetState>({ kind: 'idle' });
  const reset = () => {
    setState({ kind: 'busy' });
    onReset().then(
      () => setState({ kind: 'done' }),
      (reason: unknown) => setState({ kind: 'error', name: errorName(reason) }),
    );
  };
  return (
    <section>
      <h2>{s.resetTitle}</h2>
      {state.kind === 'asking' ? (
        <div data-testid="reset-confirm">
          <p className={parentStyles.warning}>{s.resetWarning}</p>
          <div className={parentStyles.actions}>
            <button type="button" className={parentStyles.primary} onClick={onOpenBackup}>
              {s.resetBackup}
            </button>
            <button type="button" className={parentStyles.button} onClick={reset}>
              {s.resetConfirm}
            </button>
            <button
              type="button"
              className={parentStyles.button}
              onClick={() => setState({ kind: 'idle' })}
            >
              {s.resetCancel}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={parentStyles.button}
          disabled={state.kind === 'busy'}
          onClick={() => setState({ kind: 'asking' })}
        >
          {s.reset}
        </button>
      )}
      {state.kind === 'done' && <p role="status">{s.resetDone}</p>}
      {state.kind === 'error' && (
        <p className={parentStyles.warning} role="alert">
          {s.failed(state.name)}
        </p>
      )}
    </section>
  );
}
