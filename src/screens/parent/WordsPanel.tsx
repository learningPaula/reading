import { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { useAudioServices } from '../../audio/audioServices';
import { BUNDLED_AUDIO } from '../../audio/bundled';
import { textProblem, type PersonalWord } from '../../content/personalWords';
import { strings } from '../../content/strings.pl';
import { itemText } from '../../engine/ids';
import { stageOfWord, type WordStage } from '../../engine/ownWords';
import { DEFAULT_ENGINE_PARAMS } from '../../engine/params';
import { itemAudioKey } from '../../engine/prompts';
import type { ContentIndex, ProgressMap } from '../../engine/types';
import { localToday } from '../../platform/clock';
import { programFor, withKnownLetters } from '../../session/runner';
import { useWordStore } from '../../session/wordStore';
import { RepositoryContext } from '../../storage/repositoryContext';
import {
  errorName,
  progressMapOf,
  type RecordingKey,
  type StoredSnapshot,
} from '../../storage/types';
import { withLimit } from '../../storage/withLimit';
import { OwnPicture } from '../../ui/Picture';
import parentStyles from './ParentScreen.module.css';
import { RecordingRow } from './RecordingRow';
import { COUNTDOWN_MS, useTakes, type Takes } from './useTakes';
import { WordForm } from './WordForm';
import styles from './WordsPanel.module.css';

const s = strings.words;

interface Sound {
  key: RecordingKey;
  label: string;
}

/** What the parent records for a word: itself, and its tiles that have no file. */
function soundsOf(index: ContentIndex, { id, text }: PersonalWord): Sound[] {
  const sounds = new Map<RecordingKey, string>([[id, text]]);
  for (const part of index.words.get(id)?.parts ?? []) {
    const key = itemAudioKey(part, index);
    if (!BUNDLED_AUDIO.has(key) && !sounds.has(key)) sounds.set(key, itemText(index, part) ?? '');
  }
  return [...sounds].map(([key, label]) => ({ key, label }));
}

function stageText(stage: WordStage): string {
  return stage.kind === 'later'
    ? s.stages.later(stage.letters, stage.level, stage.now)
    : s.stages[stage.kind];
}

/** "Słowa": the names and other words the parent adds, with pictures and recordings (G30). */
export function WordsPanel({ countdownMs = COUNTDOWN_MS }: { countdownMs?: number }) {
  const store = useWordStore();
  const words = useSyncExternalStore(store.subscribe, store.getWords);
  const { recordings } = useAudioServices();
  const repository = useContext(RepositoryContext);
  const takes = useTakes(countdownMs);
  const [snapshot, setSnapshot] = useState<StoredSnapshot | 'error' | null>(null);
  const [form, setForm] = useState<{ word: PersonalWord | null } | null>(null);

  useEffect(() => {
    if (!repository) return;
    let alive = true;
    const read = Promise.all([
      repository.loadSnapshot(localToday()),
      store.refresh(),
      recordings.refresh(),
    ]);
    withLimit(read).then(
      ([stored]) => {
        if (alive) setSnapshot(stored);
      },
      () => {
        if (alive) setSnapshot('error');
      },
    );
    return () => {
      alive = false;
    };
  }, [repository, store, recordings]);

  if (snapshot === 'error') return <p role="alert">{s.unavailable}</p>;
  if (snapshot === null) return null;
  if (form !== null) {
    return (
      <WordForm
        word={form.word}
        others={words}
        onSave={(word) => withLimit(store.save(word))}
        onClose={() => setForm(null)}
      />
    );
  }

  const index = programFor(store.getIndex(), snapshot.settings);
  const today = localToday();
  const progress = withKnownLetters(
    { index, params: DEFAULT_ENGINE_PARAMS },
    progressMapOf(snapshot.progress),
    snapshot.settings,
    today,
  );
  return (
    <section aria-labelledby="words-title" data-testid="words-panel">
      <h2 id="words-title">{s.title}</h2>
      <p className={styles.intro}>{s.intro}</p>
      {takes.blocked && (
        <p className={parentStyles.warning} role="note" data-testid="words-blocked">
          {s.iosBrowserBlocked}
        </p>
      )}
      <div className={parentStyles.actions}>
        <button
          type="button"
          className={parentStyles.primary}
          disabled={takes.blocked || takes.active !== null}
          onClick={() => setForm({ word: null })}
        >
          {s.add}
        </button>
      </div>
      {words.length === 0 && <p>{s.none}</p>}
      <ul className={styles.words}>
        {words.map((word) => (
          <WordEntry
            key={word.id}
            word={word}
            index={index}
            progress={progress}
            today={today}
            takes={takes}
            onEdit={() => setForm({ word })}
            onRemove={() => withLimit(store.remove(word))}
          />
        ))}
      </ul>
    </section>
  );
}

interface WordEntryProps {
  word: PersonalWord;
  index: ContentIndex;
  progress: ProgressMap;
  today: string;
  takes: Takes;
  onEdit: () => void;
  onRemove: () => Promise<void>;
}

/** One word: its picture and tiles, how far the child is with it, and its recordings. */
function WordEntry({ word, index, progress, today, takes, onEdit, onRemove }: WordEntryProps) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stage = stageOfWord(index, word.id, progress, today, DEFAULT_ENGINE_PARAMS);
  const sounds = stage === null ? [] : soundsOf(index, word);
  const rows = sounds.filter(({ key }) => !key.startsWith('ph:'));
  /** The sounds without a recording, of the rows here or of the letters in the other tab. */
  const missing = (ofLetters: boolean) =>
    sounds
      .filter(({ key }) => key.startsWith('ph:') === ofLetters && !takes.recorded.has(key))
      .map(({ label }) => label)
      .join(', ');
  const toRecord = missing(false);
  // before the child knows the letters, the other tab asks for their sounds itself
  const letters = stage?.kind === 'later' ? '' : missing(true);
  const busy = takes.active !== null;
  const remove = () => {
    onRemove().catch((reason: unknown) => {
      setAsking(false);
      setError(s.removeFailed(errorName(reason)));
    });
  };
  return (
    <li className={styles.word} data-testid={`own-${word.id}`}>
      <div className={styles.head}>
        <span className={styles.thumbnail}>
          <OwnPicture picture={word.picture} number={word.number} testId={`photo-${word.id}`} />
        </span>
        <div className={styles.about}>
          <h3>{word.parts.join('·')}</h3>
          <p>{stage === null ? unusableText(index, word) : stageText(stage)}</p>
          {toRecord !== '' && <p className={styles.missing}>{s.toRecord(toRecord)}</p>}
          {letters !== '' && <p className={styles.missing}>{s.phonemesToRecord(letters)}</p>}
        </div>
        {asking ? (
          <div className={styles.asking}>
            <p>{s.confirmRemove}</p>
            <button type="button" className={parentStyles.primary} disabled={busy} onClick={remove}>
              {s.removeYes}
            </button>
            <button type="button" className={parentStyles.button} onClick={() => setAsking(false)}>
              {s.cancel}
            </button>
          </div>
        ) : (
          <div className={styles.buttons}>
            {stage !== null && (
              <button
                type="button"
                className={parentStyles.button}
                disabled={busy}
                onClick={onEdit}
              >
                {s.edit}
              </button>
            )}
            <button
              type="button"
              className={parentStyles.button}
              disabled={busy}
              onClick={() => {
                setAsking(true);
                setError(null);
              }}
            >
              {s.remove}
            </button>
          </div>
        )}
      </div>
      {error !== null && (
        <p className={parentStyles.warning} role="alert">
          {error}
        </p>
      )}
      {rows.length > 0 && (
        <ul className={styles.sounds}>
          {rows.map(({ key, label }) => (
            <RecordingRow
              key={key}
              takes={takes}
              id={key}
              label={label}
              hint={key === word.id ? s.wordHint : strings.recordings.inWord(word.text)}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Why the tasks leave a word out: the program got it since, or its record is broken. */
function unusableText(index: ContentIndex, { text }: PersonalWord): string {
  return textProblem(text, index.content, []) === 'inProgram' ? s.inProgram : s.damaged;
}
