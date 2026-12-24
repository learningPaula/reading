import { createContext, useContext, useSyncExternalStore } from 'react';
import type { RecordingStore } from '../audio/recordingStore';
import { indexContent } from '../content/index';
import { withPersonalWords, type PersonalWord } from '../content/personalWords';
import type { ContentIndex, WordId } from '../content/types';
import { compareWords, type Repository } from '../storage/types';

/**
 * The words the parent added (G30) and the content with them: for the sessions, and an external store for
 * React (useSyncExternalStore).
 */
export interface WordStore {
  /** The same array until the words change, in the order they were added. Arrow-typed: passed unbound. */
  readonly getWords: () => readonly PersonalWord[];
  /** The program and these words; the same object until they change. */
  readonly getIndex: () => ContentIndex;
  readonly subscribe: (listener: () => void) => () => void;
  /** Reads the words, once; no session begins before. After a failure the next call tries again. */
  load(): Promise<void>;
  /** Reads them again, e.g. after an import. */
  refresh(): Promise<void>;
  save(word: PersonalWord): Promise<void>;
  /** Deletes the word with its picture, and the recordings that only this word had. */
  remove(word: PersonalWord): Promise<void>;
}

export function createWordStore(
  repository: Pick<Repository, 'listWords' | 'putWord' | 'deleteWord'>,
  program: ContentIndex,
  recordings: Pick<RecordingStore, 'getKeys' | 'dropped'>,
): WordStore {
  let words: readonly PersonalWord[] = [];
  let index = program;
  let loaded: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const indexWith = (list: readonly PersonalWord[]): ContentIndex => {
    const content = withPersonalWords(program.content, list);
    return content === program.content ? program : indexContent(content);
  };
  const setWords = (next: readonly PersonalWord[]): void => {
    words = next;
    index = indexWith(next);
    for (const listener of listeners) listener();
  };
  const refresh = async (): Promise<void> => {
    setWords(await repository.listWords());
  };
  /** One change after another: what a deletion takes along depends on the words that stay. */
  let last: Promise<void> = Promise.resolve();
  const inTurn = (change: () => Promise<void>): Promise<void> => {
    const turn = last.then(change);
    last = turn.catch(() => undefined);
    return turn;
  };

  return {
    getWords: () => words,
    getIndex: () => index,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load() {
      loaded ??= refresh().catch((error: unknown) => {
        loaded = null;
        throw error;
      });
      return loaded;
    },
    refresh,
    save: (word) =>
      inTurn(async () => {
        await repository.putWord(word);
        setWords([...words.filter(({ id }) => id !== word.id), word].sort(compareWords));
      }),
    remove: ({ id }) =>
      inTurn(async () => {
        const others = () => words.filter((word) => word.id !== id);
        const { tiles } = indexWith(others());
        // a syllable of an earlier division too: no list shows its recording any more
        const orphans = [...recordings.getKeys()].filter(
          (key) => key === id || (key.startsWith('syl:') && !tiles.has(key as `syl:${string}`)),
        );
        await repository.deleteWord(id, orphans);
        recordings.dropped(orphans);
        setWords(others());
      }),
  };
}

/** Null in tests of screens without words of the parent. */
export const WordStoreContext = createContext<WordStore | null>(null);

export function useWordStore(): WordStore {
  const store = useContext(WordStoreContext);
  if (!store) throw new Error('WordStoreContext is missing');
  return store;
}

const nothing = () => () => undefined;

/** A word of the parent; null for a word of the program. */
export function usePersonalWord(id: WordId): PersonalWord | null {
  const store = useContext(WordStoreContext);
  return useSyncExternalStore(
    store?.subscribe ?? nothing,
    () => store?.getWords().find((word) => word.id === id) ?? null,
  );
}
