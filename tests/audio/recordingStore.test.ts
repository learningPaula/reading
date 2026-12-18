// @vitest-environment node
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { createRecordingStore } from '../../src/audio/recordingStore';
import { createMemoryRepository } from '../../src/storage/memoryRepository';

const audio = { bytes: new ArrayBuffer(8), mimeType: 'audio/wav', durationMs: 500 };

describe('createRecordingStore', () => {
  it('tracks saved and deleted keys, notifying and calling onChange', async () => {
    const repository = createMemoryRepository();
    const onChange = vi.fn();
    const store = createRecordingStore(repository, onChange);
    const listener = vi.fn();
    store.subscribe(listener);

    await store.save('ph:a', audio, 1);
    expect([...store.getKeys()]).toEqual(['ph:a']);
    expect(onChange).toHaveBeenCalledWith('ph:a');
    expect(await repository.getRecording('ph:a')).toMatchObject({
      mimeType: 'audio/wav',
      recordedAt: 1,
    });

    await store.remove('ph:a');
    expect(store.getKeys().size).toBe(0);
    expect(await repository.getRecording('ph:a')).toBeUndefined();
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps the same set while nothing changes', async () => {
    const repository = createMemoryRepository();
    await repository.putRecording({ key: 'syl:ma', ...audio, recordedAt: 1 });
    const store = createRecordingStore(repository, () => undefined);
    await store.refresh();
    const first = store.getKeys();
    await store.refresh();
    expect(store.getKeys()).toBe(first);
    expect([...first]).toEqual(['syl:ma']);
  });
});
