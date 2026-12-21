import { strings } from '../../content/strings.pl';

export interface GateQuestion {
  /** The number to touch and its name; the name is written in small letters. */
  answer: number;
  word: string;
  /** Digits on the buttons, the answer among them. */
  options: readonly number[];
}

/** Buttons under the question: a random tap is right once in OPTIONS. */
const OPTIONS = 6;

const NUMERALS = Object.entries(strings.gate.numerals).map(([n, word]) => ({ n: Number(n), word }));

/**
 * The second step of the parent gate (G31): a number as a word, answers as digits. Every numeral
 * has letters the MVP does not teach (Ę, Ś, Ć), and small letters are not taught either.
 * `previous` is not asked again at once.
 */
export function gateQuestion(random: () => number, previous?: number): GateQuestion {
  const pool = NUMERALS.filter(({ n }) => n !== previous);
  const take = () => pool.splice(Math.floor(random() * pool.length), 1);
  const picked = Array.from({ length: OPTIONS }, take).flat();
  const [asked] = picked;
  if (asked === undefined) throw new Error('no numerals');
  // ascending, so the place says nothing about the answer
  const options = picked.map(({ n }) => n).sort((a, b) => a - b);
  return { answer: asked.n, word: asked.word, options };
}
