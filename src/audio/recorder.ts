import type { RecordingRecord } from '../storage/types';
import type { AudioSessionType } from './audioContext';
import { encodeWav, levelDb, levelVoice, toMono, trimBounds } from './dsp';
import { createSilenceDetector, DEFAULT_SILENCE_PARAMS } from './silenceDetector';

/** Stored rate of parent recordings: enough for speech, half the size of 48 kHz. */
export const RECORDING_SAMPLE_RATE = 24000;

/** M3: no processing that could bend a stretched "sss" or "fff". */
export const MICROPHONE_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: 1,
  },
};

/** Preferred first: AAC moves best between iPad and Android (G22); the default otherwise. */
const MIME_TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];

export type TakeAudio = Pick<RecordingRecord, 'bytes' | 'mimeType' | 'durationMs'>;

export type TakeResult =
  | { kind: 'saved'; audio: TakeAudio }
  /** Nothing loud enough was heard: nothing to save. */
  | { kind: 'nothing' }
  /** Stopped through `signal`: the parent cancelled it or left the panel. Nothing to save. */
  | { kind: 'cancelled' }
  /** The tablet cannot decode its own recording (AAC on iPadOS 27.0): it could never play it. */
  | { kind: 'undecodable' }
  /** The parent (or the system) refused the microphone. */
  | { kind: 'denied' }
  /** No microphone, no MediaRecorder or no getUserMedia (http://, old browser). */
  | { kind: 'unsupported' }
  | { kind: 'failed'; error: string };

type MediaRecorderConstructor = {
  new (stream: MediaStream, options?: MediaRecorderOptions): MediaRecorder;
  isTypeSupported(type: string): boolean;
};

export interface RecorderDeps {
  mediaDevices: Pick<MediaDevices, 'getUserMedia'> | undefined;
  MediaRecorder: MediaRecorderConstructor | undefined;
  getContext: () => AudioContext | null;
  /** OfflineAudioContext for resampling; without it the take keeps its own rate. */
  createOfflineContext?: (length: number, sampleRate: number) => OfflineAudioContext;
  setSessionType: (type: AudioSessionType) => void;
  /** Stops the app's own sound: the open microphone would record it and ducks playback. */
  stopPlayback: () => void;
  /** Runs after the microphone opened, before recording starts (the 3-2-1 countdown). */
  beforeStart?: () => Promise<void>;
  onLevel?: (levelDb: number) => void;
  /** Ends the take at once, whatever it is doing; the result is `cancelled`. */
  signal?: AbortSignal;
  now?: () => number;
  pollMs?: number;
}

function errorNameOf(error: unknown): string {
  return typeof error === 'object' && error !== null && 'name' in error
    ? String(error.name)
    : 'Error';
}

export function pickMimeType(isSupported: (type: string) => boolean): string | undefined {
  return MIME_TYPES.find((type) => {
    try {
      return isSupported(type);
    } catch {
      return false;
    }
  });
}

async function resample(
  samples: Float32Array,
  fromRate: number,
  deps: Pick<RecorderDeps, 'createOfflineContext'>,
): Promise<{ samples: Float32Array; rate: number }> {
  if (fromRate === RECORDING_SAMPLE_RATE || !deps.createOfflineContext) {
    return { samples, rate: fromRate };
  }
  const length = Math.max(1, Math.ceil((samples.length * RECORDING_SAMPLE_RATE) / fromRate));
  const offline = deps.createOfflineContext(length, RECORDING_SAMPLE_RATE);
  const input = offline.createBuffer(1, samples.length, fromRate);
  input.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
  const source = offline.createBufferSource();
  source.buffer = input;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return { samples: rendered.getChannelData(0), rate: RECORDING_SAMPLE_RATE };
}

/**
 * Turns MediaRecorder bytes into the stored recording: decoded, mixed to mono, trimmed of silence
 * at both ends, resampled to 24 kHz, made as loud as the phrases and encoded as WAV (G16: Web Audio,
 * no ffmpeg.wasm). `nothing` when nothing loud enough is left. Bytes that do not decode are not
 * kept: the player could not play them either, and the program would count on a silent sound.
 */
