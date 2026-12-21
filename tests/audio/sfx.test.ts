import { describe, expect, it, vi } from 'vitest';
import { playSfx, sfxDurationMs } from '../../src/audio/sfx';

function fakeContext(state: AudioContextState) {
  const started: number[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const node = () => ({ connect: vi.fn((next: unknown) => next), gain: param() });
  const ctx = {
    state,
    currentTime: 10,
    destination: {},
    createGain: node,
    createOscillator: () => ({
      type: 'sine',
      frequency: param(),
      connect: vi.fn((next: unknown) => next),
      start: (t: number) => started.push(t),
      stop: vi.fn(),
    }),
  };
  return { ctx: ctx as unknown as AudioContext, started };
}

describe('playSfx', () => {
  it('plays the notes of an effect from the current time', () => {
    const { ctx, started } = fakeContext('running');
    expect(playSfx('success', ctx)).toBe(true);
    expect(started).toEqual([10, 10.08, 10.16]);
  });

  it('does nothing without a running context', () => {
    expect(playSfx('soft', fakeContext('suspended').ctx)).toBe(false);
    expect(playSfx('soft', null)).toBe(false);
  });

  it('is short: the voice follows within half a second', () => {
    expect(sfxDurationMs('success')).toBeLessThanOrEqual(400);
    expect(sfxDurationMs('soft')).toBeLessThanOrEqual(400);
  });
});
