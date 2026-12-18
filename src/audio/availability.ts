import type { AudioKey } from '../content/types';
import type { AudioAvailability } from '../engine/types';
import type { RecordingKey } from '../storage/types';

/**
 * The engine's view of what can be played now (13.7): a parent recording always counts; a
 * generated file counts only where a recording is not required (`isRecorded`).
 */
export function createAudioAvailability(
  bundled: ReadonlySet<AudioKey>,
  recorded: ReadonlySet<RecordingKey>,
): AudioAvailability {
  return {
    isRecorded: (key) => recorded.has(key),
    has: (key) => recorded.has(key) || bundled.has(key),
  };
}
