/**
 * Polish text rules for everything shown to the child (G1, G2, G3). Pure functions.
 * The content is written in UPPERCASE NFC (D4), so every rule works on uppercase letters; small
 * letters are the same text through inSmall().
 */

/**
 * Graphemes written with more than one letter, longest first: the G1 digraphs and trigraph plus
 * the G2 soft groups SI, ZI, CI, NI (one sound each). The program teaches them on levels 6 and 7.
 */
export const MULTI_LETTER_GRAPHEMES: readonly string[] =
  'DZI DŹ DŻ DZ CH CZ RZ SZ SI ZI CI NI'.split(' ');

/** G1: longest-match split into graphemes, e.g. "SZAFA" -> ["SZ", "A", "F", "A"]. */
export function toGraphemes(text: string): string[] {
  const graphemes: string[] = [];
  let i = 0;
  while (i < text.length) {
    const grapheme =
      MULTI_LETTER_GRAPHEMES.find((g) => text.startsWith(g, i)) ??
      String.fromCodePoint(text.codePointAt(i) ?? 0xfffd);
    graphemes.push(grapheme);
    i += grapheme.length;
  }
  return graphemes;
}

/** Vowel letters. Ą and Ę are one sound each for the child. */
export const VOWELS: ReadonlySet<string> = new Set('AĄEĘIOÓUY');

/** Soft groups: the I belongs to the consonant, and is a vowel too when no other vowel follows. */
const SOFT_GROUPS: ReadonlySet<string> = new Set('SI ZI CI NI DZI'.split(' '));

/** Graphemes that sound like another one, so the parent records the sound once. */
const SOUND_OF: Readonly<Record<string, string>> = {
  Ó: 'u',
  CH: 'h',
  RZ: 'ż',
  SI: 'ś',
  ZI: 'ź',
  CI: 'ć',
  NI: 'ń',
  DZI: 'dź',
};

/** Phoneme symbol of a grapheme: "m" for M, "sz" for SZ, "u" for Ó. */
export function phonemeOf(grapheme: string): string {
  return SOUND_OF[grapheme] ?? grapheme.toLowerCase();
}

/** An I between a consonant and a vowel only softens the consonant: PIES, KWIAT, RAKIETA (G2). */
const softensAt = (graphemes: readonly string[], i: number): boolean => {
  const [before, letter, after] = [graphemes[i - 1], graphemes[i], graphemes[i + 1]];
  return (
    letter === 'I' &&
    before !== undefined &&
    !VOWELS.has(before) &&
    after !== undefined &&
    after !== 'I' &&
    VOWELS.has(after)
  );
};

/** The text has an I that only softens (the I of SI, ZI, CI, NI and DZI belongs to them). */
export function softens(text: string): boolean {
  const graphemes = toGraphemes(text);
  return graphemes.some((_, i) => softensAt(graphemes, i));
}

/** The graphemes without an I that only softens: PIE and PE both leave P, E. */
export function withoutSoftI(graphemes: readonly string[]): string[] {
  return graphemes.filter((_, i) => !softensAt(graphemes, i));
}

/**
 * What a text sounds like, as phoneme symbols: GÓ and GU are both "g u", SIA is "ś a", NI "ń i". The
 * I that only softens is no sound but a mark on the one before it: PIE is "p' e".
 */
export function soundsOf(text: string): string {
  const graphemes = toGraphemes(text);
  return graphemes
    .flatMap((grapheme, i) => {
      const next = graphemes[i + 1];
      if (softensAt(graphemes, i)) return [];
      const sound = phonemeOf(grapheme) + (softensAt(graphemes, i + 1) ? "'" : '');
      const syllabic = SOFT_GROUPS.has(grapheme) && (next === undefined || !VOWELS.has(next));
      return syllabic ? [sound, 'i'] : [sound];
    })
    .join(' ');
}

/** Glides held for a second, as the parent records a sound, turn into vowels: „uuu”, „iii”. */
const HELD_GLIDES: Readonly<Record<string, string>> = { ł: 'u', j: 'i' };

