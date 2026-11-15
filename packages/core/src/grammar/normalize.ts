// The normalisers of the grammar answers: what does not count when an answer is compared (case, spaces, gap marks;
// for a sentence also punctuation and commas; for a time in words also «Es ist» / «um» and, informally, a trailing
// day part). No imports beyond text.ts: the item builders and the checker both use these at module load.
import { cleanText } from '../text';
import type { ItemCheckMode } from './types';

/**
 * Trim, collapse spaces, case-insensitive. A gap written as "...", "…" or "___" counts as a space, so "stehe ... auf"
 * is "stehe auf". Nothing else: no typo tolerance. (The norm of checkForm.)
 */
export const baseNorm = (s: string): string => cleanText(s.replace(/\.{2,}|…|_+/gu, ' ')).toLowerCase();

/** A sentence without its quotes, commas and terminal punctuation: «Nehmen Sie Platz, bitte!» = «nehmen sie platz bitte». */
function sentenceNorm(s: string): string {
  const out = baseNorm(s)
    .replace(/[«»"„“”]/gu, '')
    .replace(/,/gu, ' ')
    .replace(/\s*[!.?]+$/u, '');
  return cleanText(out);
}

/** The words of a day part that an informal answer may end with («halb acht abends»). */
const DAY_PART_TAIL = / (?:morgens|vormittags|mittags|nachmittags|abends|nachts)$/u;

/** A time in words: the sentence norm, then a leading «es ist (jetzt)», «um», «bis», «ab» go (once each, in that order). */
function clockWordsNorm(s: string, variant: string | undefined): string {
  let out = sentenceNorm(s)
    .replace(/^es ist (?:jetzt )?/u, '')
    .replace(/^um /u, '')
    .replace(/^bis /u, '')
    .replace(/^ab /u, '');
  if (variant === 'informal') out = out.replace(DAY_PART_TAIL, '');
  return out;
}

/**
 * The normal form of an answer in a check mode. `variant` matters for 'clock-words' only: an informal time may carry
 * one trailing day part. 'form' and 'clock-digits' are the base norm (digits are parsed by parseClockDigits).
 */
export function normalizeItemAnswer(mode: ItemCheckMode, s: string, variant?: string): string {
  switch (mode) {
    case 'sentence':
      return sentenceNorm(s);
    case 'clock-words':
      return clockWordsNorm(s, variant);
    case 'form':
    case 'clock-digits':
      return baseNorm(s);
  }
}
