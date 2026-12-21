import { createContext, useContext } from 'react';
import type { AudioPlayer } from '../../audio/player';
import type { PhraseKey } from '../../content/types';
import type {
  AttemptLog,
  ContentIndex,
  LocalDate,
  SessionId,
  TaskResult,
} from '../../engine/types';
import type { MascotMood } from '../../ui/Mascot';

/** What every task screen of the running session needs (provided by SessionScreen). */
export interface SessionUi {
  player: AudioPlayer;
  index: ContentIndex;
  sessionId: SessionId;
  date: LocalDate;
  now: () => number;
  /** The mascot's reaction. */
  setMood: (mood: MascotMood) => void;
  /** Called on every right answer: a praise phrase every second time (G28), else null. */
  nextPraise: () => PhraseKey | null;
  /** Increments when the prompt must be repeated (🔊, back from the pause screen). */
  replay: number;
  /** The pause screen is up (G25): no sound, no idle time, no drag until the child's tap. */
  paused: boolean;
  /** Errors made in this task before the session was interrupted. */
  priorAttempts: readonly AttemptLog[];
  /** A hint was already given in this task before the session was interrupted. */
  priorHint: boolean;
  /** Stores an error at once: interrupting the task does not erase it. */
  saveAttempt: (attempt: AttemptLog) => void;
  /** Stores at once that this task got a hint. */
  saveHint: () => void;
  /** Stores the finished answer at once, before its feedback plays. */
  saveAnswer: (result: TaskResult) => void;
  /** Nobody answers for a long time: shows the pause screen and lets the tablet sleep. */
  rest: () => void;
}

export const SessionUiContext = createContext<SessionUi | null>(null);

export function useSessionUi(): SessionUi {
  const ui = useContext(SessionUiContext);
  if (!ui) throw new Error('SessionUiContext is missing');
  return ui;
}
