import { describe, expect, it } from 'vitest';
import { encodeWav, levelDb, toMono, trimBounds } from '../../src/audio/dsp';

const RATE = 8000;

/** `ms` of a 0.5-amplitude sine starting at `atMs` inside `totalMs` of silence. */
function burst(totalMs: number, atMs: number, ms: number): Float32Array {
  const out = new Float32Array((RATE * totalMs) / 1000);
  const from = (RATE * atMs) / 1000;
  for (let i = 0; i < (RATE * ms) / 1000; i++) out[from + i] = 0.5 * Math.sin(i / 3);
  return out;
}

describe('levelDb', () => {
  it('gives -Infinity for silence and about -3 dB for a full-scale sine', () => {
    expect(levelDb(new Float32Array(100))).toBe(-Infinity);
    expect(levelDb([])).toBe(-Infinity);
    const sine = Float32Array.from({ length: 8000 }, (_, i) => Math.sin((2 * Math.PI * i) / 80));
    expect(levelDb(sine)).toBeCloseTo(-3.01, 1);
  });
});

describe('trimBounds', () => {
  it('keeps the voiced part with padding', () => {
    const bounds = trimBounds(burst(1000, 400, 200), RATE, { padMs: 50 });
    expect(bounds).toEqual({ start: (RATE * 350) / 1000, end: (RATE * 650) / 1000 });
  });

  it('never goes past the buffer', () => {
    expect(trimBounds(burst(300, 0, 300), RATE)).toEqual({ start: 0, end: 2400 });
  });

  it('returns null when nothing was said', () => {
    expect(trimBounds(new Float32Array(4000), RATE)).toBeNull();
  });
});

describe('toMono', () => {
  it('averages channels and copies a single one', () => {
    const left = Float32Array.from([1, 0, -1]);
    expect([...toMono([left, Float32Array.from([0, 0, 1])])]).toEqual([0.5, 0, 0]);
    const mono = toMono([left]);
    expect(mono).not.toBe(left);
    expect([...mono]).toEqual([1, 0, -1]);
    expect(toMono([]).length).toBe(0);
  });
});

describe('encodeWav', () => {
  it('writes a mono 16-bit PCM header and clipped samples', () => {
    const wav = encodeWav(Float32Array.from([0, 1, -1, 2]), 24000);
    const view = new DataView(wav);
    const text = (offset: number) =>
      String.fromCharCode(...new Uint8Array(wav.slice(offset, offset + 4)));
    expect(wav.byteLength).toBe(44 + 8);
    expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(view.getUint32(4, true)).toBe(36 + 8);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint32(28, true)).toBe(48000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(8);
    expect([0, 1, 2, 3].map((i) => view.getInt16(44 + i * 2, true))).toEqual([
      0, 32767, -32768, 32767,
    ]);
  });
});
