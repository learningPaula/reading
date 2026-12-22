import { describe, expect, it, vi } from 'vitest';
import { createAudioPlayer, PLAY_END_GRACE_MS, type AudioPlayerDeps } from '../../src/audio/player';
import type { AudioKey } from '../../src/content/types';
import { bytes, FakeContext, flush, type FakeBuffer } from './fakeAudio';

function setup(
  options: { recordings?: Record<string, string>; files?: Record<string, string> } = {},
) {
  const context = new FakeContext();
  const recordings = new Map(Object.entries(options.recordings ?? {}));
  const files = new Map(Object.entries(options.files ?? {}));
  const deps: AudioPlayerDeps = {
    getContext: () => context.asContext(),
    isBundled: (key) => files.has(key),
    fetchFile: vi.fn((path: string) => {
      const key = [...files.keys()].find((k) => path.endsWith(`/${k.split(':')[1] ?? ''}.mp3`));
      const text = key === undefined ? undefined : files.get(key);
      return text === undefined ? Promise.reject(new Error('404')) : Promise.resolve(bytes(text));
    }),
    getRecording: vi.fn((key: string) => {
      const text = recordings.get(key);
      return Promise.resolve(text === undefined ? undefined : { bytes: bytes(text) });
    }),
    wait: vi.fn(() => Promise.resolve()),
  };
  const player = createAudioPlayer(deps);
  const lastSource = () => context.sources.at(-1);
  const label = () => (lastSource()?.buffer as FakeBuffer | null)?.label;
  return { context, deps, player, recordings, files, lastSource, label };
}

