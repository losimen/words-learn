// German number words 0..59 for «Години», and their typical misspellings (the targeted feedback of the official times).

const UNITS = [
  'null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun',
  'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn',
] as const;
const TENS: Readonly<Record<number, string>> = { 20: 'zwanzig', 30: 'dreißig', 40: 'vierzig', 50: 'fünfzig' };

/** The German word of 0..59: «einundzwanzig», «siebenundzwanzig», «dreißig». Throws outside 0..59. */
export function germanNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 59) throw new Error(`no number word for ${n}`);
  if (n < 20) return UNITS[n]!;
  const unit = n % 10;
  const tens = TENS[n - unit]!;
  if (unit === 0) return tens;
  return `${unit === 1 ? 'ein' : UNITS[unit]!}und${tens}`;
}

/** The hour word of the official time: «ein Uhr», «einundzwanzig Uhr», «null Uhr» (1 is «ein», not «eins»). */
export function hourWordOfficial(h: number): string {
  return h === 1 ? 'ein' : germanNumber(h);
}

/** A misspelling of a number word and why it is wrong. */
export interface NumberMisspelling {
  text: string;
  why: string;
}

/** The spelling traps inside a word: the stem changes of siebzehn, sechzehn, dreißig. */
const STEM_TRAPS: ReadonlyArray<{ right: string; wrong: string; why: string }> = [
  { right: 'siebzehn', wrong: 'siebenzehn', why: 'siebzehn — без -en-: sieben → siebzehn.' },
  { right: 'sechzehn', wrong: 'sechszehn', why: 'sechzehn — без s.' },
  { right: 'dreißig', wrong: 'dreizig', why: 'dreißig — з ß (або ss), не z.' },
];

/**
 * The typical misspellings of one number word (0..59 or an hour word): the stem traps, a compound written in two
 * words («ein und zwanzig») and «eins» in a compound («einsundzwanzig»). Empty for a word without one.
 */
export function numberMisspellings(word: string): NumberMisspelling[] {
  const out: NumberMisspelling[] = [];
  for (const trap of STEM_TRAPS) {
    if (word.includes(trap.right)) out.push({ text: word.replace(trap.right, trap.wrong), why: trap.why });
  }
  const compound = /^(.+)und(zwanzig|dreißig|vierzig|fünfzig)$/u.exec(word);
  if (compound) {
    const [, unit, tens] = compound as unknown as [string, string, string];
    out.push({ text: `${unit} und ${tens}`, why: `Число пишеться одним словом: ${word}.` });
    if (unit === 'ein') out.push({ text: `einsund${tens}`, why: `${word} — без s.` });
  }
  return out;
}

/** The misspellings of every word 0..59, by word (only the words that have some). */
export const NUMBER_MISSPELLINGS: ReadonlyMap<string, readonly NumberMisspelling[]> = new Map(
  Array.from({ length: 60 }, (_, n) => germanNumber(n))
    .map((word) => [word, numberMisspellings(word)] as const)
    .filter(([, list]) => list.length > 0),
);
