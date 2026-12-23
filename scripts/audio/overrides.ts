import type { AudioKey } from '../../src/content/types';

/**
 * Per-key corrections of the text sent to TTS (G20), after listening on the review page
 * (audio-review.local/index.html). Either another spelling, e.g. 'syl:dy': 'dy.', or phonemes in
 * Piper's notation: 'word:dzwon': '[[dzvɔn.]]'. A changed text regenerates the file on the next
 * `npm run audio`. Every key must exist in the content.
 */
export const TTS_OVERRIDES: Readonly<Partial<Record<AudioKey, string>>> = {
  // espeak-ng reads these syllables as unstressed words ("mi", "mu", "to", "we"): stress them
  // like every other syllable.
  'syl:mi': '[[mˈi.]]',
  'syl:mu': '[[mˈu.]]',
  'syl:to': '[[tˈɔ.]]',
  'syl:we': '[[vˈɛ.]]',
  'syl:czy': '[[tʃˈɨ.]]',
  'syl:nie': '[[ɲʲˈɛ.]]',
  'syl:ni': '[[ɲˈi.]]',
  'syl:ok': '[[ˈɔk.]]', // read as an abbreviation: "około"
  // DZ is read as DŹ: "dźwonek", "pieniądze" with a soft dź.
  'syl:dza': '[[dzˈa.]]',
  'syl:dze': '[[dzˈɛ.]]',
  'syl:dzel': '[[dzˈɛl.]]',
  'syl:dzwo': '[[dzvˈɔ.]]',
  'word:dzwonek': '[[dzvˈɔnɛk.]]',
  'word:kukurydza': '[[kˌukurˈɨdza.]]',
  'word:pedzel': '[[pˈɛndzɛl.]]',
  'word:pieniadze': '[[pʲɛɲʲˈɔndzɛ.]]',
  // Ę at the end is read as E ("ide" is right in speech, but here the child learns Ę).
  'syl:bę': '[[bˈɛ̃.]]',
  'syl:cię': '[[tɕˈɛ̃.]]',
  'syl:gę': '[[ɡˈɛ̃.]]',
  'syl:ję': '[[jˈɛ̃.]]',
  'syl:krę': '[[krˈɛ̃.]]',
  'syl:księ': '[[kɕˈɛ̃.]]',
  'syl:pę': '[[pˈɛ̃.]]',
  'syl:rę': '[[rˈɛ̃.]]',
  'syl:tę': '[[tˈɛ̃.]]',
  'syl:wę': '[[vˈɛ̃.]]',
  'syl:zę': '[[zˈɛ̃.]]',
  // Said on its own, a word can come out blurred: a speech recogniser took GORYL for "góra", GĘSI
  // for "dzieci". A light stress on the last syllable, a longer vowel or a "!" makes them clear.
  'word:balwan': '[[bˈawvˌan.]]',
  'word:beben': '[[bˈɛmbˌɛn.]]',
  'word:buzia': '[[bˈuʑʲa.]]',
  'word:buzka': 'buźka!',
  'word:domy': '[[dˈɔmˌɨ!]]',
  'word:drzewo': 'drzewo!',
  'word:duch': 'duch!',
  'word:dzwig': '[[dʑvʲˈik.]]',
  'word:ges': '[[ɡˈɛ̃ɕ!]]',
  'word:gesi': '[[ɡˈɛ̃ɕˌi!]]',
  'word:goryl': '[[ɡˈɔrˌɨl.]]',
  'word:grzyby': '[[ɡʒˈɨbˌɨ!]]',
  'word:jelen': '[[jˈɛlˌɛɲʲ.]]',
  'word:klucz': 'klucz!',
  'word:kon': '[[kˈɔːɲ.]]',
  'word:kura': '[[kˈurˌa.]]',
  'word:lisy': 'lisy!',
  'word:mis': '[[mˈiːɕ.]]',
  'word:misie': '[[mˈiɕʲɛ!]]',
  'word:morze': 'morze!',
  'word:motyl': '[[mˈɔtˌɨl.]]',
  'word:nuty': '[[nˈutɨː.]]',
  'word:ogien': 'ogień!',
  'word:olowek': '[[ɔwˈuvˌɛk.]]',
  'word:pingwin': 'pingwin!',
  'word:reka': 'ręka!',
  'word:ucho': '[[ˈuxˌɔ.]]',
  'word:zuk': 'żuk!',
  // The same in sentences: DZ is no DŹ, and forms that stand alone are made clear.
  'form:miotłę': '[[mʲˈɔtwˌɛ!]]',
  'form:muchę': '[[mˈuxxɛ.]]',
  'form:myje': '[[mˈɨjˌɛ!]]',
  'form:pije': '[[pˈijˌɛ!]]',
  'form:rybę': '[[rˈɨbˌɛ!]]',
  'form:traktorem': 'traktorem.',
  'form:widzi': '[[vʲˈiidʑi!]]',
  'form:kukurydzę': '[[kˌukurˈɨdzɛ.]]',
  'sent:kura_je_kukurydze': '[[kˈura jˈɛ kˌukurˈɨdzɛ.]]',
  'sent:dzik_lubi_kukurydze': '[[dʑˈik lˈubʲi kˌukurˈɨdzɛ.]]',
  'sent:krowa_ma_dzwonek': '[[krˈɔva mˈa dzvˈɔnɛk.]]',
  'sent:malpa_ma_pedzel': '[[mˈawpa mˈa pˈɛndzɛl.]]',
};
