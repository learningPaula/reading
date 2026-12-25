import type { PersonalWord } from '../content/personalWords';
import type { AudioKey, EpochMs, ItemId, LocalDate, WordId } from '../content/types';
import type {
  AttemptLog,
  EngineSettings,
  ItemProgress,
  ProgressMap,
  SessionRecord,
  SessionState,
} from '../engine/types';

/** The stored settings record: the engine's part plus app-only fields. */
export interface Settings extends EngineSettings {
  /** Kept only in this device's IndexedDB (G30): never in the repository, in logs or in URLs. */
  childName: string;
  showMap: boolean;
  /** Voice volume, 0..1. */
  volume: number;
}

export const DEFAULT_SETTINGS: Settings = {
  sessionLength: 'normal',
  knownLetters: [],
  letterCase: 'lower',
  tracing: true,
  oneSessionADay: false,
  extraSessionDate: null,
  childName: '',
  showMap: true,
  volume: 1,
};

/**
 * The stored record with today's defaults filled in, so a new optional settings field needs no
 * migration step (the settings record is the only one normalised on read).
 */
export function normalizeSettings(stored: Partial<Settings> | undefined): Settings {
  const all = { ...DEFAULT_SETTINGS, ...stored };
  // A damaged backup must not break the sound, the plan or the parent panel.
  return {
    ...all,
    childName: typeof all.childName === 'string' ? all.childName : '',
    showMap: all.showMap !== false,
    tracing: all.tracing !== false,
    oneSessionADay: all.oneSessionADay === true,
    extraSessionDate: typeof all.extraSessionDate === 'string' ? all.extraSessionDate : null,
    volume: Number.isFinite(all.volume) ? Math.max(0, Math.min(1, all.volume)) : 1,
    sessionLength: all.sessionLength === 'short' ? 'short' : 'normal',
    knownLetters: Array.isArray(all.knownLetters) ? all.knownLetters : [],
    letterCase: all.letterCase === 'upper' || all.letterCase === 'both' ? all.letterCase : 'lower',
  };
}

/** Content audio keys plus parent-only slots such as `rec:child_name` (G30). */
export type RecordingKey = AudioKey | `rec:${string}`;

/** A parent recording. Never a Blob: WebKit loses Blobs in IndexedDB (WebKit 235687, G16). */
export interface RecordingRecord {
  key: RecordingKey;
  bytes: ArrayBuffer;
  /** From MediaRecorder.mimeType or blob.type; never assumed. */
  mimeType: string;
  durationMs: number;
  recordedAt: EpochMs;
}

/** Written last by every upgrade: equals the database version once an upgrade has finished. */
export interface MetaRecord {
  schemaVersion: number;
  createdAt: EpochMs;
  migratedAt: EpochMs;
  /** Raised when the progress is reset or replaced by a backup; missing = 0. */
  generation?: number;
}

/** What the engine produced for one step of the app; written in ONE transaction. */
export interface Changeset {
  /**
   * `generation` of the snapshot these changes were made from. When the progress was reset or
   * replaced since (another window of the app), nothing is written: StorageReplacedError.
   */
  basedOn?: number;
  progress?: readonly ItemProgress[];
  attempts?: readonly AttemptLog[];
  session?: SessionRecord;
  /** Other sessions closed by the same step (an unfinished one that a new session replaces). */
  closedSessions?: readonly SessionRecord[];
  settings?: Settings;
  /** The running session, for resume after a reload (R3 SessionState); null deletes it. */
  sessionState?: SessionState | null;
}

/** What the engine needs to plan or resume a session, read in one transaction. */
export interface StoredSnapshot {
  /** Every introduced item, ordered by id. */
  progress: ItemProgress[];
  /** Attempts with date >= `from`, ordered by date, sessionId, taskIndex, attemptNo. */
  attempts: AttemptLog[];
  /** Every session (small, a few a day), ordered by id: the tenth of a day before its second. */
  sessions: SessionRecord[];
  settings: Settings;
  sessionState: SessionState | null;
  /** Which progress this is (Changeset.basedOn). */
  generation: number;
}

/** Everything stored, for the backup file (export) and to restore it (import). */
export interface StoredDump {
  progress: ItemProgress[];
  /** Every attempt, in the attempts store's read order. */
  attempts: AttemptLog[];
  sessions: SessionRecord[];
  settings: Settings;
  sessionState: SessionState | null;
  recordings: RecordingRecord[];
  /** Words the parent added (G30), in the order they were added. */
  personalWords: PersonalWord[];
}

