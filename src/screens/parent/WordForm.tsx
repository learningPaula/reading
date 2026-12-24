import { Fragment, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { curriculum } from '../../content/curriculum';
import { toGraphemes } from '../../content/graphemes';
import {
  cleanWord,
  partsProblem,
  personalWordId,
  textProblem,
  type PersonalPicture,
  type PersonalWord,
} from '../../content/personalWords';
import { strings } from '../../content/strings.pl';
import { cutsOf, recut, splitWord } from '../../content/syllables';
import { shrinkPhoto } from '../../platform/photo';
import { errorName } from '../../storage/types';
import { OwnPicture } from '../../ui/Picture';
import { picturePath } from '../../ui/picturePath';
import parentStyles from './ParentScreen.module.css';
import settingsStyles from './SettingsPanel.module.css';
import styles from './WordsPanel.module.css';

const s = strings.words;
const TYPED_MAX = 40;

/** The drawings of the app, once each, named by a word that has them: a cat, not cats. */
const DRAWINGS = [
  ...new Map(
    (['pl', 'sg'] as const).flatMap((number) =>
      curriculum.words.filter((w) => w.number === number).map((w) => [w.image, w.text] as const),
    ),
  ),
]
  .map(([hexcode, text]) => ({ hexcode, name: text.toLowerCase() }))
  .sort((a, b) => a.name.localeCompare(b.name, 'pl'));

/** The drawings open below what the screen shows. A stable function: it runs once, when they appear. */
function intoView(element: HTMLElement | null) {
  element?.scrollIntoView?.({ block: 'nearest' });
}

interface WordFormProps {
  /** The word to change; null for a new one. */
  word: PersonalWord | null;
  others: readonly PersonalWord[];
  onSave: (word: PersonalWord) => Promise<void>;
  onClose: () => void;
}

/** Adds a word of the parent, or changes all of it but the spelling (that would be another word). */
export function WordForm({ word, others, onSave, onClose }: WordFormProps) {
  const [typed, setTyped] = useState('');
  const [parts, setParts] = useState<readonly string[]>(word?.parts ?? []);
  const [name, setName] = useState(word?.name ?? true);
  const [number, setNumber] = useState(word?.number ?? 'sg');
  const [picture, setPicture] = useState<PersonalPicture | null>(word?.picture ?? null);
  const [drawings, setDrawings] = useState(false);
  /** A photo is being made smaller. */
  const [waiting, setWaiting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** How many pictures were chosen: the last one stays, also when an earlier photo is ready later. */
  const choice = useRef(0);

  const problemOf = (text: string) =>
    word === null ? textProblem(text, curriculum, others) : null;
  const text = word?.text ?? cleanWord(typed);
  const problem = problemOf(text);
  const badParts = problem === null ? partsProblem(parts) : null;

  function onType(event: ChangeEvent<HTMLInputElement>) {
    const next = cleanWord(event.target.value);
    setTyped(event.target.value);
    setParts(problemOf(next) === null ? splitWord(next) : []);
  }

  function onPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const mine = ++choice.current;
    setWaiting(true);
    setError(null);
    void shrinkPhoto(file).then((photo) => {
      if (mine !== choice.current) return;
      setWaiting(false);
      if (photo === null) setError(s.form.photoFailed);
      else setPicture({ kind: 'photo', ...photo });
    });
  }

  function onDrawing(hexcode: string) {
    choice.current += 1;
    setWaiting(false);
    setError(null);
    setPicture({ kind: 'drawing', hexcode });
    setDrawings(false);
  }

  function save() {
    if (picture === null) return;
    setSaving(true);
    setError(null);
    const createdAt = word?.createdAt ?? Date.now();
    onSave({ id: personalWordId(text), text, parts, name, number, picture, createdAt }).then(
      onClose,
      (reason: unknown) => {
        setSaving(false);
        setError(s.form.failed(errorName(reason)));
      },
    );
  }

  return (
    <section
      className={settingsStyles.panel}
      aria-labelledby="word-form-title"
      data-testid="word-form"
    >
      <h2 id="word-form-title">{word?.text ?? s.form.title}</h2>
      {word === null && (
        <>
          <label className={settingsStyles.field}>
            {s.form.text}
            <input
              type="text"
              value={typed}
              maxLength={TYPED_MAX}
              lang="pl"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="words"
              spellCheck={false}
              onChange={onType}
            />
          </label>
          <p className={settingsStyles.hint}>{s.form.textHint}</p>
        </>
      )}
      {problem !== null && problem !== 'empty' && (
        <p className={parentStyles.warning} role="alert">
          {s.form.problems[problem]}
        </p>
      )}
      {problem === null && (
        <>
          <h3>{s.form.parts}</h3>
          <Tiles parts={parts} onCut={(at) => setParts(recut(parts, at))} />
          <p className={settingsStyles.hint}>{s.form.partsHint}</p>
          {badParts !== null && (
            <p className={parentStyles.warning} role="alert">
              {s.form.partsProblems[badParts]}
            </p>
          )}
        </>
      )}
      <label className={settingsStyles.check}>
        <input type="checkbox" checked={name} onChange={(event) => setName(event.target.checked)} />
        {s.form.name}
      </label>
      <h3>{s.form.number}</h3>
      <div className={settingsStyles.choices}>
        {(['sg', 'pl'] as const).map((id) => (
          <button key={id} type="button" aria-pressed={number === id} onClick={() => setNumber(id)}>
            {s.form.numbers[id]}
          </button>
        ))}
      </div>
      <h3>{s.form.picture}</h3>
      <div className={styles.pictureRow}>
        <span className={styles.preview} data-empty={picture === null || undefined}>
          {picture !== null && (
            <OwnPicture picture={picture} number={number} testId="word-picture" />
          )}
        </span>
        <div>
          <div className={styles.pictureButtons}>
            <label className={parentStyles.button}>
              {s.form.choosePhoto}
              <input
                type="file"
                accept="image/*"
                className={parentStyles.fileInput}
                onChange={onPhoto}
                data-testid="word-photo"
              />
            </label>
            <button
              type="button"
              className={parentStyles.button}
              aria-expanded={drawings}
              onClick={() => setDrawings(!drawings)}
            >
              {s.form.chooseDrawing}
            </button>
          </div>
          <p className={settingsStyles.hint}>{s.form.pictureHint}</p>
        </div>
      </div>
      {drawings && (
        <div className={styles.drawings} ref={intoView} data-testid="word-drawings">
          {DRAWINGS.map(({ hexcode, name: label }) => (
            <button key={hexcode} type="button" onClick={() => onDrawing(hexcode)}>
              <img src={picturePath(hexcode)} alt="" loading="lazy" draggable={false} />
              {label}
            </button>
          ))}
        </div>
      )}
      {error !== null && (
        <p className={parentStyles.warning} role="alert">
          {error}
        </p>
      )}
      <div className={parentStyles.actions}>
        <button
          type="button"
          className={parentStyles.primary}
          disabled={problem !== null || badParts !== null || picture === null || waiting || saving}
          onClick={save}
        >
          {s.form.save}
        </button>
        <button type="button" className={parentStyles.button} onClick={onClose}>
          {s.cancel}
        </button>
      </div>
    </section>
  );
}

/** The word as the child will build it. A tap between two letters divides a tile or joins two. */
function Tiles({ parts, onCut }: { parts: readonly string[]; onCut: (at: number) => void }) {
  const graphemes = toGraphemes(parts.join(''));
  const cuts = cutsOf(parts);
  const gap = (at: number): ReactNode => (
    <button
      type="button"
      className={styles.gap}
      aria-pressed={cuts.includes(at)}
      aria-label={s.form.gap(graphemes[at - 1] ?? '', graphemes[at] ?? '')}
      onClick={() => onCut(at)}
    />
  );
  return (
    <div className={styles.tiles}>
      {parts.map((part, i) => {
        const before = i === 0 ? 0 : (cuts[i - 1] ?? 0);
        return (
          <Fragment key={before}>
            {i > 0 && gap(before)}
            <span className={styles.tile} data-testid="word-tile">
              {toGraphemes(part).map((grapheme, j) => (
                <Fragment key={j}>
                  {j > 0 && gap(before + j)}
                  {grapheme}
                </Fragment>
              ))}
            </span>
          </Fragment>
        );
      })}
    </div>
  );
}
