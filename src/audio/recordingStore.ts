import type { RecordingKey, Repository } from '../storage/types';
import type { TakeAudio } from './recorder';

/** Which keys the parent recorded, as an external store for React (useSyncExternalStore). */
export interface RecordingStore {
  /** The same Set object until the keys change. Arrow-typed: passed unbound to React. */
  readonly getKeys: () => ReadonlySet<RecordingKey>;
  readonly subscribe: (listener: () => void) => () => void;
  /** Reads the keys from the repository again (after an import, at start). */
  refresh(): Promise<void>;
  save(key: RecordingKey, audio: TakeAudio, recordedAt: number): Promise<void>;
  remove(key: RecordingKey): Promise<void>;
}

/**
 * `onChange(key)` runs after every save or delete, so the player drops the decoded sound of the
 * old take (player.forget).
 */
export function createRecordingStore(
  repository: Pick<Repository, 'listRecordingKeys' | 'putRecording' | 'deleteRecording'>,
  onChange: (key: RecordingKey) => void,
): RecordingStore {
  let keys: ReadonlySet<RecordingKey> = new Set();
  const listeners = new Set<() => void>();

  function setKeys(next: ReadonlySet<RecordingKey>): void {
    if (next.size === keys.size && [...next].every((key) => keys.has(key))) return;
    keys = next;
    for (const listener of listeners) listener();
  }

  return {
    getKeys: () => keys,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async refresh() {
      setKeys(new Set(await repository.listRecordingKeys()));
    },
    async save(key, audio, recordedAt) {
      await repository.putRecording({ key, ...audio, recordedAt });
      onChange(key);
      setKeys(new Set([...keys, key]));
    },
    async remove(key) {
      await repository.deleteRecording(key);
      onChange(key);
      const next = new Set(keys);
      next.delete(key);
      setKeys(next);
    },
  };
}
