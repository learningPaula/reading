/**
 * How a Polish syllable or word is said, in the notation of the voice's phonemes (espeak-ng IPA
 * without stress and softness marks). TTS sometimes reads a text another way (DZWONEK as "dźwonek",
 * ZĘ as "ze"): `npm run audio` lists those files and a test keeps them out of the app. The rules
 * cover the words of the program, not all of Polish.
 */
import { VOWELS, phonemeOf, toGraphemes } from '../../src/content/graphemes';

const IPA: Readonly<Record<string, string>> = {
  ...{ a: 'a', ą: 'ɔ̃', e: 'ɛ', ę: 'ɛ̃', i: 'i', o: 'ɔ', u: 'u', y: 'ɨ' },
  ...{ j: 'j', l: 'l', ł: 'w', m: 'm', n: 'n', ń: 'ɲ', r: 'r' },
  ...{ b: 'b', p: 'p', d: 'd', t: 't', g: 'ɡ', k: 'k', w: 'v', f: 'f', h: 'x' },
  ...{ z: 'z', s: 's', ż: 'ʒ', sz: 'ʃ', ź: 'ʑ', ś: 'ɕ' },
  ...{ dz: 'dz', c: 'ts', dż: 'dʒ', cz: 'tʃ', dź: 'dʑ', ć: 'tɕ' },
};

/** Voiced consonants and their voiceless partners. */
const VOICELESS: Readonly<Record<string, string>> = {
  ...{ b: 'p', d: 't', ɡ: 'k', v: 'f', z: 's', ʒ: 'ʃ', ʑ: 'ɕ', dz: 'ts', dʒ: 'tʃ', dʑ: 'tɕ' },
};
const VOICED = new Map(Object.entries(VOICELESS).map(([voiced, voiceless]) => [voiceless, voiced]));
const SILENT = new Set(Object.values(VOICELESS)).add('x');
const isObstruent = (sound: string): boolean => sound in VOICELESS || SILENT.has(sound);

interface Sound {
  ipa: string;
  /** W and RZ follow the consonant before them (KWIAT, KRZESŁO) and do not change it. */
  follows: boolean;
}

/** Sounds of the text before the consonants change each other. */
function soundsOf(text: string): Sound[] {
  const graphemes = toGraphemes(text);
  return graphemes.flatMap((grapheme, i): Sound[] => {
    const [before, next] = [graphemes[i - 1], graphemes[i + 1]];
    const vowelNext = next !== undefined && VOWELS.has(next);
    // the I of PIES only softens
    if (grapheme === 'I' && vowelNext && before !== undefined && !VOWELS.has(before)) return [];
    // D and T melt with RZ: DRZEWO, TRZY
    if ((grapheme === 'D' || grapheme === 'T') && next === 'RZ') return [];
    if (grapheme === 'RZ' && (before === 'D' || before === 'T')) {
      return [{ ipa: before === 'D' ? 'dʒ' : 'tʃ', follows: false }];
    }
    // JABŁKO: nobody says the Ł between two consonants
    const inside = before !== undefined && next !== undefined && !VOWELS.has(before) && !vowelNext;
    if (grapheme === 'Ł' && inside) return [];
    const sound: Sound = {
      // AUTO is said "awto"
      ipa: grapheme === 'U' && before === 'A' ? 'w' : (IPA[phonemeOf(grapheme)] ?? '?'),
      follows: grapheme === 'W' || grapheme === 'RZ',
    };
    const syllabic = grapheme.length > 1 && grapheme.endsWith('I') && !vowelNext;
    return syllabic ? [sound, { ipa: 'i', follows: false }] : [sound];
  });
}

/** Ą and Ę before a stop are a vowel and a nasal: ZĄB "zomp", RĘKA "renka". */
function openNasal(vowel: string, next: string | undefined): string {
  const plain = vowel.charAt(0);
  if (next === undefined) return vowel;
  if (next === 'b' || next === 'p') return `${plain}m`;
  if (next === 'dʑ' || next === 'tɕ') return `${plain}ɲ`;
  if (/^(d|t|ɡ|k)/.test(next)) return `${plain}n`;
  return next === 'l' || next === 'w' ? plain : vowel;
}

/** "MRÓWKA" -> "mrufka". */
export function pronunciationOf(text: string): string {
  const sounds = soundsOf(text);
  // from the end: the last consonant of a group decides, and the end of a word is voiceless
  for (let i = sounds.length - 1; i >= 0; i--) {
    const [sound, next] = [sounds[i], sounds[i + 1]];
    if (sound === undefined || !isObstruent(sound.ipa)) continue;
    if (next === undefined || (SILENT.has(next.ipa) && !next.follows)) {
      sound.ipa = VOICELESS[sound.ipa] ?? sound.ipa;
    } else if (next.ipa in VOICELESS && !next.follows) {
      sound.ipa = VOICED.get(sound.ipa) ?? sound.ipa;
    }
  }
  for (const [i, sound] of sounds.entries()) {
    const before = sounds[i - 1];
    if (sound.follows && before !== undefined && SILENT.has(before.ipa)) {
      sound.ipa = VOICELESS[sound.ipa] ?? sound.ipa;
    }
  }
  return sounds
    .map(({ ipa }, i) =>
      ipa.length > 1 && /^[ɔɛ]/.test(ipa) ? openNasal(ipa, sounds[i + 1]?.ipa) : ipa,
    )
    .join('');
}

/**
 * A sentence, or a form that stands only in sentences, word by word as people say it: Ę at the end is an
 * E (KOT JE RYBĘ: "rybe"), and before a voiced consonant a word ends voiced too (KOT GONI: "kod goni").
 */
export function sentencePronunciationOf(text: string): string {
  const words = text
    .replace(/\.$/, '')
    .split(' ')
    .map((word) => pronunciationOf(word).replace(/ɛ\u0303$/, 'ɛ'));
  return words
    .map((word, i) => {
      const next = words[i + 1] ?? '';
      const last = [...VOICED.keys()].filter((sound) => word.endsWith(sound)).at(-1);
      const joined = Object.keys(VOICELESS).some((sound) => next.startsWith(sound));
      return last !== undefined && joined
        ? word.slice(0, -last.length) + (VOICED.get(last) ?? last)
        : word;
    })
    .join(' ');
}

/** The voice's phonemes in the same notation: no stress, length, softness, pauses or variants. */
export function plainPhonemes(phonemes: string): string {
  return phonemes
    .normalize('NFD')
    .replace(/[[\]ˈˌːʲ.!\s]/g, '')
    .replace(/c\u0327/g, 'x') // the h of HIPOPOTAM
    .replace(/ŋ/g, 'n')
    .replace(/([ɛɔ])ɲ(?=[ɕʑ])/g, '$1\u0303') // GĘŚ with "ń" or a nasal vowel: both are right
    .replace(/(?<=[^aɛiɔuɨ])(?<!\u0303)j(?=[aɛɔu])/g, '');
}
