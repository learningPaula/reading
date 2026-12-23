import { appConfig } from '../config/app.config';
import type { PersonalPicture, PersonalWord } from '../content/personalWords';
import { isValidLocalDate } from '../engine/dates';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../engine/types';
import { base64ToBytes, bytesToBase64 } from './base64';
import {
  normalizeSettings,
  type RecordingKey,
  type RecordingRecord,
  type StoredDump,
} from './types';

/** Written into every backup: never changes, whatever the app is called. */
export const BACKUP_FORMAT = 'czytam-z-sowka-backup';
/**
 * One more whenever the data gets a new kind of item or of task: a version that does not know it would
 * load the file and then stop at every ▶, or at the task that waits in an interrupted session.
 * 2: small letters, 3: sentences, 4: writing (E9), 5: words of the parent (G30). Older files are always
 * read.
 */
export const BACKUP_FORMAT_VERSION = 5;

export interface BackupMeta {
  appVersion: string;
  /** ISO timestamp of the export. */
  exportedAt: string;
  /** Database schema the records follow. */
  schemaVersion: number;
}

interface RecordingJson {
  key: RecordingKey;
  mimeType: string;
  durationMs: number;
  recordedAt: number;
  base64: string;
}

/** A word with its photo as base64; a drawing of the app is only named. */
interface WordJson extends Omit<PersonalWord, 'picture'> {
  picture:
    | Extract<PersonalPicture, { kind: 'drawing' }>
    | { kind: 'photo'; mimeType: string; base64: string };
}

interface BackupJson extends BackupMeta {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  data: Omit<StoredDump, 'recordings' | 'personalWords'> & {
    recordings: RecordingJson[];
    personalWords: WordJson[];
  };
}

export type BackupError = 'notJson' | 'notBackup' | 'newerFormat' | 'newerSchema' | 'invalid';

export type ParsedBackup =
  { ok: true; dump: StoredDump; meta: BackupMeta } | { ok: false; error: BackupError };

/** The backup file: everything stored, recordings as base64 (decision 7: included by default). */
export function createBackupJson(dump: StoredDump, meta: BackupMeta): string {
  const file: BackupJson = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    ...meta,
    data: {
      ...dump,
      recordings: dump.recordings.map((r) => ({
        key: r.key,
        mimeType: r.mimeType,
        durationMs: r.durationMs,
        recordedAt: r.recordedAt,
        base64: bytesToBase64(r.bytes),
      })),
      personalWords: dump.personalWords.map(wordToJson),
    },
  };
  return JSON.stringify(file);
}

function wordToJson({ picture, ...word }: PersonalWord): WordJson {
  if (picture.kind === 'drawing') return { ...word, picture };
  const { bytes, kind, mimeType } = picture;
  return { ...word, picture: { kind, mimeType, base64: bytesToBase64(bytes) } };
}

function wordFromJson({ picture, ...word }: WordJson): PersonalWord {
  if (picture.kind === 'drawing') return { ...word, picture };
  const { base64, kind, mimeType } = picture;
  return { ...word, picture: { kind, mimeType, bytes: base64ToBytes(base64) } };
}

