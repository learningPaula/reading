import { describe, expect, it } from 'vitest';
import { createSilenceDetector } from '../../src/audio/silenceDetector';

const LOUD = -20;
const QUIET = -70;

/** Feeds levels every 50 ms from `fromMs`; returns the first verdict that is not "continue". */
function run(levelAt: (ms: number) => number, untilMs = 5000) {
  const detector = createSilenceDetector();
  for (let ms = 0; ms <= untilMs; ms += 50) {
    const verdict = detector.feed(levelAt(ms), ms);
    if (verdict !== 'continue') return { verdict, ms };
  }
  return { verdict: 'continue', ms: untilMs };
}

describe('createSilenceDetector', () => {
  it('stops 600 ms after speech ends', () => {
    expect(run((ms) => (ms >= 300 && ms < 1300 ? LOUD : QUIET))).toEqual({
      verdict: 'stop',
      ms: 1850,
    });
  });

  it('stops continuous speech at 3 s', () => {
    expect(run(() => LOUD)).toEqual({ verdict: 'stop', ms: 3000 });
  });

  it('reports nothing after 2 s without speech', () => {
    expect(run(() => QUIET)).toEqual({ verdict: 'nothing', ms: 2000 });
  });

  it('ignores short dips inside a word', () => {
    const dips = (ms: number) => (ms < 400 || (ms >= 800 && ms < 1500) ? LOUD : QUIET);
    expect(run(dips)).toEqual({ verdict: 'stop', ms: 2050 });
  });
});