export async function processTake(
  raw: ArrayBuffer,
  context: AudioContext | null,
  deps: Pick<RecorderDeps, 'createOfflineContext'> = {},
): Promise<TakeResult> {
  if (!context) return { kind: 'undecodable' };
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(raw);
  } catch {
    return { kind: 'undecodable' };
  }
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
    decoded.getChannelData(i),
  );
  const mono = toMono(channels);
  const bounds = trimBounds(mono, decoded.sampleRate);
  if (bounds === null) return { kind: 'nothing' };
  const { samples, rate } = await resample(
    mono.slice(bounds.start, bounds.end),
    decoded.sampleRate,
    deps,
  );
  const audio: TakeAudio = {
    bytes: encodeWav(levelVoice(samples, rate), rate),
    mimeType: 'audio/wav',
    durationMs: Math.round((samples.length / rate) * 1000),
  };
  return { kind: 'saved', audio };
}

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

/**
 * Records one take: opens the microphone (call it from a tap; getUserMedia is requested before the
 * first await), waits for `beforeStart`, records until the silence detector ends the take, then
 * processes it; `signal` ends it earlier. The microphone tracks are always stopped and the audio
 * session is set back to "playback", whatever happens.
 */
export async function recordTake(deps: RecorderDeps): Promise<TakeResult> {
  const now = deps.now ?? (() => performance.now());
  if (!deps.mediaDevices?.getUserMedia || !deps.MediaRecorder) return { kind: 'unsupported' };
  deps.stopPlayback();
  deps.setSessionType('play-and-record');
  const isCancelled = () => deps.signal?.aborted === true;
  const cancelled = new Promise<'cancelled'>((resolve) => {
    deps.signal?.addEventListener('abort', () => resolve('cancelled'), { once: true });
  });
  let stream: MediaStream;
  try {
    const opening = deps.mediaDevices.getUserMedia(MICROPHONE_CONSTRAINTS);
    const opened = await Promise.race([opening, cancelled]);
    if (opened === 'cancelled') {
      // it may still open, during the next take perhaps: then only its own tracks are stopped
      opening.then(stopTracks, () => undefined);
      deps.setSessionType('playback');
      return { kind: 'cancelled' };
    }
    stream = opened;
  } catch (error) {
    deps.setSessionType('playback');
    const name = errorNameOf(error);
    if (name === 'NotAllowedError' || name === 'SecurityError') return { kind: 'denied' };
    if (name === 'NotFoundError' || name === 'NotSupportedError') return { kind: 'unsupported' };
    return { kind: 'failed', error: name };
  }

  let sourceNode: MediaStreamAudioSourceNode | null = null;
  try {
    if (!isCancelled()) await Promise.race([deps.beforeStart?.(), cancelled]);
    if (isCancelled()) return { kind: 'cancelled' };
    const context = deps.getContext();
    let analyser: AnalyserNode | null = null;
    if (context) {
      if (context.state !== 'running') context.resume().catch(() => undefined);
      sourceNode = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      sourceNode.connect(analyser);
    }
    const Recorder = deps.MediaRecorder;
    const mimeType = pickMimeType((type) => Recorder.isTypeSupported(type));
    const recorder = new Recorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => {
        resolve();
      };
    });

    const detector = createSilenceDetector(DEFAULT_SILENCE_PARAMS);
    const samples = new Float32Array(analyser?.fftSize ?? 0);
    recorder.start();
    const startedAt = now();
    const verdict = await new Promise<'stop' | 'nothing' | 'cancelled'>((resolve) => {
      const timer = setInterval(() => {
        if (isCancelled()) {
          clearInterval(timer);
          resolve('cancelled');
          return;
        }
        let level = 0; // without an analyser: treat as speech, the take ends at maxMs
        if (analyser) {
          analyser.getFloatTimeDomainData(samples);
          level = levelDb(samples);
        }
        deps.onLevel?.(level);
        const result = detector.feed(level, now() - startedAt);
        if (result === 'continue') return;
        clearInterval(timer);
        resolve(result);
      }, deps.pollMs ?? 50);
    });
    recorder.stop();
    await stopped;
    if (verdict !== 'stop') return { kind: verdict };

    const result = await processTake(await new Blob(chunks).arrayBuffer(), context, deps);
    return isCancelled() ? { kind: 'cancelled' } : result;
  } catch (error) {
    return { kind: 'failed', error: errorNameOf(error) };
  } finally {
    stopTracks(stream);
    sourceNode?.disconnect();
    deps.setSessionType('playback');
  }
}
