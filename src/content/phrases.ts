/**
 * Spoken phrases (G19). Prompts are sequences of audio keys; these are the Polish texts behind the
 * `phr:*` keys, turned into audio files by TTS in Etap 3. A phrase never names a letter or
 * imitates a sound: a letter's sound always comes from the parent's recording (`ph:*`).
 * This module imports nothing, so a Node script can read it.
 */
import type { PhraseKey } from './types';

/** Phrase keys the engine puts into prompts (R3 contracts; re-exported by src/engine/prompts.ts). */
export type EnginePhraseKey =
  | 'phr:posluchaj'
  | 'phr:na_jaka_gloske_zaczyna_sie_to_slowo'
  | 'phr:to_jest_literka'
  | 'phr:te_dwie_literki_razem_to'
  | 'phr:to_tez_jest'
  | 'phr:te_dwie_literki_razem_to_tez'
  | 'phr:to_jest_mala_literka'
  | 'phr:jak'
  | 'phr:jak_w_slowie'
  | 'phr:gdzie_jest'
  | 'phr:to_jest'
  | 'phr:to_sa'
  | 'phr:na_jaka_literke_zaczyna_sie_to_slowo'
  | 'phr:od_czego_zaczyna_sie_to_slowo'
  | 'phr:polacz_literki'
  | 'phr:uloz_to_slowo'
  | 'phr:przeczytaj_i_pokaz_obrazek'
  | 'phr:popatrz_jak_sie_pisze'
  | 'phr:teraz_ty'
  | 'phr:znasz_juz_literke'
  | 'phr:umiesz_juz_czytac'
  | 'phr:znasz_juz_mala_literke';

/** Texts of the engine's phrases, in the order of the R3 phrase table. */
export const ENGINE_PHRASES: Readonly<Record<EnginePhraseKey, string>> = {
  'phr:posluchaj': 'Posłuchaj.',
  'phr:na_jaka_gloske_zaczyna_sie_to_slowo': 'Na jaką głoskę zaczyna się to słowo?',
  'phr:to_jest_literka': 'To jest literka',
  'phr:te_dwie_literki_razem_to': 'Te dwie literki razem to',
  'phr:to_tez_jest': 'To też jest',
  'phr:te_dwie_literki_razem_to_tez': 'Te dwie literki razem to też',
  'phr:to_jest_mala_literka': 'To jest mała literka',
  'phr:jak': 'jak',
  'phr:jak_w_slowie': 'jak w słowie',
  'phr:gdzie_jest': 'Gdzie jest',
  'phr:to_jest': 'To jest',
  'phr:to_sa': 'To są',
  'phr:na_jaka_literke_zaczyna_sie_to_slowo': 'Na jaką literkę zaczyna się to słowo?',
  'phr:od_czego_zaczyna_sie_to_slowo': 'Od czego zaczyna się to słowo?',
  'phr:polacz_literki': 'Połącz literki!',
  'phr:uloz_to_slowo': 'Ułóż to słowo.',
  'phr:przeczytaj_i_pokaz_obrazek': 'Przeczytaj i pokaż obrazek.',
  'phr:popatrz_jak_sie_pisze': 'Popatrz, jak się pisze',
  'phr:teraz_ty': 'Teraz ty! Prowadź kłębek palcem.',
  // The reward for a letter: the second one for SZ and Ó, which are no new letters to a child.
  'phr:znasz_juz_literke': 'Znasz już literkę',
  'phr:umiesz_juz_czytac': 'Umiesz już czytać',
  'phr:znasz_juz_mala_literke': 'Znasz już małą literkę',
};

/** Phrases that screens play, not the engine (G9: the session cannot go on without audio). */
export const SCREEN_PHRASES: Readonly<Record<PhraseKey, string>> = {
  'phr:popros_rodzica': 'Poproś rodzica o pomoc.',
  // Start and end of a session (SPEC §3.1, §3.4). The child's name comes from `rec:child_name`.
  'phr:czesc': 'Cześć!',
  'phr:poczytamy': 'Poczytamy?',
  'phr:do_zobaczenia': 'Do zobaczenia!',
  // The same when the parent wants one session a day; the second one answers ▶ after it.
  'phr:do_jutra': 'Do jutra!',
  'phr:dzis_juz_cwiczylismy': 'Dziś już ćwiczyliśmy. Wróć jutro!',
  // Back from the background (G25): the screen waits for a tap.
  'phr:czekam_na_ciebie': 'Czekam na ciebie.',
  // Praise after a correct answer (SPEC §4, G28: every 2nd-3rd one).
  'phr:brawo': 'Brawo!',
  'phr:super': 'Super!',
  'phr:swietnie': 'Świetnie!',
  // Reward: the sticker of the session (SPEC §3.4).
  'phr:dostajesz_naklejke': 'Dostajesz naklejkę!',
};

/** Praise pool (SPEC §4). */
export const PRAISE: readonly PhraseKey[] = ['phr:brawo', 'phr:super', 'phr:swietnie'];

/** Every phrase Etap 3 has to generate. */
export const PHRASES: Readonly<Record<PhraseKey, string>> = {
  ...ENGINE_PHRASES,
  ...SCREEN_PHRASES,
};

/** Each G19 rule as a regular expression; the order is the order of the reported violations. */
const PHRASE_RULES: readonly (readonly [RegExp, string])[] = [
  [/(^|[^\p{L}])\p{Lu}(?=$|[^\p{L}])/u, 'standalone uppercase letter'],
  [/(^|[^\p{L}])(?![aiouwz])\p{Ll}(?=$|[^\p{L}])/u, 'standalone lowercase letter'],
  [/(\p{L})\1\1/iu, 'letter repeated 3+ times'],
  [/^[^\p{L}]*\p{L}(?=$|[^\p{L}])/u, 'starts with a one-letter word'],
];

/**
 * G19 rule for a phrase text: the names of the rules it breaks (empty = OK). TTS reads a lone
 * letter as its name ("M" as "em", "Y" as "igrek") and "Mmm" as "em em em". The one-letter Polish
 * words a, i, o, u, w, z may stand inside a phrase, but a phrase may not start with one.
 */
export function phraseTextViolations(text: string): string[] {
  return PHRASE_RULES.filter(([rule]) => rule.test(text)).map(([, name]) => name);
}
