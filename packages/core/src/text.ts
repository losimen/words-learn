import type { Script } from './types';

/** Soft hyphen, zero-width space, LRM, RLM, word joiner, BOM. */
const INVISIBLE = /[\u{00AD}\u{200B}\u{200E}\u{200F}\u{2060}\u{FEFF}]/gu;

/** Display/storage form: NFC, invisible characters removed, whitespace runs collapsed to one space, trimmed. */
export function cleanText(input: string): string {
  return input.normalize('NFC').replace(INVISIBLE, '').replace(/\s+/gu, ' ').trim();
}

/** ' U+2019 U+02BC ` U+00B4 U+2018 U+02BB U+2032 U+FF07 U+201B and the stand-ins " * U+201C U+201D U+2033 U+02B9 */
const APOSTROPHES = "'\u{2019}\u{02BC}`\u{00B4}\u{2018}\u{02BB}\u{2032}\u{FF07}\u{201B}\"*\u{201C}\u{201D}\u{2033}\u{02B9}";
const APOSTROPHE_INSIDE = new RegExp(`(?<=[\\p{L}\\p{N}])[${APOSTROPHES}](?=[\\p{L}\\p{N}])`, 'gu');

/** Cyrillic letter -> Latin look-alike (both lower case); plus the Ukrainian spelling variant ґ -> г. */
const CONFUSABLES: Readonly<Record<string, string>> = { а: 'a', е: 'e', і: 'i', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', ґ: 'г' };
const CONFUSABLE_RE = /[аеіорсухґ]/gu;

/** Comparison tokens (SPEC 4.3). */
export function tokenize(input: string): string[] {
  let s = cleanText(input).toLowerCase();
  s = s.replace(/[\p{M}\p{Cf}]/gu, '');
  s = s.replace(APOSTROPHE_INSIDE, '');
  s = s.replace(CONFUSABLE_RE, (c) => CONFUSABLES[c] ?? c);
  s = s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return s === '' ? [] : s.split(' ');
}

/** Stored in cards.foreign_key / cards.native_key; equality of keys defines "same text". */
export function compareKey(input: string): string {
  return tokenize(input).join(' ');
}

/** ä->ae, ö->oe, ü->ue, ß->ss. Input must already be lower case. */
export function foldGerman(s: string): string {
  return s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
}

/** ä->a, ö->o, ü->u, ß->ss: what a learner without a German keyboard types. Input must already be lower case. */
export function stripUmlauts(s: string): string {
  return s.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
}

/** Key used for substring search: compareKey + German folding. */
export function searchKey(input: string): string {
  return foldGerman(compareKey(input));
}

/** Majority script of the letters in `input`; 'other' on a tie or when there are no Latin/Cyrillic letters. */
export function detectScript(input: string): Script {
  const latin = (input.match(/\p{Script=Latin}/gu) ?? []).length;
  const cyrillic = (input.match(/\p{Script=Cyrillic}/gu) ?? []).length;
  if (cyrillic > latin) return 'cyrillic';
  if (latin > cyrillic) return 'latin';
  return 'other';
}

/**
 * A whole sentence rather than a word or a phrase: at least two words and a closing . ! or ?
 * («Ich bin krank.», «Pass auf!»). The word training asks words only; such cards stay in the list but are not asked.
 */
export function isSentence(text: string): boolean {
  const t = text.trim();
  return /[.!?]$/.test(t) && /\s/.test(t);
}