export type DbStatus =
  | { kind: 'opening' }
  | { kind: 'open'; version: number }
  /** An older window of the app keeps the upgrade waiting. */
  | { kind: 'blocked' }
  /** A newer version of the app took over the database: reload at the next safe point. */
  | { kind: 'outdated' }
  /** `error` is the error's name, e.g. QuotaExceededError, StorageIncompleteError. */
  | { kind: 'unavailable'; error: string };

/** For React's useSyncExternalStore. Arrow-typed members, so they can be passed unbound. */
export interface DbStatusSource {
  /** Returns the same object until the status changes. */
  readonly getStatus: () => DbStatus;
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * The only way the app touches stored data. Reads return copies; writes copy what they get when
 * they are called. Calls run one after another in call order; every write is one transaction.
 * A write that fails rejects its promise, it never throws.
 */
export interface Repository extends DbStatusSource {
  /** Opens the database and runs pending migrations. Never rejects: the result is the status. */
  open(): Promise<DbStatus>;
  loadSnapshot(from: LocalDate): Promise<StoredSnapshot>;
  /**
   * Writes the whole changeset or nothing. Same keys again = same records (idempotent). Rejects
   * with a StorageReplacedError when the progress is no longer the one of `basedOn`.
   */
  commit(changes: Changeset): Promise<void>;
  getRecording(key: RecordingKey): Promise<RecordingRecord | undefined>;
  /** Rejects with a TypeError when `bytes` is not an ArrayBuffer (for example a Blob). */
  putRecording(record: RecordingRecord): Promise<void>;
  deleteRecording(key: RecordingKey): Promise<void>;
  listRecordingKeys(): Promise<RecordingKey[]>;
  /** Words the parent added (G30), in the order they were added. */
  listWords(): Promise<PersonalWord[]>;
  /** Rejects with a TypeError when the bytes of a photo are not an ArrayBuffer. */
  putWord(word: PersonalWord): Promise<void>;
  /** Removes the word and these recordings, all or nothing. Its progress stays, so it can come back. */
  deleteWord(id: WordId, recordings: readonly RecordingKey[]): Promise<void>;
  getMeta(): Promise<MetaRecord | undefined>;
  /** Clears progress, attempts, sessions and the running session; keeps settings, recordings and words. */
  resetProgress(): Promise<void>;
  /** Every record of every data store, read in one transaction (backup export). */
  exportAll(): Promise<StoredDump>;
  /**
   * Restores a backup in one transaction: progress, attempts, sessions, the running session and
   * settings are replaced; recordings and words are merged (an imported one replaces the stored one
   * with its key, the others stay). Rejects like putRecording for bytes that are not an ArrayBuffer.
   */
  importAll(dump: StoredDump): Promise<void>;
  close(): void;
}

/**
 * The progress was reset or replaced by a backup in another window while a session ran on the old
 * one: written now, its answers would mix the two. The session ends; the next one starts anew.
 */
export class StorageReplacedError extends Error {
  override readonly name = 'StorageReplacedError';
  constructor() {
    super('The progress was reset or replaced since it was read.');
  }
}

/** The engine's ProgressMap from the stored list. */
export function progressMapOf(progress: readonly ItemProgress[]): ProgressMap {
  const map: Partial<Record<ItemId, ItemProgress>> = {};
  for (const item of progress) map[item.id] = item;
  return map;
}

/** Realm-safe: in jsdom tests ArrayBuffer is jsdom's, so `instanceof` gives wrong answers. */
export function isArrayBuffer(value: unknown): value is ArrayBuffer {
  return Object.prototype.toString.call(value) === '[object ArrayBuffer]';
}

/** Every recording and photo is an ArrayBuffer. */
export function holdsBytes({ recordings, personalWords }: StoredDump): boolean {
  return recordings.every((r) => isArrayBuffer(r.bytes)) && personalWords.every(hasBytes);
}

export function hasBytes({ picture }: PersonalWord): boolean {
  return picture.kind !== 'photo' || isArrayBuffer(picture.bytes);
}

/** The order in which the parent added them. */
export function compareWords(a: PersonalWord, b: PersonalWord): number {
  return a.createdAt - b.createdAt || compareStrings(a.id, b.id);
}

/** The error's name (DOMException or Error). Storage never classifies errors with instanceof. */
export function errorName(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'name' in error) {
    const { name } = error;
    if (typeof name === 'string') return name;
  }
  return 'Error';
}

/** IndexedDB order of string keys (UTF-16 code units, like JavaScript's < on strings). */
export function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/** Read order of the attempts byDate index: date, then the key [sessionId, taskIndex, attemptNo]. */
export function compareAttempts(a: AttemptLog, b: AttemptLog): number {
  return (
    compareStrings(a.date, b.date) ||
    compareStrings(a.sessionId, b.sessionId) ||
    a.taskIndex - b.taskIndex ||
    a.attemptNo - b.attemptNo
  );
}
