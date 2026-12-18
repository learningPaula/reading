export interface SilenceDetectorParams {
  /** A level at or above this is speech. */
  thresholdDb: number;
  /** Hard limit of one take (SPEC §3.5: 3 s max). */
  maxMs: number;
  /** Silence after speech that ends the take. */
  endSilenceMs: number;
  /** No speech at all for this long: nothing to save (SPEC §3.5: 2 s of silence). */
  noSpeechMs: number;
}

export const DEFAULT_SILENCE_PARAMS: SilenceDetectorParams = {
  thresholdDb: -45,
  maxMs: 3000,
  endSilenceMs: 600,
  noSpeechMs: 2000,
};

export type SilenceVerdict = 'continue' | 'stop' | 'nothing';

/** Decides when a take ends, from levels fed in time order (elapsed ms since the take started). */
export function createSilenceDetector(params: SilenceDetectorParams = DEFAULT_SILENCE_PARAMS) {
  let heardSpeech = false;
  let lastSpeechMs = 0;
  return {
    feed(levelDb: number, elapsedMs: number): SilenceVerdict {
      if (levelDb >= params.thresholdDb) {
        heardSpeech = true;
        lastSpeechMs = elapsedMs;
      }
      if (!heardSpeech) return elapsedMs >= params.noSpeechMs ? 'nothing' : 'continue';
      if (elapsedMs >= params.maxMs) return 'stop';
      return elapsedMs - lastSpeechMs >= params.endSilenceMs ? 'stop' : 'continue';
    },
    get heardSpeech() {
      return heardSpeech;
    },
  };
}
