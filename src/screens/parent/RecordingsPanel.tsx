import { useContext, useEffect, useMemo, useState } from 'react';
import { useAudioServices, useRecordedKeys } from '../../audio/audioServices';
import { createAudioAvailability } from '../../audio/availability';
import { BUNDLED_AUDIO } from '../../audio/bundled';
import type { TakeResult } from '../../audio/recorder';
import { CHILD_NAME_KEY, recordingList, type PhonemeEntry } from '../../audio/recordingList';
import { isRecordingBlocked } from '../../audio/recordingPolicy';
import { curriculum } from '../../content/curriculum';
import { indexContent } from '../../content/index';
import { strings } from '../../content/strings.pl';
import type { AudioKey } from '../../content/types';
import { DEFAULT_ENGINE_PARAMS } from '../../engine/params';
import { missingAudioForNextSteps } from '../../engine/program';
import { e0Status } from '../../engine/stats';
import type { ProgressMap } from '../../engine/types';
import { localToday } from '../../platform/clock';
import { getDisplayMode } from '../../platform/display';
import { detectPlatform } from '../../platform/platform';
import { withKnownLetters } from '../../session/runner';
import { RepositoryContext } from '../../storage/repositoryContext';
import { progressMapOf, type RecordingKey } from '../../storage/types';
import styles from './RecordingsPanel.module.css';

const s = strings.recordings;
const LIST = recordingList(curriculum);
const INDEX = indexContent(curriculum);
const ENGINE = { index: INDEX, params: DEFAULT_ENGINE_PARAMS };
const LIST_KEYS: ReadonlySet<RecordingKey> = new Set(LIST.allKeys);
const LABELS = new Map<RecordingKey, string>([
  [CHILD_NAME_KEY, s.nameLabel],
  ...LIST.phonemes.map((p): [RecordingKey, string] => [p.key, p.label]),
  ...LIST.syllables.flatMap((g) => g.entries.map((e): [RecordingKey, string] => [e.key, e.label])),
]);

type Phase =
  | { kind: 'opening' }
  | { kind: 'countdown'; count: number }
  | { kind: 'speak' }
  | { kind: 'processing' };

interface ActiveTake {
  key: RecordingKey;
  phase: Phase;
}

type ProgressInfo = { progress: ProgressMap; e0Done: boolean } | 'error' | null;

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function resultMessage(result: TakeResult): string {
  switch (result.kind) {
    case 'saved':
      return s.results.saved;
    case 'nothing':
      return s.results.nothing;
    case 'denied':
      return s.results.denied;
    case 'unsupported':
      return s.results.unsupported;
    case 'failed':
      return s.results.failed(result.error);
  }
}

