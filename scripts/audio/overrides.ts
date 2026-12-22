import type { AudioKey } from '../../src/content/types';

/**
 * Per-key corrections of the text sent to TTS (G20), after listening on the review page
 * (audio-review.local/index.html). Either another spelling, e.g. 'syl:dy': 'dy.', or phonemes in
 * Piper's notation: 'word:dzwon': '[[dzvɔn]]'. A changed text regenerates the file on the next
 * `npm run audio`. Every key must exist in the content.
 */
export const TTS_OVERRIDES: Readonly<Partial<Record<AudioKey, string>>> = {
  // espeak-ng reads these syllables as unstressed words ("mi", "mu", "to", "we"): stress them
  // like every other syllable.
  'syl:mi': '[[mˈi]]',
  'syl:mu': '[[mˈu]]',
  'syl:to': '[[tˈɔ]]',
  'syl:we': '[[vˈɛ]]',
  // Without a full stop these two were hard to tell from other words ("wąż" from "foka", "ryba"
  // from "lupa"), and a listening test with a speech recogniser put them last of all words.
  'word:waz': 'wąż.',
  'word:ryba': '[[rˈɨba.]]',
};
