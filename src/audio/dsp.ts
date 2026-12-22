/** Pure sample helpers for parent recordings (no Web Audio here, so Vitest can run them). */

/** RMS level in dBFS; -Infinity for digital silence or an empty buffer. */
export function levelDb(samples: ArrayLike<number>): number {
  if (samples.length === 0) return -Infinity;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i] ?? 0;
    sum += s * s;
  }
  const rms = Math.sqrt(sum / samples.length);
  return rms === 0 ? -Infinity : 20 * Math.log10(rms);
}

export interface TrimOptions {
  /** A window louder than this counts as voice. */
  thresholdDb?: number;
  windowMs?: number;
  /** Kept around the voice, so soft onsets ("h", "f") are not cut off. */
  padMs?: number;
}

/**
 * Sample range [start, end) of the voiced part plus padding, measured in windows of `windowMs`;
 * null when no window reaches the threshold (nothing was said).
 */
export function trimBounds(
  samples: Float32Array,
  sampleRate: number,
  { thresholdDb = -42, windowMs = 10, padMs = 60 }: TrimOptions = {},
): { start: number; end: number } | null {
  const window = Math.max(1, Math.round((sampleRate * windowMs) / 1000));
  let first = -1;
  let last = -1;
  for (let from = 0; from < samples.length; from += window) {
    if (levelDb(samples.subarray(from, from + window)) >= thresholdDb) {
      if (first < 0) first = from;
      last = Math.min(samples.length, from + window);
    }
  }
  if (first < 0) return null;
  const pad = Math.round((sampleRate * padMs) / 1000);
  return { start: Math.max(0, first - pad), end: Math.min(samples.length, last + pad) };
}

/** Average of the channels (all of one length). */
export function toMono(channels: readonly Float32Array[]): Float32Array {
  const [first] = channels;
  if (first === undefined) return new Float32Array(0);
  if (channels.length === 1) return first.slice();
  const out = new Float32Array(first.length);
  for (const channel of channels) {
    for (let i = 0; i < out.length; i++)
      out[i] = (out[i] ?? 0) + (channel[i] ?? 0) / channels.length;
  }
  return out;
}

/** RMS of the loudest 300 ms: as loud as the generated phrases (-16 LUFS, generate-audio.ts). */
const VOICE_DB = -17;
const LOUDEST_MS = 300;
const PEAK_DB = -1;
/** Above this a very quiet take would be mostly the noise of the room. */
const MAX_GAIN_DB = 24;
const FADE_MS = 10;

const fromDb = (db: number) => 10 ** (db / 20);

/** RMS of the loudest `windowMs` (of the whole when it is shorter), as a factor of full scale. */
function loudestRms(samples: Float32Array, sampleRate: number, windowMs: number): number {
  const window = Math.min(samples.length, Math.round((sampleRate * windowMs) / 1000));
  let sum = 0;
  let loudest = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += (samples[i] ?? 0) ** 2;
    if (i >= window) sum -= (samples[i - window] ?? 0) ** 2;
    if (i >= window - 1) loudest = Math.max(loudest, sum);
  }
  return window === 0 ? 0 : Math.sqrt(loudest / window);
}

/**
 * The take with one gain for the whole of it: as loud as the phrases, never clipped. Without it the
 * sound to learn would be 10-20 dB below „Gdzie jest…”, because automatic gain is off (M3). Short
 * fades at both ends: an amplified background noise must not start and stop with a click.
 */
export function levelVoice(samples: Float32Array, sampleRate: number): Float32Array {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  if (peak === 0) return samples.slice();
  const gain = Math.min(
    fromDb(VOICE_DB) / loudestRms(samples, sampleRate, LOUDEST_MS),
    fromDb(PEAK_DB) / peak,
    fromDb(MAX_GAIN_DB),
  );
  const fade = Math.max(1, Math.round((sampleRate * FADE_MS) / 1000));
  return samples.map((s, i) => s * gain * Math.min(1, i / fade, (samples.length - 1 - i) / fade));
}

/** Mono 16-bit PCM WAV (RIFF, little-endian); samples are clipped to [-1, 1]. */
export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}
