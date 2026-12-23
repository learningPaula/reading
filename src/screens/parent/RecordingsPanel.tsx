import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAudioServices, useRecordedKeys } from '../../audio/audioServices';
import { createAudioAvailability } from '../../audio/availability';
import { BUNDLED_AUDIO } from '../../audio/bundled';
import type { TakeResult } from '../../audio/recorder';
import {
  CHILD_NAME_KEY,
  recordingList,
  type PhonemeEntry,
  type RecordingPart,
} from '../../audio/recordingList';
import { isRecordingBlocked } from '../../audio/recordingPolicy';
import { curriculum } from '../../content/curriculum';
import { indexContent } from '../../content/index';
import { strings } from '../../content/strings.pl';
import type { AudioKey } from '../../content/types';
import { DEFAULT_ENGINE_PARAMS } from '../../engine/params';
import { missingAudioForNextSteps } from '../../engine/program';
import { itemAudioKey } from '../../engine/prompts';
import { e0Status } from '../../engine/stats';
import type { ContentIndex, ProgressMap } from '../../engine/types';
import { localToday } from '../../platform/clock';
import { getDisplayMode } from '../../platform/display';
import { detectPlatform } from '../../platform/platform';
import { programFor, withKnownLetters } from '../../session/runner';
import { RepositoryContext } from '../../storage/repositoryContext';
import { errorName, progressMapOf, type RecordingKey } from '../../storage/types';
import { withLimit } from '../../storage/withLimit';
import styles from './RecordingsPanel.module.css';

const s = strings.recordings;
const LIST = recordingList(curriculum);
const INDEX = indexContent(curriculum);
const LIST_KEYS: ReadonlySet<RecordingKey> = new Set(LIST.allKeys);
/**
 * Steps of the program on the "record first" list: about a week of practice. With a weekly look at
 * the panel the program then waits for a recording in about 1 session of 45 days (8 with two steps).
 */
const STEPS_AHEAD = 4;
const LABELS = new Map<RecordingKey, string>([
  [CHILD_NAME_KEY, s.nameLabel],
  ...LIST.parts
    .flatMap((part) => [...part.phonemes, ...part.syllables.flatMap((group) => group.entries)])
    .map(({ key, label }): [RecordingKey, string] => [key, label]),
]);
/** What to start with, and what the child gets to after some months (levels 6 and 7). */
const [FIRST, ...LATER] = LIST.parts;
/** The sounds of the later parts need more than "long" or "short". */
const TIPS: Partial<Record<RecordingKey, string>> = s.tips;

type Phase =
  | { kind: 'opening' }
  | { kind: 'countdown'; count: number }
  | { kind: 'speak' }
  | { kind: 'processing' };

interface ActiveTake {
  key: RecordingKey;
  phase: Phase;
}

