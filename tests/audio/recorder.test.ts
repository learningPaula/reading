import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { levelDb } from '../../src/audio/dsp';
import {
  MICROPHONE_CONSTRAINTS,
  pickMimeType,
  processTake,
  recordTake,
  type RecorderDeps,
} from '../../src/audio/recorder';

const RATE = 8000;

/** A decoded buffer: silence, a 200 ms tone at 300 ms, silence (1 s, `channels` channels). */
function fakeDecoded(channels = 1) {
  const data = new Float32Array(RATE);
  for (let i = 0; i < 1600; i++) data[2400 + i] = 0.5 * Math.sin(i / 3);
  return { numberOfChannels: channels, sampleRate: RATE, getChannelData: () => data };
}

function contextDecoding(result: 'ok' | 'fail' | 'silent') {
  return {
    state: 'running',
    resume: vi.fn(() => Promise.resolve()),
    decodeAudioData: vi.fn(() => {
      if (result === 'fail') return Promise.reject(new DOMException('x', 'EncodingError'));
      if (result === 'silent')
        return Promise.resolve({
          numberOfChannels: 1,
          sampleRate: RATE,
          getChannelData: () => new Float32Array(RATE),
        });
      return Promise.resolve(fakeDecoded(2));
    }),
    createMediaStreamSource: vi.fn(() => ({ connect: vi.fn(), disconnect: vi.fn() })),
    createAnalyser: vi.fn(() => analyser),
  };
}

/** Level the fake analyser reports: loud between 200 and 900 ms of recording. */
let elapsed = 0;
const analyser = {
  fftSize: 0,
  getFloatTimeDomainData(out: Float32Array) {
    out.fill(elapsed >= 200 && elapsed < 900 ? 0.3 : 0);
  },
};

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  static isTypeSupported = (type: string) => type === 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  mimeType: string;
  started = false;
  constructor(_stream: unknown, options?: { mimeType?: string }) {
    this.mimeType = options?.mimeType ?? '';
    FakeRecorder.instances.push(this);
  }
  start() {
    this.started = true;
  }
  stop() {
    this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3])]) });
    this.onstop?.();
  }
}

function setup(decode: 'ok' | 'fail' | 'silent' = 'ok', speak = true) {
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  const context = contextDecoding(decode);
  const sessions: string[] = [];
  if (!speak) analyser.getFloatTimeDomainData = (out) => out.fill(0);
  const deps: RecorderDeps = {
    mediaDevices: { getUserMedia: vi.fn(() => Promise.resolve(stream)) },
    MediaRecorder: FakeRecorder as unknown as RecorderDeps['MediaRecorder'],
    getContext: () => context as unknown as AudioContext,
    setSessionType: (type) => sessions.push(type),
    stopPlayback: vi.fn(),
    beforeStart: vi.fn(() => Promise.resolve()),
    onLevel: vi.fn(),
    now: () => elapsed,
    pollMs: 50,
  };
  return { deps, stream, track, context, sessions };
}

/** Runs the take, advancing the fake clock together with the timers. */
async function drive(promise: Promise<unknown>) {
  for (let i = 0; i < 100; i++) {
    await vi.advanceTimersByTimeAsync(50);
    elapsed += 50;
  }
  return promise;
}

beforeEach(() => {
  vi.useFakeTimers();
  elapsed = 0;
  FakeRecorder.instances = [];
  analyser.getFloatTimeDomainData = (out: Float32Array) => {
    out.fill(elapsed >= 200 && elapsed < 900 ? 0.3 : 0);
  };
});

afterEach(() => {
  vi.useRealTimers();
});

describe('pickMimeType', () => {
  it('prefers AAC, then WebM, else the default', () => {
    expect(pickMimeType(() => true)).toBe('audio/mp4');
    expect(pickMimeType((t) => t.startsWith('audio/webm'))).toBe('audio/webm;codecs=opus');
    expect(pickMimeType(() => false)).toBeUndefined();
    expect(
      pickMimeType(() => {
        throw new Error('x');
      }),
    ).toBeUndefined();
  });
});

describe('processTake', () => {
  it('trims, mixes to mono and encodes WAV at the source rate without an offline context', async () => {
    const context = contextDecoding('ok') as unknown as AudioContext;
    const result = await processTake(new ArrayBuffer(4), context);
    // 200 ms tone + 2 × 60 ms padding
    expect(result).toMatchObject({
      kind: 'saved',
      audio: { mimeType: 'audio/wav', durationMs: 320 },
    });
    if (result.kind !== 'saved') return;
    expect(result.audio.bytes.byteLength).toBe(44 + 2 * Math.round(0.32 * RATE));
  });

  it('stores a quiet voice as loud as the phrases it is heard with', async () => {
    const quiet = new Float32Array(RATE);
    for (let i = 0; i < 4000; i++) quiet[2000 + i] = 0.02 * Math.sin(i / 3); // -37 dBFS
    const context = {
      decodeAudioData: () =>
        Promise.resolve({ numberOfChannels: 1, sampleRate: RATE, getChannelData: () => quiet }),
    } as unknown as AudioContext;
    const result = await processTake(new ArrayBuffer(4), context);
    if (result.kind !== 'saved') throw new Error(result.kind);
    const samples = Float32Array.from(
      new Int16Array(result.audio.bytes.slice(44)),
      (s) => s / 0x8000,
    );
    expect(levelDb(samples.subarray(1000, 4000))).toBeCloseTo(-17, 0);
  });

  it('does not accept a take that the tablet cannot decode, so cannot play', async () => {
    const context = contextDecoding('fail') as unknown as AudioContext;
    const undecodable = { kind: 'undecodable' };
    await expect(processTake(new ArrayBuffer(4), context)).resolves.toEqual(undecodable);
    await expect(processTake(new ArrayBuffer(4), null)).resolves.toEqual(undecodable);
  });

  it('hears nothing when only silence is left', async () => {
    const context = contextDecoding('silent') as unknown as AudioContext;
    await expect(processTake(new ArrayBuffer(4), context)).resolves.toEqual({ kind: 'nothing' });
  });
});

