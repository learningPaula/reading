/**
 * Divides a word into the tiles a child builds it from (E6). The program's words are divided by hand
 * (G11); this is the first proposal for a word the parent adds, who can move every cut.
 */
import { VOWELS, softens, toGraphemes } from './graphemes';

const SONORANTS: ReadonlySet<string> = new Set('M N L R Ł J Ń NI'.split(' '));
const VOICED: ReadonlySet<string> = new Set('B D G W Z Ż Ź RZ DZ DŹ DŻ DZI ZI'.split(' '));
const SIBILANTS: ReadonlySet<string> = new Set('S Z SZ Ż Ś Ź'.split(' '));

const isVowel = (grapheme: string): boolean => VOWELS.has(grapheme);

/** Two consonants that may begin a syllable inside a word: TY-GRYS, KRĘ-GLE, MIA-STO, NIE-DŹWIEDŹ. */
function beginTogether(a: string, b: string, alone: boolean): boolean {
  if (SONORANTS.has(a)) return false;
  if (b === 'R' || b === 'L' || b === 'RZ') return true;
  // MY-DŁO, but MIOT-ŁA
  if (b === 'Ł') return !alone || VOICED.has(a);
  // PIN-GWIN, but ED-WARD
  if (b === 'W') return a !== 'T' && a !== 'D';
  // MIA-STO, but GRUSZ-KA; POL-SKA
  if (alone) return (a === 'S' || a === 'Z') && 'TDP'.includes(b);
  return SIBILANTS.has(a) && 'TDPK'.includes(b);
}

/** How many of the consonants between two vowels end the first syllable. */
function endingOf(consonants: readonly string[]): number {
  const alone = consonants.length === 2;
  for (let cut = alone ? 0 : 1; cut < consonants.length; cut++) {
    const rest = consonants.slice(cut);
    const together = rest.every((b, i) => {
      const a = rest[i - 1];
      return a === undefined || beginTogether(a, b, alone);
    });
    if (together) return cut;
  }
  return 0;
}

/** Positions of the graphemes that carry a syllable. */
function nucleiOf(graphemes: readonly string[]): number[] {
  return graphemes.flatMap((grapheme, i) => {
    const [before, after] = [graphemes[i - 1], graphemes[i + 1]];
    const nextIsVowel = after !== undefined && isVowel(after);
    // the I of NI, unless another vowel follows: NI-NA, but HA-NIA
    if (!isVowel(grapheme)) return /.I$/u.test(grapheme) && !nextIsVowel ? [i] : [];
    // the I of MARIA only softens the R
    if (grapheme === 'I' && before !== undefined && !isVowel(before) && nextIsVowel) return [];
    // LAU-RA, but MA-TE-USZ
    const glides = grapheme === 'U' && (before === 'A' || before === 'E');
    return glides && after !== 'SZ' ? [] : [i];
  });
}

/** A word of one syllable: KO + T, SMO + K; D + WA and MI + A when it ends in a vowel. */
function splitSyllable(graphemes: readonly string[]): string[] {
  const text = graphemes.join('');
  const last = graphemes.at(-1) ?? '';
  const cut = isVowel(last) && !softens(text) ? 1 : graphemes.length - 1;
  return [graphemes.slice(0, cut).join(''), graphemes.slice(cut).join('')].filter(Boolean);
}

/** The tiles of an uppercase word, left to right; one tile when it cannot be divided. */
export function splitWord(text: string): string[] {
  const graphemes = toGraphemes(text);
  const nuclei = nucleiOf(graphemes);
  const [first] = nuclei;
  if (first === undefined) return text === '' ? [] : [text];
  if (nuclei.length === 1) return splitSyllable(graphemes);
  const parts: string[] = [];
  let start = 0;
  nuclei.forEach((nucleus, i) => {
    const next = nuclei[i + 1];
    // the U of LAU-RA closes its syllable
    const from = graphemes[nucleus + 1] === 'U' && next !== nucleus + 1 ? nucleus + 2 : nucleus + 1;
    let end = graphemes.length;
    if (next !== undefined) {
      // up to the next vowel: the CI of MAR-CIN is one of them, the I of MA-RIA is not
      const consonants = graphemes.slice(from, next + 1).filter((grapheme) => !isVowel(grapheme));
      const isName = graphemes.slice(from).join('').startsWith('SŁAW'); // STANI-SŁAW
      end = from + (isName ? 0 : endingOf(consonants));
    }
    parts.push(graphemes.slice(start, end).join(''));
    start = end;
  });
  return parts;
}

/** Where the tiles part: how many graphemes stand before each cut. */
export function cutsOf(parts: readonly string[]): number[] {
  let before = 0;
  return parts.slice(0, -1).map((part) => (before += toGraphemes(part).length));
}

/** The tiles after a tap on the gap behind `at` graphemes: one is divided there, or two are joined. */
export function recut(parts: readonly string[], at: number): string[] {
  const graphemes = toGraphemes(parts.join(''));
  const cuts = cutsOf(parts);
  const moved = cuts.includes(at) ? cuts.filter((cut) => cut !== at) : [...cuts, at];
  const ends = [...moved.sort((a, b) => a - b), graphemes.length];
  return ends.map((end, i) => graphemes.slice(ends[i - 1] ?? 0, end).join(''));
}