function phaseText(phase: Phase): string {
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

interface RecordingsPanelProps {
  /** One countdown step (3, 2, 1); tests pass 0. */
  countdownMs?: number;
}

/** SPEC §3.5 "Nagrania": the parent records phonemes, syllables and the child's name. */
export function RecordingsPanel({ countdownMs = 700 }: RecordingsPanelProps) {
  const { player, recordings, record } = useAudioServices();
  const recorded = useRecordedKeys();
  const repository = useContext(RepositoryContext);
  const [progress, setProgress] = useState<ProgressInfo>(null);
  const [active, setActive] = useState<ActiveTake | null>(null);
  const [level, setLevel] = useState(-Infinity);
  const [messages, setMessages] = useState<ReadonlyMap<RecordingKey, string>>(new Map());
  const [confirmKey, setConfirmKey] = useState<RecordingKey | null>(null);
  const [missingLog, setMissingLog] = useState<ReadonlySet<RecordingKey>>(() =>
    player.missingKeys(),
  );
  const blocked = isRecordingBlocked(detectPlatform(), getDisplayMode(), import.meta.env.DEV);

  useEffect(() => {
    return player.subscribeMissing(() => {
      setMissingLog(player.missingKeys());
    });
  }, [player]);

  useEffect(() => {
    let alive = true;
    if (!repository) return;
    repository.loadSnapshot(localToday()).then(
      (snapshot) => {
        if (!alive) return;
        const stored = progressMapOf(snapshot.progress);
        setProgress({
          progress: withKnownLetters(ENGINE, stored, snapshot.settings, localToday()),
          e0Done: e0Status(snapshot.sessions, DEFAULT_ENGINE_PARAMS).done,
        });
      },
      () => {
        if (alive) setProgress('error');
      },
    );
    return () => {
      alive = false;
    };
  }, [repository]);

  const needed = useMemo(() => {
    if (progress === null || progress === 'error') return [];
    const availability = createAudioAvailability(BUNDLED_AUDIO, recorded);
    // Letters already in the program (also the ones marked as known) are not practised without
    // their sound either.
    const met = curriculum.letters
      .filter((letter) => progress.progress[letter.id] !== undefined)
      .map((letter): RecordingKey => `ph:${letter.phoneme}`)
      .filter((key) => !recorded.has(key));
    const next = missingAudioForNextSteps(
      INDEX,
      progress.progress,
      availability,
      DEFAULT_ENGINE_PARAMS,
      progress.e0Done,
      2,
    )
      .map((need): RecordingKey => need.key)
      .filter((key) => LIST_KEYS.has(key));
    return [...new Set([...met, ...next])];
  }, [progress, recorded]);

  const recordedOnList = LIST.allKeys.filter((key) => recorded.has(key)).length;

  function setMessage(key: RecordingKey, message: string | null) {
    setMessages((previous) => {
      const next = new Map(previous);
      if (message === null) next.delete(key);
      else next.set(key, message);
      return next;
    });
  }

  function onRecord(key: RecordingKey) {
    // Visual reaction first (CLAUDE.md), then the microphone request inside this tap.
    setActive({ key, phase: { kind: 'opening' } });
    setMessage(key, null);
    setConfirmKey(null);
    setLevel(-Infinity);
    const take = record({
      beforeStart: async () => {
        for (const count of [3, 2, 1]) {
          setActive({ key, phase: { kind: 'countdown', count } });
          await wait(countdownMs);
        }
        setActive({ key, phase: { kind: 'speak' } });
      },
      onLevel: setLevel,
    });
    void (async () => {
      try {
        const result = await take;
        if (result.kind === 'saved') {
          setActive({ key, phase: { kind: 'processing' } });
          await recordings.save(key, result.audio, Date.now());
          void player.play(key);
        }
        setMessage(key, resultMessage(result));
      } catch (error) {
        setMessage(key, s.results.failed(error instanceof Error ? error.name : 'Error'));
      } finally {
        setActive(null);
      }
    })();
  }

  function onPlay(key: RecordingKey) {
    void player.play(key);
  }

  function onRemove(key: RecordingKey) {
    setConfirmKey(null);
    recordings.remove(key).then(
      () => {
        setMessage(key, null);
      },
      (error: unknown) => {
        setMessage(key, s.results.failed(error instanceof Error ? error.name : 'Error'));
      },
    );
  }

  function row(key: RecordingKey, label: string, hint: string | null) {
    const isRecorded = recorded.has(key);
    const isGenerated = !isRecorded && BUNDLED_AUDIO.has(key as AudioKey);
    let status: string = s.status.missing;
    if (isRecorded) status = s.status.recorded;
    else if (isGenerated) status = s.status.generated;
    const isActive = active?.key === key;
    const message = messages.get(key);
    return (
      <li key={key} className={styles.row} data-testid={`rec-${key}`}>
        <span className={styles.label}>{label}</span>
        <span className={styles.meta}>
          {hint !== null && <span className={styles.hint}>{hint}</span>}
          <span className={isRecorded ? styles.done : styles.status}>{status}</span>
          {isActive && (
            <span className={styles.live} role="status">
              {phaseText(active.phase)}
              {active.phase.kind === 'speak' && (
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
          {message !== undefined && !isActive && (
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
              onRecord(key);
            }}
          >
            ● {isRecorded ? s.rerecord : s.record}
          </button>
          <button
            type="button"
            className={styles.button}
            disabled={!isRecorded && !isGenerated}
            onClick={() => {
              onPlay(key);
            }}
          >
            ▶ {s.play}
          </button>
          {confirmKey === key ? (
            <>
              <button
                type="button"
                className={styles.danger}
                onClick={() => {
                  onRemove(key);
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
                setConfirmKey(key);
              }}
            >
              🗑 {s.remove}
            </button>
          )}
        </span>
      </li>
    );
  }

  const phonemeRow = (p: PhonemeEntry) => row(p.key, p.label, s.hints[p.hint]);

  return (
    <section className={styles.panel} aria-labelledby="recordings-title">
      <h2 id="recordings-title">{s.title}</h2>
      <p className={styles.counter} data-testid="recordings-counter">
        {s.counter(recordedOnList, LIST.allKeys.length)}
      </p>
      {blocked && (
        <p className={styles.warning} role="note" data-testid="recordings-blocked">
          {s.iosBrowserBlocked}
        </p>
      )}
      <div className={styles.needed} data-testid="recordings-needed">
        <h3>{s.neededTitle}</h3>
        {progress === 'error' && <p>{s.neededUnknown}</p>}
        {progress !== null && progress !== 'error' && needed.length === 0 && <p>{s.neededNone}</p>}
        {needed.length > 0 && (
          <p className={styles.chips}>
            {needed.map((key) => (
              <span key={key} className={styles.chip}>
                {LABELS.get(key) ?? key}
              </span>
            ))}
          </p>
        )}
      </div>
      {missingLog.size > 0 && (
        <p className={styles.warning} role="note">
          {s.missingTitle} {[...missingLog].map((key) => LABELS.get(key) ?? key).join(', ')}
        </p>
      )}
      <details className={styles.instructions}>
        <summary>{s.instructionsTitle}</summary>
        <ul>
          {s.instructions.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
      <h3>{s.nameTitle}</h3>
      <ul className={styles.list}>{row(CHILD_NAME_KEY, s.nameLabel, s.nameHint)}</ul>
      <h3>{s.phonemesTitle}</h3>
      <ul className={styles.list}>{LIST.phonemes.map(phonemeRow)}</ul>
      <h3>{s.syllablesTitle}</h3>
      {LIST.syllables.map((group) => (
        <div key={group.step}>
          <h4>{group.letter === null ? s.closedTitle : s.familyTitle(group.letter)}</h4>
          <ul className={styles.list}>
            {group.entries.map((entry) => row(entry.key, entry.label, null))}
          </ul>
        </div>
      ))}
    </section>
  );
}
