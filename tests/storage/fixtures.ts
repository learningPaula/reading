import { personalWordId, type PersonalWord } from '../../src/content/personalWords';
import { splitWord } from '../../src/content/syllables';
import type { Box, ItemId, LocalDate } from '../../src/content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../../src/engine/types';
import type { RecordingRecord, Settings } from '../../src/storage/types';

/** Fixed clock for every storage test: 2026-12-10 08:00 UTC. */
export const NOW = Date.UTC(2026, 11, 10, 8, 0, 0);
export const DAY_MS = 86_400_000;

export function progressRecord(id: ItemId, box: Box = 1): ItemProgress {
  return {
    id,
    kind: id.startsWith('syl:') ? 'syllable' : 'letter',
    box,
    dueDate: '2026-12-11',
    introducedAt: '2026-12-01',
    introducedBy: 'engine',
    correctDays: ['2026-12-01', '2026-12-03'],
    recent: [
      { date: '2026-12-01', correct: true },
      { date: '2026-12-03', correct: false },
    ],
    gradedCount: 2,
    day: { date: '2026-12-03', startBox: 1, graded: 1, rose: false, dropped: false },
    masteredAt: null,
  };
}

export function attemptRecord(
  date: LocalDate,
  sessionId: string,
  taskIndex: number,
  attemptNo: 1 | 2 = 1,
): AttemptLog {
  return {
    at: Date.parse(`${date}T08:00:00Z`) + taskIndex * 25_000,
    date,
    sessionId,
    taskIndex,
    exercise: 'E2_FIND_LETTER',
    target: 'letter:m',
    expected: null,
    chosen: attemptNo === 1 ? 'letter:a' : 'letter:m',
    options: ['letter:m', 'letter:a'],
    correct: attemptNo === 2,
    attemptNo,
    hintUsed: false,
    responseMs: 1800,
    scheduled: true,
  };
}

export function sessionRecord(id: string, date: LocalDate): SessionRecord {
  return {
    id,
    date,
    kind: 'regular',
    length: 'normal',
    startedAt: Date.parse(`${date}T08:00:00Z`),
    endedAt: null,
    endReason: null,
    tasks: 3,
    graded: 2,
    correct: 1,
    newStep: 'step:m',
    continuedStep: null,
    introduced: ['letter:m'],
    e0: { total: 1, correct: 1 },
    checkpoint: null,
    mastered: [],
  };
}

/** A running session as the engine keeps it (plain JSON, R3 SessionState). */
export function sessionStateRecord(id: string, date: LocalDate): SessionState {
  return {
    version: 1,
    id,
    kind: 'regular',
    date,
    length: 'normal',
    startedAt: Date.parse(`${date}T08:00:00Z`),
    activeMs: 0,
    rngState: 123456789,
    progress: { 'letter:m': progressRecord('letter:m') },
    attempts: [attemptRecord(date, id, 0)],
    sessions: [],
    scheduledAtStart: ['letter:m'],
    tasks: [],
    errors: { 'letter:m': 1 },
    removed: [],
    requeue: [],
    masteredInSession: [],
    forceEasy: false,
    warmupTarget: 3,
    checkpoint: null,
    block: null,
    lateStartPending: false,
    end: null,
  };
}

export const settingsRecord: Settings = {
  sessionLength: 'short',
  knownLetters: ['letter:a'],
  letterCase: 'both',
  oneSessionADay: true,
  extraSessionDate: '2026-12-10',
  childName: '',
  showMap: false,
  tracing: false,
  volume: 0.5,
};

export function recordingRecord(bytes: number[]): RecordingRecord {
  return {
    key: 'ph:m',
    bytes: new Uint8Array(bytes).buffer,
    mimeType: 'audio/mp4',
    durationMs: 900,
    recordedAt: NOW,
  };
}

/** A word the parent added (G30): with a photo of these bytes, or with a drawing of the app. */
export function wordRecord(text: string, photo?: number[]): PersonalWord {
  return {
    id: personalWordId(text),
    text,
    parts: splitWord(text),
    name: photo !== undefined,
    number: 'sg',
    picture:
      photo === undefined
        ? { kind: 'drawing', hexcode: '1F436' }
        : { kind: 'photo', bytes: new Uint8Array(photo).buffer, mimeType: 'image/jpeg' },
    createdAt: NOW,
  };
}

/** Bytes of a stored ArrayBuffer as numbers (realm-safe: no instanceof). */
export function bytesOf(buffer: ArrayBuffer | undefined): number[] {
  return Array.from(new Uint8Array(buffer ?? new ArrayBuffer(0)));
}
