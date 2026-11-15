// The patterns of «Години»: the form key of a time (the unit of the weak forms), its Ukrainian label, and the «Чому»
// line of a time. Informal times are grouped by how the phrase is built (halb, Viertel vor …); official times by hour,
// because the hour word (null, ein, dreizehn … dreiundzwanzig) is what goes wrong there.
import type { ClockVariant } from '../types';
import { germanNumber } from './numbers';
import { clockPhrases, dialOf, digitalOf, informalHourWord } from './phrases';

/** «пів на …»: the feminine accusative ordinal of a dial hour 1..12. */
const ORDINALS = [
  'першу', 'другу', 'третю', 'четверту', "п'яту", 'шосту', 'сьому', 'восьму', "дев'яту", 'десяту', 'одинадцяту', 'дванадцяту',
] as const;

/** «пів на {ordinal}»: the ordinal of a dial hour (1..12). */
export const ordinalUk = (dial: number): string => ORDINALS[dial - 1]!;

/** The kurz ranges: the minutes «kurz nach / vor (halb)» stands for. */
const KURZ: ReadonlyArray<{ key: string; from: number; to: number }> = [
  { key: 'i:kurz-nach', from: 1, to: 4 },
  { key: 'i:kurz-vor-halb', from: 26, to: 29 },
  { key: 'i:kurz-nach-halb', from: 31, to: 34 },
  { key: 'i:kurz-vor', from: 56, to: 59 },
];

const FIVE_MINUTE_KEYS: Readonly<Record<number, string>> = {
  0: 'i:voll', 5: 'i:fuenf-nach', 10: 'i:zehn-nach', 15: 'i:viertel-nach', 20: 'i:zwanzig-nach', 25: 'i:fuenf-vor-halb',
  30: 'i:halb', 35: 'i:fuenf-nach-halb', 40: 'i:zwanzig-vor', 45: 'i:viertel-vor', 50: 'i:zehn-vor', 55: 'i:fuenf-vor',
};

/** The minutes of the kurz range a minute is in, or null for a minute outside the kurz ranges. */
export function kurzRangeOf(m: number): { from: number; to: number } | null {
  const range = KURZ.find((k) => m >= k.from && m <= k.to);
  return range === undefined ? null : { from: range.from, to: range.to };
}

/** The pattern key of a time: 'i:halb' (informal, by minute) or 'o:h:17' (official, by hour); null without a phrase. */
export function clockPatternKey(h: number, m: number, variant: ClockVariant): string | null {
  if (variant === 'official') return `o:h:${h}`;
  return FIVE_MINUTE_KEYS[m] ?? KURZ.find((k) => m >= k.from && m <= k.to)?.key ?? null;
}

/** Ukrainian labels of the informal patterns and the minute of their example (always around 11 o'clock). */
const INFORMAL_LABELS: Readonly<Record<string, { label: string; m: number }>> = {
  'i:voll': { label: 'рівна година · H / H Uhr', m: 0 },
  'i:fuenf-nach': { label: 'fünf nach · 5 хв після', m: 5 },
  'i:zehn-nach': { label: 'zehn nach · 10 хв після', m: 10 },
  'i:viertel-nach': { label: 'Viertel nach · чверть після', m: 15 },
  'i:zwanzig-nach': { label: 'zwanzig nach · 20 хв після', m: 20 },
  'i:fuenf-vor-halb': { label: 'fünf vor halb · 5 хв до «пів на»', m: 25 },
  'i:halb': { label: 'halb · пів на наступну', m: 30 },
  'i:fuenf-nach-halb': { label: 'fünf nach halb · 5 хв після «пів на»', m: 35 },
  'i:zwanzig-vor': { label: 'zwanzig vor · за 20 хв', m: 40 },
  'i:viertel-vor': { label: 'Viertel vor · за чверть', m: 45 },
  'i:zehn-vor': { label: 'zehn vor · за 10 хв', m: 50 },
  'i:fuenf-vor': { label: 'fünf vor · за 5 хв', m: 55 },
  'i:kurz-nach': { label: 'kurz nach · щойно після', m: 2 },
  'i:kurz-vor-halb': { label: 'kurz vor halb · ось-ось «пів на»', m: 28 },
  'i:kurz-nach-halb': { label: 'kurz nach halb · щойно після «пів на»', m: 32 },
  'i:kurz-vor': { label: 'kurz vor · ось-ось наступна', m: 58 },
};

/**
 * The weak-form label of a pattern key and its example: 'i:halb' → «halb · пів на наступну» / «halb zwölf = 11:30»;
 * 'o:h:17' → «17 Uhr» / «siebzehn». An unknown key is shown as it is.
 */
export function describeClockForm(verb: string): { label: string; form: string } {
  const official = /^o:h:(\d{1,2})$/u.exec(verb);
  if (official) {
    const h = Number(official[1]);
    return { label: `${h} Uhr`, form: h === 1 ? 'ein' : germanNumber(h) };
  }
  const informal = INFORMAL_LABELS[verb];
  if (informal === undefined) return { label: verb, form: verb };
  const phrase = clockPhrases(11, informal.m, 'informal')!.main;
  const kurz = kurzRangeOf(informal.m);
  const time = kurz === null ? `11:${String(informal.m).padStart(2, '0')}` : `11:${String(kurz.from).padStart(2, '0')}–11:${String(kurz.to).padStart(2, '0')}`;
  return { label: informal.label, form: `${phrase} = ${time}` };
}

/** The «Чому» line of a time in a variant (≤ 120 characters); '' for a time without a phrase. */
export function clockWhy(h: number, m: number, variant: ClockVariant): string {
  const phrases = clockPhrases(h, m, variant);
  if (phrases === null) return '';
  const { main } = phrases;
  if (variant === 'official') {
    const suffix = m === 0 ? ' (рівна година — без хвилин)' : h === 0 ? ' (після півночі — null Uhr)' : h === 1 ? ' (година — ein Uhr, не eins Uhr)' : '';
    return `Офіційно: година + Uhr + хвилини: ${digitalOf(h, m)} = ${main}.${suffix}`;
  }
  const H = informalHourWord(dialOf(h), false);
  const N = informalHourWord(dialOf(h + 1), false);
  const ord = ordinalUk(dialOf(h + 1));
  if (kurzRangeOf(m) !== null) return `1–4 хв після/до — kurz nach/vor: ${main}.`;
  switch (m) {
    case 0: return `Рівна година — просто число або + Uhr: ${H} / ${informalHourWord(dialOf(h), true)} Uhr.`;
    case 20: return `20 хв: zwanzig nach ${H} = zehn vor halb ${N}.`;
    case 25: return `25 хв = за 5 хв до «пів на ${ord}»: fünf vor halb ${N}.`;
    case 30: return `30 хв = halb + НАСТУПНА година: halb ${N} — «пів на ${ord}».`;
    case 35: return `35 хв = 5 хв після «пів на ${ord}»: fünf nach halb ${N}.`;
    case 40: return `40 хв = 20 до наступної: zwanzig vor ${N} = zehn nach halb ${N}.`;
    case 45: return `45 хв = Viertel vor + НАСТУПНА година: Viertel vor ${N}.`;
    case 50:
    case 55: return `${60 - m} хв до наступної години: ${main}.`;
    default: return `${m} хв після — nach + поточна година: ${main}.`;
  }
}