describe('recordTake', () => {
  it('records until the silence after speech and saves a trimmed WAV', async () => {
    const t = setup();
    const result = await drive(recordTake(t.deps));
    expect(result).toMatchObject({ kind: 'saved', audio: { mimeType: 'audio/wav' } });
    expect(t.deps.mediaDevices?.getUserMedia).toHaveBeenCalledWith(MICROPHONE_CONSTRAINTS);
    expect(t.deps.stopPlayback).toHaveBeenCalled();
    expect(t.deps.beforeStart).toHaveBeenCalled();
    expect(FakeRecorder.instances[0]?.mimeType).toBe('audio/webm');
    expect(t.track.stop).toHaveBeenCalled();
    expect(t.sessions).toEqual(['play-and-record', 'playback']);
  });

  it('asks for the microphone before the first await (inside the tap)', () => {
    const t = setup();
    void recordTake(t.deps);
    expect(t.deps.mediaDevices?.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('saves nothing when nothing was said, and still releases the microphone', async () => {
    const t = setup('ok', false);
    await expect(drive(recordTake(t.deps))).resolves.toEqual({ kind: 'nothing' });
    expect(t.track.stop).toHaveBeenCalled();
    expect(t.sessions.at(-1)).toBe('playback');
  });

  it('reports a refused microphone', async () => {
    const t = setup();
    t.deps.mediaDevices = {
      getUserMedia: () => Promise.reject(new DOMException('no', 'NotAllowedError')),
    };
    await expect(recordTake(t.deps)).resolves.toEqual({ kind: 'denied' });
    expect(t.sessions).toEqual(['play-and-record', 'playback']);
  });

  it('is unsupported without MediaRecorder or getUserMedia', async () => {
    const t = setup();
    await expect(recordTake({ ...t.deps, MediaRecorder: undefined })).resolves.toEqual({
      kind: 'unsupported',
    });
    await expect(recordTake({ ...t.deps, mediaDevices: undefined })).resolves.toEqual({
      kind: 'unsupported',
    });
  });

  it('releases the microphone when the countdown fails', async () => {
    const t = setup();
    t.deps.beforeStart = () => Promise.reject(new Error('boom'));
    await expect(recordTake(t.deps)).resolves.toEqual({ kind: 'failed', error: 'Error' });
    expect(t.track.stop).toHaveBeenCalled();
    expect(t.sessions.at(-1)).toBe('playback');
  });

  it('cancelled in the countdown, it never records', async () => {
    const t = setup();
    const controller = new AbortController();
    t.deps.beforeStart = () => new Promise(() => undefined); // still counting
    const take = recordTake({ ...t.deps, signal: controller.signal });
    await vi.advanceTimersByTimeAsync(100);
    controller.abort();
    await expect(take).resolves.toEqual({ kind: 'cancelled' });
    expect(FakeRecorder.instances).toHaveLength(0);
    expect(t.track.stop).toHaveBeenCalled();
    expect(t.sessions.at(-1)).toBe('playback');
  });

  it('cancelled while the microphone opens, it ends at once and lets go of it later', async () => {
    const t = setup();
    const controller = new AbortController();
    const { stream } = t;
    let open: (stream: MediaStream) => void = () => undefined;
    t.deps.mediaDevices = {
      getUserMedia: () => new Promise((resolve) => (open = resolve)),
    };
    const take = recordTake({ ...t.deps, signal: controller.signal });
    controller.abort();
    await expect(take).resolves.toEqual({ kind: 'cancelled' });
    expect(t.sessions).toEqual(['play-and-record', 'playback']);
    open(stream);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.track.stop).toHaveBeenCalled();
    expect(t.deps.beforeStart).not.toHaveBeenCalled();
    expect(t.sessions).toHaveLength(2); // the next take may be running by now
  });

  it('cancelled while the take is being decoded, it gives nothing to save', async () => {
    const t = setup();
    const controller = new AbortController();
    let decode: () => void = () => undefined;
    t.context.decodeAudioData.mockReturnValue(
      new Promise((resolve) => (decode = () => resolve(fakeDecoded()))),
    );
    const take = recordTake({ ...t.deps, signal: controller.signal });
    await drive(Promise.resolve());
    expect(t.context.decodeAudioData).toHaveBeenCalled();
    controller.abort();
    decode();
    await expect(take).resolves.toEqual({ kind: 'cancelled' });
  });

  it('cancelled while speaking, it stops the recorder and gives nothing to save', async () => {
    const t = setup();
    const controller = new AbortController();
    const take = recordTake({ ...t.deps, signal: controller.signal });
    const stop = vi.spyOn(FakeRecorder.prototype, 'stop');
    for (let i = 0; i < 8; i++) {
      await vi.advanceTimersByTimeAsync(50);
      elapsed += 50; // 400 ms: in the middle of the speech
    }
    expect(FakeRecorder.instances[0]?.started).toBe(true);
    controller.abort();
    await vi.advanceTimersByTimeAsync(50);
    await expect(take).resolves.toEqual({ kind: 'cancelled' });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(t.context.decodeAudioData).not.toHaveBeenCalled();
    expect(t.track.stop).toHaveBeenCalled();
    expect(t.sessions.at(-1)).toBe('playback');
  });
});
