import { describe, expect, it } from 'vitest';
import { encodeWav, levelDb, levelVoice, toMono, trimBounds } from '../../src/audio/dsp';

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

describe('levelVoice', () => {
  const tone = (ms: number, rmsDb: number) => {
    const amplitude = 10 ** (rmsDb / 20) * Math.SQRT2;
    return Float32Array.from({ length: (RATE * ms) / 1000 }, (_, i) => amplitude * Math.sin(i / 3));
  };
  const join = (...parts: Float32Array[]) => Float32Array.from(parts.flatMap((p) => [...p]));
  const pause = (ms: number) => new Float32Array((RATE * ms) / 1000);
  const peak = (samples: Float32Array) => Math.max(...samples.map(Math.abs));
  /** The middle, clear of the short fades at both ends. */
  const middle = (samples: Float32Array) => samples.subarray(200, samples.length - 200);

  it('makes a quiet and a loud take as loud as the generated phrases', () => {
    for (const recorded of [-37, -25, -17, -8]) {
      expect(levelDb(middle(levelVoice(tone(900, recorded), RATE)))).toBeCloseTo(-17, 0);
    }
  });

  it('goes by the loudest part: a pause or a soft ending changes nothing', () => {
    const take = join(pause(60), tone(400, -30), tone(500, -45), pause(60));
    const loud = levelVoice(take, RATE).subarray((RATE * 100) / 1000, (RATE * 400) / 1000);
    expect(levelDb(loud)).toBeCloseTo(-17, 0);
  });

  it.each([0.05, 0.2, 0.9])('never clips a short, sharp sound (p, t, k) of %f', (level) => {
    const click = pause(200);
    click[800] = level;
    click[801] = -level;
    const out = levelVoice(click, RATE);
    expect(peak(out)).toBeGreaterThan(0.5);
    expect(peak(out)).toBeLessThanOrEqual(10 ** (-1 / 20) + 1e-6);
  });

  it('does not blow up the noise of a room, nor silence', () => {
    expect(levelDb(middle(levelVoice(tone(900, -50), RATE)))).toBeCloseTo(-26, 0);
    expect(peak(levelVoice(pause(300), RATE))).toBe(0);
    expect(levelVoice(new Float32Array(0), RATE)).toHaveLength(0);
  });

  it('starts and ends at zero, so that nothing clicks, and leaves the input alone', () => {
    const take = tone(400, -20).map((s) => s + 0.01);
    const copy = take.slice();
    const out = levelVoice(take, RATE);
    expect(out[0]).toBe(0);
    expect(Math.abs(out.at(-1) ?? 1)).toBeLessThan(0.02);
    expect(take).toEqual(copy);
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