/** `index`: the program the parent chose, with small letters or without. */
type ProgressInfo =
  { index: ContentIndex; progress: ProgressMap; e0Done: boolean } | 'error' | null;

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function resultMessage(result: TakeResult): string | null {
  switch (result.kind) {
    case 'cancelled':
      return null;
    case 'undecodable':
      return s.results.undecodable;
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
  const takeRef = useRef<AbortController | null>(null);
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

  // Leaving the tab or the panel ends a running take, like leaving the app (onRecord) or folding its
  // part away: it must not replace a good recording with the sounds of the room.
  useEffect(() => () => takeRef.current?.abort(), []);

  useEffect(() => {
    let alive = true;
    if (!repository) return;
    const read = Promise.all([repository.loadSnapshot(localToday()), recordings.refresh()]);
    withLimit(read).then(
      ([snapshot]) => {
        if (!alive) return;
        const stored = progressMapOf(snapshot.progress);
        const index = programFor(INDEX, snapshot.settings);
        const ctx = { index, params: DEFAULT_ENGINE_PARAMS };
        setProgress({
          index,
          progress: withKnownLetters(ctx, stored, snapshot.settings, localToday()),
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
  }, [repository, recordings]);

  const needed = useMemo(() => {
    if (progress === null || progress === 'error') return [];
    const availability = createAudioAvailability(BUNDLED_AUDIO, recorded);
    // Letters already in the program (also the ones marked as known) are not practised without
    // their sound either.
    const { letters, smallLetters } = progress.index.content;
    const met = [...letters, ...smallLetters]
      .filter(({ id }) => progress.progress[id] !== undefined)
      .map(({ id }): RecordingKey => itemAudioKey(id, progress.index))
      .filter((key) => !recorded.has(key));
    const next = missingAudioForNextSteps(
      progress.index,
      progress.progress,
      availability,
      DEFAULT_ENGINE_PARAMS,
      progress.e0Done,
      STEPS_AHEAD,
    )
      .map((need): RecordingKey => need.key)
      .filter((key) => LIST_KEYS.has(key));
    return [...new Set([...met, ...next])];
  }, [progress, recorded]);

  const counter = ({ keys }: RecordingPart) =>
    s.counter(keys.filter((key) => recorded.has(key)).length, keys.length);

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
    const controller = new AbortController();
    const { signal } = controller;
    takeRef.current = controller;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') controller.abort();
    };
    const take = record({
      beforeStart: async () => {
        // only from here on: the system's question about the microphone may hide the page
        document.addEventListener('visibilitychange', onVisibility);
        onVisibility();
        for (const count of [3, 2, 1]) {
          if (signal.aborted) return;
          setActive({ key, phase: { kind: 'countdown', count } });
          await wait(countdownMs);
        }
        if (!signal.aborted) setActive({ key, phase: { kind: 'speak' } });
      },
      onLevel: setLevel,
      signal,
    });
    void (async () => {
      try {
        const result = await take;
        if (result.kind === 'saved' && !signal.aborted) {
          setActive({ key, phase: { kind: 'processing' } });
          await withLimit(recordings.save(key, result.audio, Date.now()));
          if (!signal.aborted) void player.play(key);
        }
        setMessage(key, signal.aborted ? null : resultMessage(result));
      } catch (error) {
        setMessage(key, s.results.failed(errorName(error)));
      } finally {
        document.removeEventListener('visibilitychange', onVisibility);
        setActive(null);
      }
    })();
  }

  function onPlay(key: RecordingKey) {
    void player.play(key);
  }

  function onRemove(key: RecordingKey) {
    setConfirmKey(null);
    withLimit(recordings.remove(key)).then(
      () => {
        setMessage(key, null);
      },
      (error: unknown) => {
        setMessage(key, s.results.removeFailed(errorName(error)));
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
          {isActive && active.phase.kind !== 'processing' && (
            // not in the place of „Nagraj”: a double tap there would cancel the take or start one
            <button
              type="button"
              className={styles.cancel}
              onClick={() => takeRef.current?.abort()}
            >
              {s.cancel}
            </button>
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
          {/* not during a take: the microphone would record the loudspeaker */}
          <button
            type="button"
            className={styles.button}
            disabled={(!isRecorded && !isGenerated) || active !== null}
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

  const phonemeRow = (p: PhonemeEntry) => row(p.key, p.label, TIPS[p.key] ?? s.hints[p.hint]);

  function lists(part: RecordingPart) {
    return (
      <>
        <h3>{s.phonemesTitle}</h3>
        <ul className={styles.list}>{part.phonemes.map(phonemeRow)}</ul>
        <h3>{s.syllablesTitle}</h3>
        {part.syllables.map((group) => (
          <div key={group.step}>
            <h4>
              {typeof group.title === 'string'
                ? s.groupTitles[group.title]
                : s.familyTitle(group.title.letter)}
            </h4>
            <ul className={styles.list}>
              {group.entries.map(({ key, label, word }) =>
                row(key, label, part === FIRST || word === null ? null : s.inWord(word)),
              )}
            </ul>
          </div>
        ))}
      </>
    );
  }

  // „Nagrano 0 z 127” would look as if every recording were lost
  if (progress === 'error' || FIRST === undefined) return <p role="alert">{s.unavailable}</p>;

  return (
    <section className={styles.panel} aria-labelledby="recordings-title">
      <h2 id="recordings-title">{s.title}</h2>
      <p className={styles.counter} data-testid="recordings-counter">
        {counter(FIRST)}
      </p>
      {blocked && (
        <p className={styles.warning} role="note" data-testid="recordings-blocked">
          {s.iosBrowserBlocked}
        </p>
      )}
      <div className={styles.needed} data-testid="recordings-needed">
        <h3>{s.neededTitle}</h3>
        {progress !== null && needed.length === 0 && <p>{s.neededNone}</p>}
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
      {lists(FIRST)}
      {LATER.map((part) => (
        <LaterPart
          key={part.keys[0]}
          title={s.laterTitle(part.phonemes.map((p) => p.label).join(', '))}
          counter={counter(part)}
          due={part.keys.some((key) => needed.includes(key))}
          onFold={() => {
            if (active !== null && part.keys.includes(active.key)) takeRef.current?.abort();
          }}
        >
          {() => lists(part)}
        </LaterPart>
      ))}
    </section>
  );
}

interface LaterPartProps {
  title: string;
  counter: string;
  /** The program needs one of its sounds soon: it opens by itself. */
  due: boolean;
  onFold: () => void;
  /** Its rows, made only when they show. */
  children: () => ReactNode;
}

/** Recordings for later: folded away, so that nobody thinks they are needed for the start. */
function LaterPart({ title, counter, due, onFold, children }: LaterPartProps) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? due;
  return (
    <details
      className={styles.later}
      open={open}
      onToggle={({ currentTarget }) => {
        setChosen(currentTarget.open);
        if (!currentTarget.open) onFold();
      }}
      data-testid="recordings-later"
    >
      <summary>
        {title} <span className={styles.laterCounter}>{counter}</span>
      </summary>
      {open && (
        <>
          <p>{s.laterHint}</p>
          {children()}
        </>
      )}
    </details>
  );
}
