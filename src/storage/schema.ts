import type { DBSchema } from 'idb';
import type { ItemId, LocalDate, SessionId } from '../content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../engine/types';
import type { MetaRecord, RecordingKey, RecordingRecord, Settings } from './types';

/**
 * The database name: a constant that never follows appConfig or BASE_PATH (renaming the app must
 * not orphan the data), specific enough for an origin that several GitHub Pages projects share
 * (G17). Changing it loses every stored record.
 */
export const DB_NAME = 'czytam-z-sowka';

/** Key of an attempt (R3's AttemptLog has no id). Deterministic: a retried write overwrites. */
export type AttemptKey = [SessionId, number, 1 | 2];

/**
 * Schema version 1. FROZEN once released: never edit it. Version N+1 gets its own interface
 * written out in full (idb's store-name inference breaks with Omit<>), and AppDb points to it.
 */
export interface AppDbV1 extends DBSchema {
  progress: { key: ItemId; value: ItemProgress };
  attempts: {
    key: AttemptKey;
    value: AttemptLog;
    indexes: { byDate: LocalDate; bySession: SessionId };
  };
  sessions: { key: SessionId; value: SessionRecord; indexes: { byDate: LocalDate } };
  settings: { key: 'settings'; value: Settings };
  sessionState: { key: 'current'; value: SessionState };
  recordings: { key: RecordingKey; value: RecordingRecord };
  meta: { key: 'meta'; value: MetaRecord };
}

/** The newest schema: what the app reads and writes. */
export type AppDb = AppDbV1;
