// The German phrases of a time, informal (halb, Viertel, vor/nach, 12-hour) and official (24-hour, «Uhr» + minutes).
// Generated: content gives times as 'HH:MM' only. «Viertel» is capitalised, every other word is lower case.
import type { ClockVariant } from '../types';
import { germanNumber, hourWordOfficial } from './numbers';

/** The accepted phrases of a time in one variant: the main one (shown), the other accepted ones, the regional ones. */
export interface ClockPhrases {
  main: string;
  accepted: string[];
  /** right, but regional: accepted with a note (ItemTrap.accept) */
  regional: string[];
}

/** Which hour an informal phrase names: the current one (H), the next one (N), or none («Mitternacht»). */
export type HourRef = 'H' | 'N' | null;

/** One informal phrase as a structure: `before` + the hour word + `after`; the traps rebuild it with other hours. */
export interface InformalForm {
  before: string;
  hour: HourRef;
  after: string;
  kind: 'main' | 'accepted' | 'regional';
}

/** 'HH:MM' of a 24-hour time. */
export const digitalOf = (h: number, m: number): string => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

/** The dial hour 1..12 of a 24-hour hour (any integer, taken mod 24). */
export const dialOf = (h: number): number => (((h % 12) + 12) % 12) || 12;

/** The informal word of a dial hour: «eins» alone, «ein» before «Uhr». */
export function informalHourWord(dial: number, beforeUhr: boolean): string {
  if (dial === 1) return beforeUhr ? 'ein' : 'eins';
  return germanNumber(dial);
}

/** The text of an informal form with the given dial hour in its slot. */
export function renderInformal(form: InformalForm, dial: number): string {
  if (form.hour === null) return form.before;
  return `${form.before}${informalHourWord(dial, form.after.startsWith(' Uhr'))}${form.after}`;
}

/** The dial hour an informal form of the time h:mm names. */
export const formDial = (form: InformalForm, h: number): number => (form.hour === 'N' ? dialOf(h + 1) : dialOf(h));

/** «eine Minute» for 1, else «zwei», «drei» … (the minutes of the kurz phrases). */
const minutesWord = (k: number, withNoun: boolean): string =>
  k === 1 ? 'eine Minute' : withNoun ? `${germanNumber(k)} Minuten` : germanNumber(k);

/** The informal forms of a time (main first), or null when the minute has no standard informal phrase (11:07). */
export function informalForms(h: number, m: number): InformalForm[] | null {
  const f = (before: string, hour: HourRef, kind: InformalForm['kind'], after = ''): InformalForm => ({ before, hour, after, kind });
  /** «<k> nach H», «<k> Minuten nach H» (k = 1: «eine Minute nach H» only) */
  const counted = (k: number, rest: string, hour: HourRef): InformalForm[] =>
    k === 1
      ? [f(`eine Minute ${rest}`, hour, 'accepted')]
      : [f(`${minutesWord(k, false)} ${rest}`, hour, 'accepted'), f(`${minutesWord(k, true)} ${rest}`, hour, 'accepted')];
  /** «fünf Minuten nach H», «zehn Minuten vor halb N»: the five-minute phrases with the noun (accepted) */
  const minutes = (k: number, rest: string, hour: HourRef): InformalForm => f(`${minutesWord(k, true)} ${rest}`, hour, 'accepted');
  switch (m) {
    case 0:
      return [
        f('', 'H', 'main'),
        f('', 'H', 'accepted', ' Uhr'),
        ...(h === 0 ? [f('Mitternacht', null, 'accepted')] : []),
        ...(h === 12 ? [f('Mittag', null, 'accepted')] : []),
      ];
    case 5: return [f('fünf nach ', 'H', 'main'), minutes(5, 'nach ', 'H')];
    case 10: return [f('zehn nach ', 'H', 'main'), minutes(10, 'nach ', 'H')];
    case 15: return [f('Viertel nach ', 'H', 'main'), f('viertel ', 'N', 'regional')];
    case 20: return [f('zwanzig nach ', 'H', 'main'), f('zehn vor halb ', 'N', 'accepted'), minutes(20, 'nach ', 'H'), minutes(10, 'vor halb ', 'N')];
    case 25: return [f('fünf vor halb ', 'N', 'main'), minutes(5, 'vor halb ', 'N')];
    case 30: return [f('halb ', 'N', 'main')];
    case 35: return [f('fünf nach halb ', 'N', 'main'), minutes(5, 'nach halb ', 'N')];
    case 40: return [f('zwanzig vor ', 'N', 'main'), f('zehn nach halb ', 'N', 'accepted'), minutes(20, 'vor ', 'N'), minutes(10, 'nach halb ', 'N')];
    case 45: return [f('Viertel vor ', 'N', 'main'), f('dreiviertel ', 'N', 'regional')];
    case 50: return [f('zehn vor ', 'N', 'main'), minutes(10, 'vor ', 'N')];
    case 55: return [f('fünf vor ', 'N', 'main'), minutes(5, 'vor ', 'N')];
  }
  if (m >= 1 && m <= 4) return [f('kurz nach ', 'H', 'main'), ...counted(m, 'nach ', 'H')];
  if (m >= 56 && m <= 59) return [f('kurz vor ', 'N', 'main'), ...counted(60 - m, 'vor ', 'N')];
  if (m >= 26 && m <= 29) return [f('kurz vor halb ', 'N', 'main'), ...counted(30 - m, 'vor halb ', 'N')];
  if (m >= 31 && m <= 34) return [f('kurz nach halb ', 'N', 'main'), ...counted(m - 30, 'nach halb ', 'N')];
  return null;
}

/** The official phrase: «<hour> Uhr» on the hour, else «<hour> Uhr <minutes>» («elf Uhr eins», «null Uhr zehn»). */
export function officialMain(h: number, m: number): string {
  return m === 0 ? `${hourWordOfficial(h)} Uhr` : `${hourWordOfficial(h)} Uhr ${germanNumber(m)}`;
}

/**
 * The phrases of h:mm (h 0..23, m 0..59) in a variant; null when the variant has no standard phrase for it (informal
 * 11:07). Informal: 12-hour, minutes ≥ 25 name the NEXT hour (halb zwölf = 11:30). Official: 24-hour.
 */
export function clockPhrases(h: number, m: number, variant: ClockVariant): ClockPhrases | null {
  if (variant === 'official') {
    const accepted = h === 0 && m === 0 ? ['Mitternacht', 'vierundzwanzig Uhr'] : [];
    return { main: officialMain(h, m), accepted, regional: [] };
  }
  const forms = informalForms(h, m);
  if (forms === null) return null;
  const text = (form: InformalForm): string => renderInformal(form, formDial(form, h));
  return {
    main: text(forms.find((form) => form.kind === 'main')!),
    accepted: forms.filter((form) => form.kind === 'accepted').map(text),
    regional: forms.filter((form) => form.kind === 'regional').map(text),
  };
}

/** The display sentence of a phrase: «Es ist halb zwölf.» */
export const clockSentence = (phrase: string): string => `Es ist ${phrase}.`;
