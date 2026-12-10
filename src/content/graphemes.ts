/**
 * Polish text rules for everything shown to the child (G1, G2, G3). Pure functions.
 * Displayed text is UPPERCASE NFC (D4), so every rule works on uppercase letters.
 */

/**
 * Graphemes written with more than one letter, longest first: the G1 digraphs and trigraph plus
 * the G2 soft groups SI, ZI, CI, NI (one sound each). None of them is taught in the MVP.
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

const POLISH_UPPERCASE: ReadonlySet<string> = new Set('AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ');
/** G2 rule 1: S, Z, C, N or DZ before I spell a soft sound (SIANO, ZIMA, KONIK). */
const SOFT_BEFORE_I = /(?:S|Z|C|N|DZ)I/u;
/** G2 rule 2: consonant + I + vowel, where the I only softens (PIES, NIEBO, RAKIETA). */
const CONSONANT_I_VOWEL = /[BCDFGHJKLMNPRSTWZŁŃŚĆŹŻ]I[AĄEĘOÓUY]/u;

/**
 * G1 + G2 hard rules: every reason why `text` cannot be shown to a child who knows exactly the
 * graphemes in `known` (uppercase). An empty list means the text is decodable.
 */
export function decodingViolations(text: string, known: ReadonlySet<string>): string[] {
  const violations: string[] = [];
  if (text.length === 0) violations.push('empty text');
  if (text !== text.normalize('NFC')) violations.push('not NFC');
  if (text !== text.toUpperCase()) violations.push('not uppercase');
  for (const char of new Set(text)) {
    if (!POLISH_UPPERCASE.has(char)) violations.push(`"${char}" is not a Polish uppercase letter`);
  }
  for (const grapheme of new Set(toGraphemes(text))) {
    if (!known.has(grapheme)) violations.push(`grapheme ${grapheme} is not known yet`);
  }
  if (SOFT_BEFORE_I.test(text)) violations.push('G2: S, Z, C, N or DZ before I (soft sound)');
  if (CONSONANT_I_VOWEL.test(text)) violations.push('G2: consonant + I + vowel (I only softens)');
  return violations;
}

/**
 * Open syllables that G2 allows but the families leave out, with the reason (content notes,
 * appendix G). The soft SI, ZI, CI and NI are hard rules in decodingViolations instead.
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
  if (last !== undefined && VOICED_OBSTRUENTS.has(last)) {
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
    if (text.includes(syllable)) warnings.push(`contains ${syllable}: ${reason}`);
  }
  return warnings;
}

/** Words whose first sound is softened by I + vowel (PIES): not usable for E0 or E3 (G3). */
const SOFTENED_START = /^[BCDFGHJKLMNPRSTWZŁŃŚĆŹŻ]I[AĄEĘOÓUY]/u;

/**
 * G3: phoneme of the first sound as a lowercase letter ("l" for LIS), or null when the word starts
 * with a multi-letter grapheme (CHOMIK, SIANO) or with consonant + I + vowel (PIES).
 */
export function firstSoundOf(text: string): string | null {
  const first = toGraphemes(text)[0];
  if (first === undefined || first.length !== 1 || SOFTENED_START.test(text)) return null;
  return first.toLowerCase();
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
