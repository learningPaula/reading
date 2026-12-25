import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAudioServices } from '../../audio/audioServices';
import { createAudioAvailability } from '../../audio/availability';
import { BUNDLED_AUDIO } from '../../audio/bundled';
import {
  CHILD_NAME_KEY,
  recordingList,
  type PhonemeEntry,
  type RecordingPart,
} from '../../audio/recordingList';
import { curriculum } from '../../content/curriculum';
import { indexContent } from '../../content/index';
import { strings } from '../../content/strings.pl';
import { DEFAULT_ENGINE_PARAMS } from '../../engine/params';
import { missingAudioForNextSteps } from '../../engine/program';
import { itemAudioKey } from '../../engine/prompts';
import { e0Status } from '../../engine/stats';
import type { ContentIndex, ProgressMap } from '../../engine/types';
import { localToday } from '../../platform/clock';
import { programFor, withKnownLetters } from '../../session/runner';
import { RepositoryContext } from '../../storage/repositoryContext';
import { progressMapOf, type RecordingKey } from '../../storage/types';
import { withLimit } from '../../storage/withLimit';
import { RecordingRow } from './RecordingRow';
import styles from './RecordingsPanel.module.css';
import { COUNTDOWN_MS, useTakes } from './useTakes';

const s = strings.recordings;
const LIST = recordingList(curriculum);
const INDEX = indexContent(curriculum);
const LIST_KEYS: ReadonlySet<RecordingKey> = new Set(LIST.allKeys);
/**
 * Steps of the program on the "record first" list: at the start all vowels, later a week or more of
 * practice with one session a day. With a weekly look at the panel and one, two or three sessions a day
 * the program then waits for a recording in 0, 2 or 5 sessions of 45 days (with four steps in 1, 6 or
 * 15), and Start says so.
 */
const STEPS_AHEAD = 6;
const LABELS = new Map<RecordingKey, string>([
  [CHILD_NAME_KEY, s.nameLabel],
  ...LIST.parts
    .flatMap((part) => [...part.phonemes, ...part.syllables.flatMap((group) => group.entries)])
    .map(({ key, label }): [RecordingKey, string] => [key, label]),
]);
/** Also of the syllables and words that only the parent's words have: they are not on this list. */
const labelOf = (key: RecordingKey): string =>
  LABELS.get(key) ?? key.replace(/^(syl:|word:(my-)?)/u, '').toUpperCase();
/** What to start with, and what the child gets to after some months (levels 6 and 7). */
const [FIRST, ...LATER] = LIST.parts;
/** The sounds of the later parts need more than "long" or "short". */
const TIPS: Partial<Record<RecordingKey, string>> = s.tips;

/** `index`: the program the parent chose, with small letters or without. */
type ProgressInfo =
  { index: ContentIndex; progress: ProgressMap; e0Done: boolean } | 'error' | null;

interface RecordingsPanelProps {
  /** Tests pass 0. */
  countdownMs?: number;
}

/** SPEC §3.5 "Nagrania": the parent records phonemes, syllables and the child's name. */
export function RecordingsPanel({ countdownMs = COUNTDOWN_MS }: RecordingsPanelProps) {
  const { player, recordings } = useAudioServices();
  const takes = useTakes(countdownMs);
  const { recorded, blocked, active } = takes;
  const repository = useContext(RepositoryContext);
  const [progress, setProgress] = useState<ProgressInfo>(null);
  const [missingLog, setMissingLog] = useState<ReadonlySet<RecordingKey>>(() =>
    player.missingKeys(),
  );

  useEffect(() => {
    return player.subscribeMissing(() => {
      setMissingLog(player.missingKeys());
    });
  }, [player]);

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

  const row = (key: RecordingKey, label: string, hint: string | null) => (
    <RecordingRow key={key} takes={takes} id={key} label={label} hint={hint} />
  );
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
                {labelOf(key)}
              </span>
            ))}
          </p>
        )}
      </div>
      {missingLog.size > 0 && (
        <p className={styles.warning} role="note">
          {s.missingTitle} {[...missingLog].map(labelOf).join(', ')}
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
            if (active !== null && part.keys.includes(active.key)) takes.cancel();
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
