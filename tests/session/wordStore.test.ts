// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createRecordingStore } from '../../src/audio/recordingStore';
import type { PersonalWord } from '../../src/content/personalWords';
import { progressRecords } from '../../src/engine/leitner';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { itemAudioKey } from '../../src/engine/prompts';
import { CONTENT_INDEX, createAppRunnerDeps } from '../../src/session/runnerDeps';
import { openSession, todaySession } from '../../src/session/runner';
import { createWordStore, type WordStore } from '../../src/session/wordStore';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import type { RecordingKey } from '../../src/storage/types';
import { DRAWING, own } from '../personalWords.helper';
import { SIMULATION_START, knownBefore } from '../simulation/simulate';
import { recordingRecord } from '../storage/fixtures';
import { answerLikeScreen } from './answerTask.helper';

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

  it('so does one that another word only says the same (RZYN and ŻYN)', async () => {
    const [kasia, grazyna] = [
      own('KATARZYNKA', { createdAt: 1 }),
      own('GRAŻYNKA', { createdAt: 2 }),
    ];
    const { recordings, words } = await setup(['syl:rzyn', 'syl:żyn', 'syl:gra']);
    await words.save(kasia);
    await words.save(grazyna);
    await words.remove(kasia);
    expect([...recordings.getKeys()].sort()).toEqual(['syl:gra', 'syl:żyn']);
    const index = words.getIndex();
    const parts = index.words.get(grazyna.id)?.parts ?? [];
    expect(parts.map((part) => itemAudioKey(part, index))).toEqual([
      'syl:gra',
      'syl:żyn',
      'syl:ka',
    ]);
  });

  describe('changes one right after the other', () => {
    const BRUNA = own('BRUNA', { createdAt: 3 });
    const texts = (list: readonly PersonalWord[]) => list.map(({ text }) => text);

    it('two deletions leave neither the words nor the syllable that they shared', async () => {
      const { repository, recordings, words } = await setup([BRUNO.id, BRUNA.id, 'syl:bru']);
      for (const word of [ZOSIA, BRUNO, BRUNA]) await words.save(word);
      await Promise.all([words.remove(BRUNO), words.remove(BRUNA)]);
      expect(texts(words.getWords())).toEqual(['ZOSIA']);
      expect(texts(await repository.listWords())).toEqual(['ZOSIA']);
      expect([...recordings.getKeys()]).toEqual([]);
    });

    it('a word saved just before a deletion stays on the list', async () => {
      const { repository, words } = await setup();
      for (const word of [ZOSIA, BRUNO]) await words.save(word);
      await Promise.all([words.save(BRUNA), words.remove(BRUNO)]);
      expect(texts(words.getWords())).toEqual(['ZOSIA', 'BRUNA']);
      expect(texts(await repository.listWords())).toEqual(['ZOSIA', 'BRUNA']);
    });

    it('one that fails does not stop the next', async () => {
      const { repository, words } = await setup();
      await words.save(BRUNO);
      vi.spyOn(repository, 'putWord').mockRejectedValueOnce(new Error('full'));
      const [saved, removed] = await Promise.allSettled([words.save(ZOSIA), words.remove(BRUNO)]);
      expect([saved.status, removed.status]).toEqual(['rejected', 'fulfilled']);
      expect(words.getWords()).toEqual([]);
    });
  });
});

describe('the runner of the app', () => {
  it('▶ waits for the words: a session interrupted at one of them goes on with it', async () => {
    const phonemes = CONTENT_INDEX.content.letters.map(({ id }) => itemAudioKey(id, CONTENT_INDEX));
    const { repository, recordings, words } = await setup([
      ...(phonemes as RecordingKey[]),
      ZOSIA.id,
      'syl:sia',
    ]);
    await repository.putWord(ZOSIA);
    const progress = progressRecords(knownBefore('7d', DEFAULT_ENGINE_PARAMS));
    await repository.commit({ progress });
    const depsWith = (store: WordStore) => ({
      ...createAppRunnerDeps(repository, recordings, store),
      today: () => SIMULATION_START,
    });
    const session = await openSession(depsWith(words));
    if (session === null) throw new Error('no session');
    let at = 0;
    let step = await session.next(at);
    while (step.kind === 'task' && step.task.target !== ZOSIA.id) {
      at += 4000;
      await session.answer(answerLikeScreen(step.task, session.id, SIMULATION_START, at));
      step = await session.next(at);
    }
    expect(step).toMatchObject({ kind: 'task', task: { exercise: 'E6_BUILD_WORD' } });

    // the app starts again, and everything else is read before the words
    const list = repository.listWords.bind(repository);
    repository.listWords = async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return list();
    };
    const deps = depsWith(createWordStore(repository, CONTENT_INDEX, recordings));
    expect(await todaySession(deps)).toBe('resume');
    const again = await openSession(deps);
    expect(again?.id).toBe(session.id);
    expect(await again?.next(at)).toEqual(step);
  });

  it('an unreadable database stops ▶, as it does without words', async () => {
    const { repository, recordings, words } = await setup();
    vi.spyOn(repository, 'listWords').mockRejectedValue(new Error('no database'));
    await expect(openSession(createAppRunnerDeps(repository, recordings, words))).rejects.toThrow(
      'no database',
    );
  });
});