/** `czytam-z-kotkiem-kopia-2026-12-18.json` (local date of the export). */
export function backupFileName(date: string): string {
  return `${appConfig.fileName}-kopia-${date}.json`;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function arrayOf<T>(value: unknown, check: (item: Record<string, unknown>) => boolean): T[] | null {
  if (!Array.isArray(value)) return null;
  return value.every((item) => isObject(item) && check(item)) ? (value as T[]) : null;
}

/** The fields of a word that the tasks and the panel read; what it is made of, withPersonalWords() checks. */
function isWord({ id, text, parts, name, number, picture, createdAt }: Record<string, unknown>) {
  return (
    isString(id) &&
    isString(text) &&
    Array.isArray(parts) &&
    parts.every(isString) &&
    typeof name === 'boolean' &&
    (number === 'sg' || number === 'pl') &&
    isNumber(createdAt) &&
    isObject(picture) &&
    (picture.kind === 'drawing'
      ? isString(picture.hexcode)
      : picture.kind === 'photo' && isString(picture.mimeType) && isString(picture.base64))
  );
}

/**
 * Reads a backup file. Checks the format, the versions and every field the database uses as a
 * key or an index, so an import never fails half-way on a bad record; of an answer also what the
 * planner and the progress table compute with, so a bad file never replaces good data.
 */
export function parseBackupJson(text: string, currentSchemaVersion: number): ParsedBackup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'notJson' };
  }
  if (!isObject(json) || json.format !== BACKUP_FORMAT) return { ok: false, error: 'notBackup' };
  if (!isNumber(json.formatVersion) || json.formatVersion > BACKUP_FORMAT_VERSION) {
    return { ok: false, error: 'newerFormat' };
  }
  if (!isNumber(json.schemaVersion) || json.schemaVersion > currentSchemaVersion) {
    return { ok: false, error: 'newerSchema' };
  }
  const { data } = json;
  if (!isObject(data) || !isString(json.appVersion) || !isString(json.exportedAt)) {
    return { ok: false, error: 'invalid' };
  }
  const progress = arrayOf<ItemProgress>(data.progress, (p) => isString(p.id) && isNumber(p.box));
  const attempts = arrayOf<AttemptLog>(
    data.attempts,
    (a) =>
      isString(a.sessionId) &&
      isString(a.date) &&
      isValidLocalDate(a.date) &&
      isString(a.target) &&
      isString(a.chosen) &&
      Number.isInteger(a.taskIndex) &&
      (a.attemptNo === 1 || a.attemptNo === 2),
  );
  const sessions = arrayOf<SessionRecord>(data.sessions, (s) => isString(s.id) && isString(s.date));
  const recordingsJson = arrayOf<RecordingJson>(
    data.recordings,
    (r) =>
      isString(r.key) &&
      isString(r.mimeType) &&
      isNumber(r.durationMs) &&
      isNumber(r.recordedAt) &&
      isString(r.base64),
  );
  const wordsJson = arrayOf<WordJson>(data.personalWords ?? [], isWord);
  const sessionState = data.sessionState;
  if (
    progress === null ||
    attempts === null ||
    sessions === null ||
    recordingsJson === null ||
    wordsJson === null ||
    !isObject(data.settings) ||
    !(sessionState === null || isObject(sessionState))
  ) {
    return { ok: false, error: 'invalid' };
  }
  let recordings: RecordingRecord[];
  let personalWords: PersonalWord[];
  try {
    personalWords = wordsJson.map(wordFromJson);
    recordings = recordingsJson.map((r) => ({
      key: r.key,
      bytes: base64ToBytes(r.base64),
      mimeType: r.mimeType,
      durationMs: r.durationMs,
      recordedAt: r.recordedAt,
    }));
  } catch {
    return { ok: false, error: 'invalid' };
  }
  return {
    ok: true,
    meta: {
      appVersion: json.appVersion,
      exportedAt: json.exportedAt,
      schemaVersion: json.schemaVersion,
    },
    dump: {
      progress,
      attempts,
      sessions,
      settings: normalizeSettings(data.settings),
      sessionState: sessionState as SessionState | null,
      recordings,
      personalWords,
    },
  };
}

export interface BackupSummary {
  sessions: number;
  firstDate: string | null;
  lastDate: string | null;
  items: number;
  recordings: number;
  words: number;
}

/** What the parent sees before exporting or importing. */
export function backupSummary(dump: StoredDump): BackupSummary {
  const dates = dump.sessions.map((s) => s.date).sort();
  return {
    sessions: dump.sessions.length,
    firstDate: dates[0] ?? null,
    lastDate: dates.at(-1) ?? null,
    items: dump.progress.length,
    recordings: dump.recordings.length,
    words: dump.personalWords.length,
  };
}
