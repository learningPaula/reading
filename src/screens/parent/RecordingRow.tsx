import { BUNDLED_AUDIO } from '../../audio/bundled';
import { strings } from '../../content/strings.pl';
import type { AudioKey } from '../../content/types';
import type { RecordingKey } from '../../storage/types';
import styles from './RecordingsPanel.module.css';
import type { Takes } from './useTakes';

const s = strings.recordings;

function phaseText(phase: NonNullable<Takes['active']>['phase']): string {
  switch (phase.kind) {
    case 'opening':
      return s.opening;
    case 'countdown':
      return s.countdown(phase.count);
    case 'speak':
      return s.speakNow;
    case 'processing':
      return s.processing;
  }
}

interface RecordingRowProps {
  takes: Takes;
  id: RecordingKey;
  label: string;
  hint: string | null;
}

/** One sound the parent can record, listen to and delete. */
export function RecordingRow({ takes, id, label, hint }: RecordingRowProps) {
  const { recorded, blocked, active, level, confirmKey, setConfirmKey } = takes;
  const isRecorded = recorded.has(id);
  const isGenerated = !isRecorded && BUNDLED_AUDIO.has(id as AudioKey);
  let status: string = s.status.missing;
  if (isRecorded) status = s.status.recorded;
  else if (isGenerated) status = s.status.generated;
  const phase = active?.key === id ? active.phase : null;
  const message = takes.messages.get(id);
  return (
    <li className={styles.row} data-testid={`rec-${id}`}>
      <span className={styles.label}>{label}</span>
      <span className={styles.meta}>
        {hint !== null && <span className={styles.hint}>{hint}</span>}
        <span className={isRecorded ? styles.done : styles.status}>{status}</span>
        {phase !== null && (
          <span className={styles.live} role="status">
            {phaseText(phase)}
            {phase.kind === 'speak' && (
              <span className={styles.meter} aria-hidden="true">
                <span
                  style={{
                    width: `${String(Math.max(0, Math.min(100, ((level + 60) / 60) * 100)))}%`,
                  }}
                />
              </span>
            )}
          </span>
        )}
        {phase !== null && phase.kind !== 'processing' && (
          // not in the place of „Nagraj”: a double tap there would cancel the take or start one
          <button type="button" className={styles.cancel} onClick={takes.cancel}>
            {s.cancel}
          </button>
        )}
        {message !== undefined && phase === null && (
          <span className={styles.message} role="status">
            {message}
          </span>
        )}
      </span>
      <span className={styles.buttons}>
        <button
          type="button"
          className={styles.record}
          disabled={blocked || active !== null}
          onClick={() => {
            takes.record(id);
          }}
        >
          ● {isRecorded ? s.rerecord : s.record}
        </button>
        {/* not during a take: the microphone would record the loudspeaker */}
        <button
          type="button"
          className={styles.button}
          disabled={(!isRecorded && !isGenerated) || active !== null}
          onClick={() => {
            takes.play(id);
          }}
        >
          ▶ {s.play}
        </button>
        {confirmKey === id ? (
          <>
            <button
              type="button"
              className={styles.danger}
              onClick={() => {
                takes.remove(id);
              }}
            >
              {s.confirmRemove}
            </button>
            <button
              type="button"
              className={styles.button}
              onClick={() => {
                setConfirmKey(null);
              }}
            >
              {s.cancel}
            </button>
          </>
        ) : (
          <button
            type="button"
            className={styles.button}
            disabled={!isRecorded || active !== null}
            onClick={() => {
              setConfirmKey(id);
            }}
          >
            🗑 {s.remove}
          </button>
        )}
      </span>
    </li>
  );
}
