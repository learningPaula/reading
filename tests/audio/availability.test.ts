import { describe, expect, it } from 'vitest';
import { createAudioAvailability } from '../../src/audio/availability';

describe('createAudioAvailability', () => {
  const audio = createAudioAvailability(
    new Set(['syl:ma', 'phr:gdzie_jest']),
    new Set(['ph:m', 'syl:lo']),
  );

  it('counts a recording for both questions', () => {
    expect(audio.isRecorded('ph:m')).toBe(true);
    expect(audio.has('ph:m')).toBe(true);
    expect(audio.has('syl:lo')).toBe(true);
  });

  it('counts a generated file only where no recording is required', () => {
    expect(audio.has('syl:ma')).toBe(true);
    expect(audio.isRecorded('syl:ma')).toBe(false);
  });

  it('knows nothing else', () => {
    expect(audio.has('ph:a')).toBe(false);
    expect(audio.isRecorded('ph:a')).toBe(false);
  });
});
