import { strings } from '../../content/strings.pl';

export interface GateQuestion {
  /** The number to touch, and the question: „trzy razy siedem”. */
  answer: number;
  text: string;
  /** Digits on the buttons, the answer among them. */
  options: readonly number[];
}

/** Buttons under the question: a random tap is right once in OPTIONS. */
const OPTIONS = 6;

const { factors, product } = strings.gate;

/** 3 to 5 times 6 to 9; for a number with two ways (24) either one. */
const PRODUCTS = ([3, 4, 5] as const).flatMap((a) =>
  ([6, 7, 8, 9] as const).map((b) => ({ n: a * b, text: product(factors[a], factors[b]) })),
);

/**
 * The second step of the parent gate (G31): a product in words, answers as digits. Reading the
 * words is not enough, because the program ends with a child who reads. Every number shown is a
 * product of the same kind, so none can be ruled out. `previous` is not asked again at once.
 */
export function gateQuestion(random: () => number, previous?: number): GateQuestion {
  let pool = PRODUCTS.filter(({ n }) => n !== previous);
  const take = () => {
    const picked = pool[Math.floor(random() * pool.length)];
    pool = pool.filter(({ n }) => n !== picked?.n);
    return picked ?? [];
  };
  const picked = Array.from({ length: OPTIONS }, take).flat();
  const [asked] = picked;
  if (asked === undefined) throw new Error('no products');
  // ascending, so the place says nothing about the answer
  const options = picked.map(({ n }) => n).sort((a, b) => a - b);
  return { answer: asked.n, text: asked.text, options };
}