describe('createAudioPlayer: sources', () => {
  it('prefers the parent recording over the generated file', async () => {
    const t = setup({ recordings: { 'syl:ma': 'rec-ma' }, files: { 'syl:ma': 'file-ma' } });
    const done = t.player.play('syl:ma');
    await flush();
    expect(t.label()).toBe('rec-ma');
    t.lastSource()?.end();
    await expect(done).resolves.toBe('ended');
    expect(t.deps.fetchFile).not.toHaveBeenCalled();
  });

  it('falls back to the generated file, fetched by its path', async () => {
    const t = setup({ files: { 'syl:ma': 'file-ma' } });
    void t.player.play('syl:ma');
    await flush();
    expect(t.deps.fetchFile).toHaveBeenCalledWith('audio/syllables/ma.mp3');
    expect(t.label()).toBe('file-ma');
  });

  it('falls back to the file when the recording does not decode', async () => {
    const t = setup({ recordings: { 'syl:ma': '\xffbad' }, files: { 'syl:ma': 'file-ma' } });
    void t.player.play('syl:ma');
    await flush();
    expect(t.label()).toBe('file-ma');
  });

  it('never plays a phoneme from a file and logs what is missing', async () => {
    const t = setup();
    const listener = vi.fn();
    t.player.subscribeMissing(listener);
    await expect(t.player.play('ph:m')).resolves.toBe('missing');
    expect(t.deps.fetchFile).not.toHaveBeenCalled();
    expect([...t.player.missingKeys()]).toEqual(['ph:m']);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('plays a phrase or a word without asking the database, which may not answer', async () => {
    const t = setup({ files: { 'phr:popros_rodzica': 'help', 'word:kot': 'kot' } });
    t.deps.getRecording = vi.fn(() => new Promise<undefined>(() => undefined));
    const player = createAudioPlayer(t.deps);
    void player.play('phr:popros_rodzica');
    await flush();
    expect(t.label()).toBe('help');
    void player.play('word:kot');
    await flush();
    expect(t.label()).toBe('kot');
    expect(t.deps.getRecording).not.toHaveBeenCalled();
  });

  it('is unavailable without a context', async () => {
    const t = setup();
    const player = createAudioPlayer({ ...t.deps, getContext: () => null });
    await expect(player.play('syl:ma')).resolves.toBe('unavailable');
    await expect(player.playSequence(['syl:ma'])).resolves.toBe('unavailable');
  });

  it('resumes a suspended context', async () => {
    const t = setup({ files: { 'syl:ma': 'x' } });
    t.context.state = 'suspended';
    void t.player.play('syl:ma');
    expect(t.context.state).toBe('running');
    await flush();
  });
});

describe('createAudioPlayer: cache', () => {
  it('decodes a key once and again after forget', async () => {
    const t = setup({ recordings: { 'ph:a': 'a1' } });
    void t.player.play('ph:a');
    await flush();
    void t.player.play('ph:a');
    await flush();
    expect(t.context.decoded).toHaveLength(1);
    t.recordings.set('ph:a', 'a2');
    t.player.forget('ph:a');
    void t.player.play('ph:a');
    await flush();
    expect(t.label()).toBe('a2');
  });

  it('retries a key that failed, and clears it from the missing log', async () => {
    const t = setup();
    await t.player.play('ph:a');
    t.recordings.set('ph:a', 'a');
    void t.player.play('ph:a');
    await flush();
    expect(t.label()).toBe('a');
    expect(t.player.missingKeys().size).toBe(0);
  });

  it('keeps the stored bytes intact (decodes a copy)', async () => {
    const stored = { bytes: bytes('abc') };
    const t = setup();
    const player = createAudioPlayer({ ...t.deps, getRecording: () => Promise.resolve(stored) });
    await player.preload(['ph:a']);
    expect(stored.bytes.byteLength).toBe(3);
  });
});

describe('createAudioPlayer: one sound at a time', () => {
  it('a new play stops the previous one', async () => {
    const t = setup({ files: { 'syl:ma': 'ma', 'syl:lo': 'lo' } });
    const first = t.player.play('syl:ma');
    await flush();
    const firstSource = t.lastSource();
    const second = t.player.play('syl:lo');
    await expect(first).resolves.toBe('stopped');
    expect(firstSource?.stopped).toBe(true);
    await flush();
    t.lastSource()?.end();
    await expect(second).resolves.toBe('ended');
  });

  it('stopAll stops a sound that is still loading', async () => {
    const t = setup({ files: { 'syl:ma': 'ma' } });
    const done = t.player.play('syl:ma');
    t.player.stopAll();
    await expect(done).resolves.toBe('stopped');
    expect(t.context.sources).toHaveLength(0);
  });
});

describe('createAudioPlayer: sequences', () => {
  it('plays keys in order with the gap between them and skips missing ones', async () => {
    const t = setup({ files: { 'phr:gdzie_jest': 'gdzie' }, recordings: { 'ph:m': 'm' } });
    const keys: AudioKey[] = ['phr:gdzie_jest', 'ph:x', 'ph:m'];
    const done = t.player.playSequence(keys, 200);
    await flush();
    expect(t.label()).toBe('gdzie');
    t.lastSource()?.end();
    await flush();
    expect(t.label()).toBe('m');
    t.lastSource()?.end();
    await expect(done).resolves.toBe('ended');
    expect(t.deps.wait).toHaveBeenCalledWith(200);
    expect([...t.player.missingKeys()]).toEqual(['ph:x']);
  });

  it('stops when another sound starts', async () => {
    const t = setup({ files: { 'syl:ma': 'ma', 'syl:lo': 'lo' } });
    const sequence = t.player.playSequence(['syl:ma', 'syl:lo']);
    await flush();
    void t.player.play('syl:lo');
    await expect(sequence).resolves.toBe('stopped');
  });
});

describe('createAudioPlayer: volume', () => {
  it('routes sound through one voice gain that follows the volume', async () => {
    const t = setup({ files: { 'syl:ma': 'ma' } });
    t.player.setVolume(0.4);
    void t.player.play('syl:ma');
    await flush();
    const [gain] = t.context.gains;
    expect(t.lastSource()?.connectedTo).toBe(gain);
    expect(gain?.gain.value).toBe(0.4);
    t.player.setVolume(2);
    expect(gain?.gain.value).toBe(1);
  });
});

describe('createAudioPlayer: a sound that never reports its end', () => {
  // A frozen or interrupted AudioContext (WebKit 263627, iOS after the background) may never fire
  // `ended`; a session awaiting the greeting or a prompt would then wait forever.
  function withTimers() {
    const timers: { ms: number; fn: () => void; cleared: boolean }[] = [];
    const setup_ = setup({ files: { 'phr:czesc': 'hi' } });
    const player = createAudioPlayer({
      ...setup_.deps,
      setTimer: (fn, ms) => {
        const timer = { ms, fn, cleared: false };
        timers.push(timer);
        return () => {
          timer.cleared = true;
        };
      },
    });
    return { ...setup_, player, timers };
  }

  it('ends it anyway after its duration plus a grace period', async () => {
    const { player, timers, lastSource } = withTimers();
    const result = player.play('phr:czesc');
    await flush();
    expect(timers).toHaveLength(1);
    expect(timers[0]?.ms).toBe(PLAY_END_GRACE_MS);
    timers[0]?.fn();
    await expect(result).resolves.toBe('ended');
    expect(lastSource()?.stopped).toBe(true);
  });

  it('cancels the guard when the sound ends or is stopped', async () => {
    const { player, timers, lastSource } = withTimers();
    const first = player.play('phr:czesc');
    await flush();
    lastSource()?.end();
    await expect(first).resolves.toBe('ended');
    expect(timers[0]?.cleared).toBe(true);
    const second = player.play('phr:czesc');
    await flush();
    player.stopAll();
    await expect(second).resolves.toBe('stopped');
    expect(timers[1]?.cleared).toBe(true);
  });
});
