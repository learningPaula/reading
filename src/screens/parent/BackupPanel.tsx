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
import { SCHEMA_VERSION } from '../../storage/migrations';
import { RepositoryContext } from '../../storage/repositoryContext';
import { errorName, type StoredDump } from '../../storage/types';
import styles from './ParentScreen.module.css';

const s = strings.backup;

const megabytes = new Intl.NumberFormat('pl-PL', {
  style: 'unit',
  unit: 'megabyte',
  maximumFractionDigits: 1,
});

function summaryText(dump: StoredDump): string {
  const sum = backupSummary(dump);
  return s.summary(sum.sessions, sum.firstDate, sum.lastDate, sum.items, sum.recordings);
}

type ExportState =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'ready'; file: File; summary: string }
  | { kind: 'done'; message: string; file: File; summary: string }
  | { kind: 'error'; message: string };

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
  const [exportState, setExportState] = useState<ExportState>({ kind: 'idle' });
  const [importState, setImportState] = useState<ImportState>({ kind: 'idle' });

  function prepare() {
    if (!repository) {
      setExportState({ kind: 'error', message: s.errors.noDatabase });
      return;
    }
    setExportState({ kind: 'preparing' });
    repository.exportAll().then(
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
        setExportState({ kind: 'error', message: s.errors.failed(errorName(error)) });
      },
    );
  }

  function share(file: File, summary: string) {
    // A fresh tap: share() needs user activation, which the async export would have used up.
    shareOrDownload(file).then(
      (outcome) => {
        setExportState({ kind: 'done', message: s[outcome], file, summary });
      },
      (error: unknown) => {
        setExportState({ kind: 'error', message: s.errors.failed(errorName(error)) });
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
    repository
      .importAll(dump)
      .then(() => Promise.all([recordings.refresh(), applyStoredVolume(repository, player)]))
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
            {(exportState.kind === 'ready' || exportState.kind === 'done') && (
              <button
                type="button"
                className={styles.primary}
                onClick={() => {
                  share(exportState.file, exportState.summary);
                }}
              >
                {s.share}
              </button>
            )}
          </div>
          {(exportState.kind === 'ready' || exportState.kind === 'done') && (
            <p data-testid="export-summary">
              {exportState.summary}{' '}
              {s.fileInfo(exportState.file.name, megabytes.format(exportState.file.size / 1048576))}
            </p>
          )}
          {exportState.kind === 'done' && <p role="status">{exportState.message}</p>}
          {exportState.kind === 'error' && (
            <p className={styles.warning} role="alert">
              {exportState.message}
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
              <p>
                {s.exportedAt(
                  importState.meta.exportedAt.slice(0, 10),
                  importState.meta.appVersion,
                )}
              </p>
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