/** soundsOf() as it reaches the ear: ę at the end of a syllable is normally said e (ZĘ, ZE). */
function heardAs(text: string): string {
  const sounds = soundsOf(text);
  return HELD_GLIDES[sounds] ?? sounds.replace(/ ę$/, ' e');
}

/** Two tiles that the child cannot tell apart by ear: never two answers of one task. */
export function soundAlike(a: string, b: string): boolean {
  return heardAs(a) === heardAs(b);
}

/** A text of the content in small letters. */
export function inSmall(text: string): string {
  return text.toLocaleLowerCase('pl-PL');
}

/** A sentence of the content in small letters: the first one stays a capital. "Kot je rybę." */
export function inSentenceCase(text: string): string {
  return text.charAt(0) + inSmall(text.slice(1));
}

/**
 * Two consonants side by side (JEST, PSA): the program teaches how to read them on level 6. The I of
 * a soft group is a vowel when no other follows it (KONIK).
 */
export function hasCluster(text: string): boolean {
  const graphemes = toGraphemes(text);
  return graphemes.some((grapheme, i) => {
    const next = graphemes[i + 1];
    if (next === undefined || VOWELS.has(grapheme) || VOWELS.has(next)) return false;
    return !SOFT_GROUPS.has(grapheme);
  });
}

const POLISH_UPPERCASE: ReadonlySet<string> = new Set('AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ');

/**
 * What a child knows once the program has taught the I that only softens (PIES): a rule, not a
 * grapheme, so it stands among the known graphemes under a name no text can contain.
 */
export const SOFT_I = 'soft I';

/**
 * G1 + G2 hard rules: every reason why `text` cannot be shown to a child who knows exactly the
 * graphemes in `known`: "A" is the capital, "a" the small letter, SOFT_I the soft I. A text is all
 * in capitals or all in small letters. An empty list means the text is decodable.
 */
export function decodingViolations(text: string, known: ReadonlySet<string>): string[] {
  const violations: string[] = [];
  const capitals = text.toLocaleUpperCase('pl-PL');
  const small = text !== capitals;
  if (text.length === 0) violations.push('empty text');
  if (text !== text.normalize('NFC')) violations.push('not NFC');
  if (small && text !== inSmall(text)) violations.push('capitals and small letters together');
  for (const char of new Set(capitals)) {
    if (!POLISH_UPPERCASE.has(char)) violations.push(`"${char}" is not a Polish letter`);
  }
  for (const grapheme of new Set(toGraphemes(capitals))) {
    const shown = small ? inSmall(grapheme) : grapheme;
    if (!known.has(shown)) violations.push(`grapheme ${shown} is not known yet`);
  }
  if (!known.has(SOFT_I) && softens(capitals)) {
    violations.push('G2: consonant + I + vowel (I only softens)');
  }
  return violations;
}

/**
 * The same for a sentence, word by word: "KOT JE RYBĘ." or, in small letters, "Kot je rybę.". The
 * capital at its beginning is known apart from its small shape.
 */
export function sentenceViolations(text: string, known: ReadonlySet<string>): string[] {
  const violations: string[] = [];
  if (!/^[^ .]+( [^ .]+)+\.$/.test(text)) {
    violations.push('not words with one space between them and a full stop at the end');
  }
  const words = text.replace('.', '').split(' ');
  const [first = ''] = words;
  const small = text !== text.toLocaleUpperCase('pl-PL');
  if (small) {
    const capital = first.charAt(0);
    if (first !== inSentenceCase(first) || capital === inSmall(capital)) {
      violations.push('no capital at the beginning');
    }
    if (!known.has(capital)) violations.push(`grapheme ${capital} is not known yet`);
    words[0] = inSmall(first);
  }
  return [...violations, ...words.flatMap((word) => decodingViolations(word, known))];
}

/**
 * Open syllables that G2 allows but the families leave out, with the reason (content notes,
 * appendix G). SI, ZI, CI and NI are graphemes of their own (soft sounds).
 */
