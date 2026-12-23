import { useContext, useState, type ChangeEvent } from 'react';
import { useAudioServices } from '../../audio/audioServices';
import { strings } from '../../content/strings.pl';
import { localToday } from '../../platform/clock';
import { shareOrDownload } from '../../platform/share';
import {
  backupFileName,
  backupSummary,
  createBackupJson,
  parseBackupJson,
  type BackupMeta,
} from '../../storage/backup';
import { applyStoredVolume } from '../../session/settings';
import { WordStoreContext } from '../../session/wordStore';
import { SCHEMA_VERSION } from '../../storage/migrations';
import { RepositoryContext } from '../../storage/repositoryContext';
import { errorName, type StoredDump } from '../../storage/types';
import { withLimit } from '../../storage/withLimit';
import styles from './ParentScreen.module.css';

const s = strings.backup;

/** All recordings are read or written at once, so these limits are longer than for one session. */
export const EXPORT_LIMIT_MS = 30_000;
export const IMPORT_LIMIT_MS = 60_000;

const megabytes = new Intl.NumberFormat('pl-PL', {
  style: 'unit',
  unit: 'megabyte',
  maximumFractionDigits: 1,
});

function summaryText(dump: StoredDump): string {
  const sum = backupSummary(dump);
  const { sessions, firstDate, lastDate, items, recordings, words } = sum;
  return s.summary(sessions, firstDate, lastDate, items, recordings, words);
}

/** The day of the copy as in its file name: the local one. A damaged date is shown as it is. */
function dayOf(exportedAt: string): string {
  const date = new Date(exportedAt);
  return Number.isNaN(date.getTime()) ? exportedAt.slice(0, 10) : localToday(date);
}

type ExportState =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  /**
   * The file stays at hand after every try to hand it over, also a failed one. `sharing`: the sheet
   * is open; a second try would be refused and download the file as well.
   */
  | {
      kind: 'ready';
      file: File;
      summary: string;
      sharing?: boolean;
      done?: string;
      error?: string;
    }
  | { kind: 'error'; error: string };

type ImportState =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'review'; dump: StoredDump; meta: BackupMeta; summary: string }
  | { kind: 'importing' }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

/** Export and import of everything stored (decision 7: moved to Etap 3, recordings included). */
export function BackupPanel() {
  const repository = useContext(RepositoryContext);
  const { player, recordings } = useAudioServices();
  const words = useContext(WordStoreContext);
  const [exportState, setExportState] = useState<ExportState>({ kind: 'idle' });
  const [importState, setImportState] = useState<ImportState>({ kind: 'idle' });

  function prepare() {
    if (!repository) {
      setExportState({ kind: 'error', error: s.errors.noDatabase });
      return;
    }
    setExportState({ kind: 'preparing' });
    withLimit(repository.exportAll(), EXPORT_LIMIT_MS).then(
      (dump) => {
        const json = createBackupJson(dump, {
          appVersion: __APP_VERSION__,
          exportedAt: new Date().toISOString(),
          schemaVersion: SCHEMA_VERSION,
        });
        const file = new File([json], backupFileName(localToday()), { type: 'application/json' });
        setExportState({ kind: 'ready', file, summary: summaryText(dump) });
      },
      (error: unknown) => {
        setExportState({ kind: 'error', error: s.errors.failed(errorName(error)) });
      },
    );
  }

  function share(file: File, summary: string) {
    setExportState({ kind: 'ready', file, summary, sharing: true });
    // A fresh tap: share() needs user activation, which the async export would have used up.
    shareOrDownload(file).then(
      (outcome) => {
        setExportState({ kind: 'ready', file, summary, done: s[outcome] });
      },
      (error: unknown) => {
        const message = s.errors.failed(errorName(error));
        setExportState({ kind: 'ready', file, summary, error: message });
      },
    );
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImportState({ kind: 'reading' });
    file.text().then(
      (text) => {
        const parsed = parseBackupJson(text, SCHEMA_VERSION);
        if (!parsed.ok) {
          setImportState({ kind: 'error', message: s.errors[parsed.error] });
          return;
        }
        setImportState({
          kind: 'review',
          dump: parsed.dump,
          meta: parsed.meta,
          summary: summaryText(parsed.dump),
        });
      },
      (error: unknown) => {
        setImportState({ kind: 'error', message: s.errors.failed(errorName(error)) });
      },
    );
  }

  function confirmImport(dump: StoredDump) {
    if (!repository) {
      setImportState({ kind: 'error', message: s.errors.noDatabase });
      return;
    }
    setImportState({ kind: 'importing' });
    withLimit(repository.importAll(dump), IMPORT_LIMIT_MS)
      .then(() => {
        // the takes of the copy replace what was already decoded, also a generated syllable
        for (const { key } of dump.recordings) player.forget(key);
        return withLimit(
          Promise.all([
            recordings.refresh(),
            words?.refresh(),
            applyStoredVolume(repository, player),
          ]),
        );
      })
      .then(
        () => {
          setImportState({ kind: 'done' });
        },
        (error: unknown) => {
          setImportState({ kind: 'error', message: s.errors.failed(errorName(error)) });
        },
      );
  }

  return (
    <section aria-labelledby="backup-title">
      <h2 id="backup-title">{s.title}</h2>
      <p>{s.intro}</p>
      <p className={styles.warning} role="note">
        {s.privacy}
      </p>
      <div className={styles.columns}>
        <section>
          <h3>{s.exportTitle}</h3>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.button}
              disabled={exportState.kind === 'preparing'}
              onClick={prepare}
            >
              {exportState.kind === 'preparing' ? s.preparing : s.prepare}
            </button>
            {exportState.kind === 'ready' && (
              <button
                type="button"
                className={styles.primary}
                disabled={exportState.sharing === true}
                onClick={() => {
                  share(exportState.file, exportState.summary);
                }}
              >
                {s.share}
              </button>
            )}
          </div>
          {exportState.kind === 'ready' && (
            <p data-testid="export-summary">
              {exportState.summary}{' '}
              {s.fileInfo(exportState.file.name, megabytes.format(exportState.file.size / 1048576))}
            </p>
          )}
          {exportState.kind === 'ready' && exportState.done !== undefined && (
            <p role="status">{exportState.done}</p>
          )}
          {'error' in exportState && exportState.error !== undefined && (
            <p className={styles.warning} role="alert">
              {exportState.error}
            </p>
          )}
        </section>
        <section>
          <h3>{s.importTitle}</h3>
          <label className={styles.button} data-testid="import-label">
            {s.chooseFile}
            <input
              type="file"
              accept=".json,application/json"
              className={styles.fileInput}
              onChange={onFile}
              data-testid="import-file"
            />
          </label>
          {importState.kind === 'reading' && <p>{s.reading}</p>}
          {importState.kind === 'review' && (
            <div data-testid="import-review">
              <p>{s.exportedAt(dayOf(importState.meta.exportedAt), importState.meta.appVersion)}</p>
              <p>{importState.summary}</p>
              <p className={styles.warning}>{s.importWarning}</p>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() => {
                    confirmImport(importState.dump);
                  }}
                >
                  {s.confirmImport}
                </button>
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => {
                    setImportState({ kind: 'idle' });
                  }}
                >
                  {s.cancel}
                </button>
              </div>
            </div>
          )}
          {importState.kind === 'importing' && <p>{s.importing}</p>}
          {importState.kind === 'done' && <p role="status">{s.imported}</p>}
          {importState.kind === 'error' && (
            <p className={styles.warning} role="alert">
              {importState.message}
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
