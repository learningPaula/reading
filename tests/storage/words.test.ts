// @vitest-environment node
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PersonalWord } from '../../src/content/personalWords';
import { createIdbRepository } from '../../src/storage/idbRepository';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import type { RecordingKey, Repository } from '../../src/storage/types';
import { bytesOf, NOW, progressRecord, recordingRecord, wordRecord } from './fixtures';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

const factories: [string, () => Repository][] = [
  ['IndexedDB', () => createIdbRepository({ name: 'words-test', now: () => NOW })],
  ['memory', () => createMemoryRepository()],
];

const photoOf = (word: PersonalWord | undefined): number[] | null =>
  word?.picture.kind === 'photo' ? bytesOf(word.picture.bytes) : null;

describe.each(factories)('%s repository: words of the parent (G30)', (_name, create) => {
  it('lists them in the order they were added; the same word again replaces the old one', async () => {
    const repo = create();
    expect(await repo.listWords()).toEqual([]);
    await repo.putWord({ ...wordRecord('ZOSIA', [1, 2, 255]), createdAt: 1 });
    await repo.putWord({ ...wordRecord('AZOR'), createdAt: 3 });
    await repo.putWord({ ...wordRecord('BABUNIA'), createdAt: 2 });
    const words = await repo.listWords();
    expect(words.map(({ text }) => text)).toEqual(['ZOSIA', 'BABUNIA', 'AZOR']);
    expect(photoOf(words[0])).toEqual([1, 2, 255]);
    expect(words[2]).toEqual({ ...wordRecord('AZOR'), createdAt: 3 });
    await repo.putWord({ ...wordRecord('ZOSIA'), createdAt: 1 });
    expect(photoOf((await repo.listWords())[0])).toBeNull();
    expect(await repo.listWords()).toHaveLength(3);
    repo.close();
  });

  it('stores what it got when it was called', async () => {
    const repo = create();
    const word = wordRecord('ZOSIA');
    const saving = repo.putWord(word);
    word.name = true;
    await saving;
    expect((await repo.listWords())[0]?.name).toBe(false);
    repo.close();
  });

  it('refuses a photo that is not an ArrayBuffer (WebKit loses Blobs)', async () => {
    const repo = create();
    const picture = {
      kind: 'photo' as const,
      bytes: new Uint8Array([1]) as unknown as ArrayBuffer,
      mimeType: 'image/jpeg',
    };
    await expect(repo.putWord({ ...wordRecord('ZOSIA'), picture })).rejects.toThrow(TypeError);
    expect(await repo.listWords()).toEqual([]);
    repo.close();
  });

  it('deletes a word with the recordings that nothing else needs; its progress stays', async () => {
    const repo = create();
    const zosia = wordRecord('ZOSIA', [1]);
    await repo.putWord(zosia);
    await repo.putWord(wordRecord('KASIA'));
    for (const key of [zosia.id, 'syl:sia', 'ph:m'] satisfies RecordingKey[]) {
      await repo.putRecording({ ...recordingRecord([7]), key });
    }
    await repo.commit({ progress: [progressRecord(zosia.id)] });
    await repo.deleteWord(zosia.id, [zosia.id]);
    expect((await repo.listWords()).map(({ text }) => text)).toEqual(['KASIA']);
    expect(await repo.listRecordingKeys()).toEqual(['ph:m', 'syl:sia']);
    expect((await repo.loadSnapshot('2026-01-01')).progress.map(({ id }) => id)).toEqual([
      zosia.id,
    ]);
    repo.close();
  });

  it('a reset of the progress keeps them, as it keeps the recordings', async () => {
    const repo = create();
    await repo.putWord(wordRecord('ZOSIA'));
    await repo.resetProgress();
    expect(await repo.listWords()).toHaveLength(1);
    repo.close();
  });
});