export const UNUSUAL_OPEN_SYLLABLES: Readonly<Record<string, string>> = {
  KY: 'rare loanwords only (KYNOLOG); Polish writes KI',
  GY: 'rare loanwords only (GYROS); Polish writes GI',
  JI: 'no word a 5-year-old knows',
  JY: 'no word a 5-year-old knows',
  LY: 'foreign words only; after L Polish writes I',
  TI: 'loanwords only (TIPI); the native spelling is TY',
  DI: 'loanwords only (DINOZAUR); DZI is another sound',
  RI: 'loanwords only (RIKSZA)',
  HY: 'rare (HYMN): no word a 5-year-old knows',
  FY: 'rare: no word a 5-year-old knows',
};

const VOICED_OBSTRUENTS: ReadonlySet<string> = new Set(
  'B D G W Z Ż Ź RZ DZ DŹ DŻ DZI ZI'.split(' '),
);
const VOICELESS_OBSTRUENTS: ReadonlySet<string> = new Set(
  'P T K F S C H Ś Ć SZ CZ CH SI CI'.split(' '),
);

/**
 * G2 soft rules: spelling and sound differ, so a displayed word needs a written justification
 * (LEW is said "lef", RYBKA "rypka", AUTO "awto"). An empty list means no warning.
 */
export function pronunciationWarnings(text: string): string[] {
  const warnings: string[] = [];
  const graphemes = toGraphemes(text);
  const last = graphemes.at(-1);
  if (last !== undefined && VOICED_OBSTRUENTS.has(last) && !SOFT_GROUPS.has(last)) {
    warnings.push(`final devoicing: final ${last} is pronounced voiceless`);
  }
  graphemes.forEach((a, i) => {
    const b = graphemes[i + 1];
    if (b === undefined) return;
    const mixedVoicing =
      (VOICED_OBSTRUENTS.has(a) && VOICELESS_OBSTRUENTS.has(b)) ||
      (VOICELESS_OBSTRUENTS.has(a) && VOICED_OBSTRUENTS.has(b));
    if (mixedVoicing) warnings.push(`voicing assimilation in ${a}${b}`);
    if (a === 'N' && (b === 'K' || b === 'G')) warnings.push(`N before ${b} is pronounced [ŋ]`);
    if (a === b) warnings.push(`double letter ${a}${b}`);
  });
  if (/AU|EU/u.test(text)) warnings.push('AU or EU is pronounced [aw] or [ɛw]');
  if (text.startsWith('Y')) warnings.push('starts with Y (no Polish word does)');
  for (const [syllable, reason] of Object.entries(UNUSUAL_OPEN_SYLLABLES)) {
    // ORZECHY has CH + Y, not HY
    const found = graphemes.some((a, i) => a + (graphemes[i + 1] ?? '') === syllable);
    if (found) warnings.push(`contains ${syllable}: ${reason}`);
  }
  return warnings;
}

/**
 * G3: phoneme of the first sound ("l" for LIS, "sz" for SZALIK, "h" for CHOMIK), or null when it is
 * not the sound of the first grapheme: an I softens it (PIES starts with neither the P of PALEC nor
 * a sound of its own), D or T melts with RZ (DRZEWO is said "dżewo"), or it is a Y, which begins only
 * foreign words and names and is said "j" there (YETI).
 */
export function firstSoundOf(text: string): string | null {
  const graphemes = toGraphemes(text);
  const [first, second] = graphemes;
  if (first === undefined || first === 'Y' || softensAt(graphemes, 1)) return null;
  return (first === 'D' || first === 'T') && second === 'RZ' ? null : phonemeOf(first);
}

const ASCII_FOLD: Readonly<Record<string, string>> = {
  Ą: 'A',
  Ć: 'C',
  Ę: 'E',
  Ł: 'L',
  Ń: 'N',
  Ó: 'O',
  Ś: 'S',
  Ź: 'Z',
  Ż: 'Z',
};

/** Id slug of a word: "MIŚ" -> "mis", "JABŁKO" -> "jablko". */
export function asciiSlug(text: string): string {
  return Array.from(text.toUpperCase(), (char) => ASCII_FOLD[char] ?? char)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}
