import { useEffect, useState } from 'react';
import { unlockAudio, useAudioState } from '../../audio/audioContext';
import { playChime } from '../../audio/chime';
import { strings } from '../../content/strings.pl';
import { getDisplayMode } from '../../platform/display';
import { detectPlatform } from '../../platform/platform';
import { getStorageInfo, type StorageInfo } from '../../platform/storage';
import { usePwaStatus } from '../../pwa/pwaStatus';
import { useDbStatus } from '../../storage/repositoryContext';
import type { DbStatus } from '../../storage/types';
import styles from './ParentScreen.module.css';

const s = strings.parent;

/** Polish number format and unit from the locale data, e.g. "0,5 MB", "10 240,5 MB". */
const megabytes = new Intl.NumberFormat('pl-PL', {
  style: 'unit',
  unit: 'megabyte',
  maximumFractionDigits: 1,
});

function formatMegabytes(bytes: number | null): string {
  return bytes === null ? s.unknown : megabytes.format(bytes / 1024 / 1024);
}

function yesNoUnknown(value: boolean | null): string {
  if (value === null) return s.unknown;
  return value ? s.yes : s.no;
}

function describeDb(status: DbStatus): string {
  switch (status.kind) {
    case 'opening':
      return s.databaseStates.opening;
    case 'open':
      return s.databaseStates.open(status.version);
    case 'blocked':
      return s.databaseStates.blocked;
    case 'outdated':
      return s.databaseStates.outdated;
    case 'unavailable':
      return s.databaseStates.unavailable(status.error);
  }
}

interface ParentScreenProps {
  onClose: () => void;
}

/** Etap 1 placeholder of the parent panel: device diagnostics + install help + app update. */
export function ParentScreen({ onClose }: ParentScreenProps) {
  const pwa = usePwaStatus();
  const { checkForUpdate } = pwa;
  const audioState = useAudioState();
  const dbStatus = useDbStatus();
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const controlled =
    typeof navigator !== 'undefined' && navigator.serviceWorker?.controller != null;
  // Both are missing on non-secure origins (http://192.168…) and in iPadOS Lockdown Mode:
  // the app can never open offline there, so reopening it would not help.
  const offlineSupported = 'serviceWorker' in navigator && typeof caches !== 'undefined';
  let offlineStatus: string = s.offlineOff;
  if (!offlineSupported) offlineStatus = s.offlineUnsupported;
  else if (controlled || pwa.offlineReady) offlineStatus = s.offlineOn;
  const platform = detectPlatform();
  const displayMode = getDisplayMode();

  useEffect(() => {
    let alive = true;
    void getStorageInfo().then((info) => {
      if (alive) setStorage(info);
    });
    return () => {
      alive = false;
    };
  }, []);

  // An installed iOS app resumes from the background without a navigation, so the browser
  // never checks for a new service worker on its own: do it whenever the parent opens this panel.
  useEffect(() => {
    void checkForUpdate();
  }, [checkForUpdate]);

  // [label, value, data-testid of the value]
  const rows: Array<[string, string, string?]> = [
    [s.version, `${__APP_VERSION__} (${__BUILD_SHA__}, ${__BUILD_DATE__.slice(0, 10)})`],
    [s.platform, s.platformNames[platform]],
    [s.displayMode, s.displayModes[displayMode]],
    [s.offline, offlineStatus],
    [s.update, pwa.needRefresh ? s.updateAvailable : s.upToDate],
    [s.storage, yesNoUnknown(storage?.persisted ?? null)],
    [
      s.storageUsage,
      `${formatMegabytes(storage?.usageBytes ?? null)} / ${formatMegabytes(storage?.quotaBytes ?? null)}`,
    ],
    [s.database, describeDb(dbStatus), 'db-status'],
    [s.audio, s.audioStates[audioState]],
    [s.wakeLock, 'wakeLock' in navigator ? s.supported : s.notSupported],
    [s.screen, `${window.innerWidth} × ${window.innerHeight}`],
  ];

  return (
    <main className={styles.screen} data-testid="parent-screen">
      <header className={styles.header}>
        <h1>{s.title}</h1>
        <button type="button" className={styles.button} onClick={onClose}>
          {s.back}
        </button>
      </header>
      <div className={styles.columns}>
        <section>
          <h2>{s.diagnosticsTitle}</h2>
          <dl className={styles.list}>
            {rows.map(([label, value, testId]) => (
              <div key={label} className={styles.row}>
                <dt>{label}</dt>
                <dd data-testid={testId}>{value}</dd>
              </div>
            ))}
          </dl>
          {platform === 'ios' && displayMode === 'browser' && (
            <p className={styles.warning} role="note" data-testid="ios-browser-warning">
              {s.iosBrowserWarning}
            </p>
          )}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.button}
              onClick={() => {
                void unlockAudio().then(() => playChime());
              }}
            >
              {s.testSound}
            </button>
            {pwa.needRefresh ? (
              <button
                type="button"
                className={styles.primary}
                onClick={() => void pwa.applyUpdate()}
              >
                {s.installUpdate}
              </button>
            ) : (
              <button
                type="button"
                className={styles.button}
                onClick={() => void pwa.checkForUpdate()}
              >
                {s.checkUpdate}
              </button>
            )}
          </div>
        </section>
        <section>
          <h2>{s.installTitle}</h2>
          <ul className={styles.steps}>
            {s.installSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
