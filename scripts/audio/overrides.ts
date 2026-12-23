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
  'syl:czy': '[[tʃˈɨ]]',
  'syl:nie': '[[ɲʲˈɛ]]',
  'syl:ni': '[[ɲˈi]]',
  'syl:ok': '[[ˈɔk]]', // read as an abbreviation: "około"
  // DZ is read as DŹ: "dźwonek", "pieniądze" with a soft dź.
  'syl:dza': '[[dzˈa]]',
  'syl:dze': '[[dzˈɛ]]',
  'syl:dzel': '[[dzˈɛl]]',
  'syl:dzwo': '[[dzvˈɔ]]',
  'word:dzwonek': '[[dzvˈɔnɛk]]',
  'word:kukurydza': '[[kˌukurˈɨdza]]',
  'word:pedzel': '[[pˈɛndzɛl]]',
  'word:pieniadze': '[[pʲɛɲʲˈɔndzɛ]]',
  // Ę at the end is read as E ("ide" is right in speech, but here the child learns Ę).
  'syl:bę': '[[bˈɛ̃]]',
  'syl:cię': '[[tɕˈɛ̃]]',
  'syl:gę': '[[ɡˈɛ̃]]',
  'syl:ję': '[[jˈɛ̃]]',
  'syl:krę': '[[krˈɛ̃]]',
  'syl:księ': '[[kɕˈɛ̃]]',
  'syl:pę': '[[pˈɛ̃]]',
  'syl:rę': '[[rˈɛ̃]]',
  'syl:tę': '[[tˈɛ̃]]',
  'syl:wę': '[[vˈɛ̃]]',
  'syl:zę': '[[zˈɛ̃]]',
  // Without a full stop these two were hard to tell from other words ("wąż" from "foka", "ryba"
  // from "lupa"), and a listening test with a speech recogniser put them last of all words.
  'word:waz': 'wąż.',
  'word:ryba': '[[rˈɨba.]]',
};
