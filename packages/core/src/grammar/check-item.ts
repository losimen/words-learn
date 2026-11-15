// The checker of every grammar item. The old kinds go through checkForm unchanged; the new ones are data-driven: an item
// carries its accepted answers, its known wrong answers (traps) and its normaliser (item.check). A third verdict,
// 'retry', is a soft reject (digits in a words exercise, words or no time in the digits one): nothing is recorded, the round does
// not move, the expected answer is not revealed.
import { foldGerman } from '../text';
import { checkForm, sameGrammarAnswer } from './check';
import { clockPhrases, digitalOf } from './clock/phrases';
import { GRAMMAR_COPY } from './copy';
import { normalizeItemAnswer } from './normalize';
import { expectationOf } from './topics';
import type { ClockVariant, GrammarItem, GrammarTopic, ItemCheckMode, OtherForm } from './types';

export type ItemVerdict = 'correct' | 'wrong' | 'retry';

export interface ItemCheckResult {
  verdict: ItemVerdict;
  /** true iff correct only after ä/ae, ö/oe, ü/ue, ß/ss folding */
  transliterated: boolean;
  otherForm?: OtherForm;
  /** the targeted feedback of a matched trap (or of a wrong time in digits) */
  trapWhy?: string;
  /** the note of an answer accepted with a remark (a regional form) */
  note?: string;
  /** retry: what to change (GRAMMAR_COPY.writeInWords / writeInDigits) */
  retryHint?: string;
}

const CLOCK_DIGITS = /^\d{2}:\d{2}$/u;

/**
 * A time in digits as a learner types it: «8:30», «08:30», «8.30», «0830», «830», «8:30 Uhr». Hours 0..24 (24:00 is
 * 0:00), minutes 00..59. Null for anything else.
 */
export function parseClockDigits(typed: string): { h: number; m: number } | null {
  const s = typed.trim().toLowerCase().replace(/\s*uhr$/u, '').trim();
  const match = /^(\d{1,2})[:.](\d{2})$/u.exec(s) ?? /^(\d{1,2})(\d{2})$/u.exec(s);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2]);
  if (m > 59 || h > 24) return null;
  if (h === 24) {
    if (m !== 0) return null;
    h = 0;
  }
  return { h, m };
}

/** The phrase of a time in a variant, or the official one when the variant has none (informal 11:07). */
function phraseOf(h: number, m: number, variant: ClockVariant): string {
  return (clockPhrases(h, m, variant) ?? clockPhrases(h, m, 'official')!).main;
}

/** «Постав годинник»: digits only; a wrong time says what it would be called. */
function checkDigits(item: GrammarItem, typed: string): ItemCheckResult {
  if (!/[0-9]/u.test(typed)) return { verdict: 'retry', transliterated: false, retryHint: GRAMMAR_COPY.writeInDigits };
  const time = parseClockDigits(typed);
  // digits that are no time («83:0», «25:00») are a typo, not an answer: nothing is recorded
  if (time === null) return { verdict: 'retry', transliterated: false, retryHint: GRAMMAR_COPY.writeInDigits };
  const digital = digitalOf(time.h, time.m);
  if ([item.answer, ...item.alternatives].includes(digital)) return { verdict: 'correct', transliterated: false };
  if (item.exercise !== 'set-clock') return { verdict: 'wrong', transliterated: false };
  const asked = clockPhrases(item.h, item.m, item.variant)!.main;
  return {
    verdict: 'wrong',
    transliterated: false,
    trapWhy: `${digital} — це «${phraseOf(time.h, time.m, item.variant)}». А «${asked}» = ${item.answer}.`,
  };
}

/**
 * Checks a typed answer of an item. Matching order: the accepted answers exactly (after the item's normaliser), then
 * folded (ä = ae …, transliterated), then the traps (exactly, then folded): an `accept` trap is right with its note,
 * any other is wrong with its why. No typo tolerance: «funf» is wrong (only ü → ue folds).
 */
export function checkItem(item: GrammarItem, typed: string, topic: GrammarTopic): ItemCheckResult {
  const mode: ItemCheckMode = item.check ?? 'form';
  if (mode === 'form') return checkForm(typed, expectationOf(item), topic.verbs);
  if (mode === 'clock-digits') return checkDigits(item, typed);

  const norm = (s: string): string => normalizeItemAnswer(mode, s, item.variant);
  const a = norm(typed);
  if (mode === 'clock-words' && /[0-9]/u.test(a)) return { verdict: 'retry', transliterated: false, retryHint: GRAMMAR_COPY.writeInWords };

  const answers = [item.answer, ...item.alternatives].map(norm);
  if (answers.includes(a)) return { verdict: 'correct', transliterated: false };
  const folded = foldGerman(a);
  if (answers.some((x) => foldGerman(x) === folded)) return { verdict: 'correct', transliterated: true };

  const traps = item.traps ?? [];
  const hit = traps.find((t) => norm(t.text) === a) ?? traps.find((t) => foldGerman(norm(t.text)) === folded);
  if (hit === undefined) return { verdict: 'wrong', transliterated: false };
  if (hit.accept === true) return { verdict: 'correct', transliterated: false, note: hit.why };
  return {
    verdict: 'wrong',
    transliterated: false,
    trapWhy: hit.why,
    ...(hit.otherForm === undefined ? {} : { otherForm: hit.otherForm }),
  };
}

/**
 * The retype check of the web after a wrong answer: the typed text against the expected one. A time in digits
 * compares the parsed times; a sentence ignores punctuation, commas and a leading «Es ist»; a form (the old kinds) is
 * sameGrammarAnswer.
 */
export function sameGrammarRetype(typed: string, expected: string): boolean {
  if (CLOCK_DIGITS.test(expected)) {
    const a = parseClockDigits(typed);
    const b = parseClockDigits(expected);
    return a !== null && b !== null && a.h === b.h && a.m === b.m;
  }
  if (sameGrammarAnswer(typed, expected)) return true;
  const strip = (s: string): string => foldGerman(normalizeItemAnswer('clock-words', s));
  return /\s/u.test(expected.trim()) && strip(typed) === strip(expected);
}

/** The time of a clock item as the verdict shows it: both phrasings, the variant asked, the learner's time in digits. */
export interface ItemAnswerDetail {
  time: {
    digital: string;
    h: number;
    m: number;
    informal: string | null;
    official: string;
    variant: ClockVariant;
    typed: { h: number; m: number } | null;
  } | null;
  row: number | null;
  decisive: number | null;
  distractors: string[];
}

/** The detail of a verdict: the time of a clock item (`typed` for «Постав годинник»), the row, the decisive line. Null otherwise. */
export function answerDetailOf(item: GrammarItem, typed: string | null): ItemAnswerDetail | null {
  switch (item.exercise) {
    case 'clock-face':
    case 'set-clock':
    case 'register':
    case 'timetable':
    case 'dialogue': {
      const time = {
        digital: digitalOf(item.h, item.m),
        h: item.h,
        m: item.m,
        informal: clockPhrases(item.h, item.m, 'informal')?.main ?? null,
        official: clockPhrases(item.h, item.m, 'official')!.main,
        variant: item.variant,
        typed: item.exercise === 'set-clock' && typed !== null ? parseClockDigits(typed) : null,
      };
      return {
        time,
        row: item.exercise === 'timetable' ? item.row : null,
        decisive: item.exercise === 'dialogue' ? item.decisive : null,
        distractors: item.exercise === 'dialogue' ? [...item.distractors] : [],
      };
    }
    default:
      return null;
  }
}
