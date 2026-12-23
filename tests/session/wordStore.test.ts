// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createRecordingStore } from '../../src/audio/recordingStore';
import { CONTENT_INDEX, createAppRunnerDeps } from '../../src/session/runnerDeps';
import { openSession, todaySession } from '../../src/session/runner';
import { createWordStore } from '../../src/session/wordStore';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import type { RecordingKey } from '../../src/storage/types';
import { DRAWING, own } from '../personalWords.helper';
import { recordingRecord } from '../storage/fixtures';

const ZOSIA = own('ZOSIA', { createdAt: 1 });
const BRUNO = own('BRUNO', { createdAt: 2 });

async function setup(recorded: readonly RecordingKey[] = []) {
  const repository = createMemoryRepository();
  for (const key of recorded) await repository.putRecording({ ...recordingRecord([1]), key });
  const forget = vi.fn();
  const recordings = createRecordingStore(repository, forget);
  await recordings.refresh();
  const words = createWordStore(repository, CONTENT_INDEX, recordings);
  return { repository, recordings, words, forget };
}

describe('the words of the parent (G30)', () => {
  it('without words the content is the program itself', async () => {
    const { words } = await setup();
    await words.load();
    expect(words.getWords()).toEqual([]);
    expect(words.getIndex()).toBe(CONTENT_INDEX);
  });

  it('reads them once; after a failure the next try reads again', async () => {
    const { repository, words } = await setup();
    await repository.putWord(ZOSIA);
    const list = vi.spyOn(repository, 'listWords').mockRejectedValueOnce(new Error('no database'));
    await expect(words.load()).rejects.toThrow('no database');
    await Promise.all([words.load(), words.load()]);
    await words.load();
    expect(list).toHaveBeenCalledTimes(2);
    expect(words.getIndex().words.get(ZOSIA.id)).toMatchObject({ text: 'ZOSIA' });
    const index = words.getIndex();
    expect(words.getIndex()).toBe(index);
  });

  it('a saved word is stored, joins the content, and tells everyone who listens', async () => {
    const { repository, words } = await setup();
    await words.load();
    const listener = vi.fn();
    const stop = words.subscribe(listener);
    await words.save(BRUNO);
    await words.save(ZOSIA);
    expect(words.getWords().map(({ text }) => text)).toEqual(['ZOSIA', 'BRUNO']);
    expect(words.getIndex().tiles.has('syl:bru')).toBe(true);
    await words.save({ ...ZOSIA, picture: DRAWING });
    expect(words.getWords()).toHaveLength(2);
    expect(words.getIndex().words.get(ZOSIA.id)?.image).toBe('1F436');
    expect(await repository.listWords()).toEqual(words.getWords());
    expect(listener).toHaveBeenCalledTimes(3);
    stop();
    await words.save(BRUNO);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('a word that cannot be stored changes nothing', async () => {
    const { repository, words } = await setup();
    vi.spyOn(repository, 'putWord').mockRejectedValue(new DOMException('', 'QuotaExceededError'));
    await expect(words.save(ZOSIA)).rejects.toMatchObject({ name: 'QuotaExceededError' });
    expect(words.getWords()).toEqual([]);
  });

  it('takes along the recordings that only this word had, also of an earlier division', async () => {
    const kept: RecordingKey[] = ['ph:m', 'rec:child_name', 'syl:no', 'syl:ma'];
    const { repository, recordings, words, forget } = await setup([
      ...kept,
      BRUNO.id,
      ZOSIA.id,
      'syl:bru',
      'syl:brun',
    ]);
    await words.save(ZOSIA);
    await words.save(BRUNO);
    await words.remove(BRUNO);
    expect(words.getWords()).toEqual([ZOSIA]);
    expect(words.getIndex().words.has(BRUNO.id)).toBe(false);
    const left = [...kept, ZOSIA.id].sort();
    expect([...recordings.getKeys()].sort()).toEqual(left);
    expect([...(await repository.listRecordingKeys())].sort()).toEqual(left);
    expect(forget.mock.calls.flat().sort()).toEqual(['syl:bru', 'syl:brun', BRUNO.id].sort());
  });

  it('a syllable that another word needs keeps its recording', async () => {
    const { recordings, words } = await setup(['syl:bru']);
    await words.save(BRUNO);
    await words.save(own('BRUTUS', { parts: ['BRU', 'TUS'], createdAt: 3 }));
    await words.remove(BRUNO);
    expect([...recordings.getKeys()]).toEqual(['syl:bru']);
  });
});

describe('the runner of the app', () => {
  it('▶ waits for the words: without them a session with one would not be resumed', async () => {
    const { repository, recordings, words } = await setup();
    await repository.putWord(ZOSIA);
    const deps = createAppRunnerDeps(repository, recordings, words);
    expect(deps.ctx.index).toBe(CONTENT_INDEX);
    const which = todaySession(deps);
    await openSession(deps);
    expect(deps.ctx.index.words.has(ZOSIA.id)).toBe(true);
    expect(await which).toBe('regular');
  });

  it('an unreadable database stops ▶, as it does without words', async () => {
    const { repository, recordings, words } = await setup();
    vi.spyOn(repository, 'listWords').mockRejectedValue(new Error('no database'));
    await expect(openSession(createAppRunnerDeps(repository, recordings, words))).rejects.toThrow(
      'no database',
    );
  });
});
