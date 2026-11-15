// «Години»: the check of a time in words and in digits — the accepted answers, the traps with their targeted «why»,
// the soft reject ('retry') and the retype of the web.
import { describe, expect, it } from 'vitest';
import { checkItem, parseClockDigits, sameGrammarRetype } from '../src/grammar/check-item';
import { clockWhy } from '../src/grammar/clock/patterns';
import { clockPhrases } from '../src/grammar/clock/phrases';
import { clockTraps } from '../src/grammar/clock/traps';
import { sameGrammarAnswer } from '../src/grammar/check';
import { GRAMMAR_COPY } from '../src/grammar/copy';
import { getGrammarItem, getGrammarTopic } from '../src/grammar/topics';
import type { GrammarItem } from '../src/grammar/types';

const clock = getGrammarTopic('clock')!;
const item = (id: string): GrammarItem => {
  const found = getGrammarItem(id);
  if (found === null) throw new Error(`no item ${id}`);
  return found;
};
const check = (id: string, typed: string) => checkItem(item(id), typed, clock);

describe('a time in words (clock-face, informal)', () => {
  it('11:15: the phrase alone or in a sentence is right; digits are a retry', () => {
    expect(check('uz-k-1115-i', 'Viertel nach elf')).toEqual({ verdict: 'correct', transliterated: false });
    expect(check('uz-k-1115-i', 'Es ist Viertel nach elf.')).toEqual({ verdict: 'correct', transliterated: false });
    expect(check('uz-k-1115-i', 'es ist jetzt viertel nach elf')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-k-1115-i', 'Viertel nach elf vormittags')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-k-1115-i', 'viertel nach 11')).toEqual({ verdict: 'retry', transliterated: false, retryHint: GRAMMAR_COPY.writeInWords });
    expect(check('uz-k-1115-i', '11:15')).toMatchObject({ verdict: 'retry' });
  });

  it('11:30 «halb elf» is the hour + 1 trap', () => {
    const r = check('uz-k-1130-i', 'halb elf');
    expect(r.verdict).toBe('wrong');
    expect(r.trapWhy).toBe('halb = пів на НАСТУПНУ: halb zwölf — як «пів на дванадцяту».');
    expect(check('uz-k-1130-i', 'halb zwölf')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-k-1130-i', 'halb zwölf Uhr')).toMatchObject({ verdict: 'correct', note: "Uhr тут необов'язкове: halb zwölf." });
    expect(check('uz-k-1130-i', 'elf Uhr dreißig').trapWhy).toBe('Це офіційний формат. Розмовно: halb zwölf.');
  });

  it('11:57: kurz vor zwölf and «drei vor zwölf» are right; 8:25: fünf vor halb neun', () => {
    expect(check('uz-k-1157-i', 'kurz vor zwölf')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-k-1157-i', 'drei vor zwölf')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-k-1157-i', 'drei Minuten vor zwölf')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-k-0825-i', 'fünf vor halb neun')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-k-0825-i', 'fünf vor halb acht').trapWhy).toContain('пів на');
  });

  it('a 24-hour number in the informal register is a trap: «Viertel nach dreizehn»', () => {
    const r = check('uz-r-1310-i', 'zehn nach dreizehn');
    expect(r).toMatchObject({ verdict: 'wrong', trapWhy: 'Розмовно рахують до 12: zehn nach eins, не dreizehn.' });
    // a clock-face item of 13:xx does not exist with :15, the register one does not either: build the case from 16:15
    expect(check('uz-k-1615-i', 'Viertel nach sechzehn').trapWhy).toBe('Розмовно рахують до 12: Viertel nach vier, не sechzehn.');
  });

  it('nach counts from the CURRENT hour', () => {
    expect(check('uz-k-1115-i', 'Viertel nach zwölf').trapWhy).toBe('nach — після ПОТОЧНОЇ години: Viertel nach elf.');
  });

  it('a regional form is right, with a note', () => {
    expect(check('uz-k-1145-i', 'dreiviertel zwölf')).toEqual({
      verdict: 'correct', transliterated: false, note: 'Так кажуть регіонально (схід і південь Німеччини). Стандарт: Viertel vor zwölf.',
    });
  });

  it('a neighbouring phrase says which time it is', () => {
    expect(check('uz-k-1130-i', 'Viertel vor zwölf').trapWhy).toBe('«Viertel vor zwölf» — це 11:45. А тут 11:30: halb zwölf.');
  });

  it('folds ß and umlauts, but has no typo tolerance', () => {
    expect(check('uz-r-1130-o', 'elf Uhr dreissig')).toEqual({ verdict: 'correct', transliterated: true });
    expect(check('uz-k-0705-i', 'fuenf nach sieben')).toEqual({ verdict: 'correct', transliterated: true });
    expect(check('uz-k-0705-i', 'funf nach sieben').verdict).toBe('wrong');
  });
});

describe('a time in words (official)', () => {
  it('20:25: 24 hours; the 12-hour hour is the day-part trap', () => {
    expect(check('uz-r-2025-o', 'zwanzig Uhr fünfundzwanzig')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-r-2025-o', 'acht Uhr fünfundzwanzig')).toMatchObject({
      verdict: 'wrong', trapWhy: '🌆 abends → 20:25. Офіційно — 24 години: zwanzig Uhr fünfundzwanzig.',
    });
    expect(check('uz-r-2025-o', 'zwanzig Uhr fünf und zwanzig').trapWhy).toBe('Число пишеться одним словом: fünfundzwanzig.');
    expect(check('uz-r-2025-o', 'fünf vor halb neun').trapWhy).toBe('Це розмовний формат. Офіційно: zwanzig Uhr fünfundzwanzig.');
  });

  it('1:00 is «ein Uhr», not «eins Uhr»; 0:10 is «null Uhr zehn»', () => {
    expect(check('uz-k-0100-o', 'ein Uhr')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-k-0100-o', 'eins Uhr')).toMatchObject({ verdict: 'wrong', trapWhy: 'ein Uhr / einundzwanzig — без s.' });
    expect(check('uz-k-0100-o', 'ein Uhr null').trapWhy).toBe('Рівна година — без «null»: ein Uhr.');
    expect(check('uz-k-0010-o', 'null Uhr zehn')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-k-0010-o', 'zwölf Uhr zehn').trapWhy).toContain('Офіційно — 24 години');
  });

  it('17:40 «siebenzehn» and minutes 1–9 with «null» are targeted', () => {
    expect(check('uz-k-1740-o', 'siebenzehn Uhr vierzig')).toMatchObject({ verdict: 'wrong', trapWhy: 'siebzehn — без -en-: sieben → siebzehn.' });
    expect(check('uz-k-0909-o', 'neun Uhr null neun').trapWhy).toBe('Хвилини 1–9 без «null»: neun Uhr neun.');
    expect(check('uz-k-0000-o', 'Mitternacht')).toMatchObject({ verdict: 'correct' });
  });
});

describe('a time in digits (set-clock)', () => {
  it('reads every usual way of writing a time', () => {
    expect(parseClockDigits('8:30')).toEqual({ h: 8, m: 30 });
    expect(parseClockDigits('08:30')).toEqual({ h: 8, m: 30 });
    expect(parseClockDigits('8.30')).toEqual({ h: 8, m: 30 });
    expect(parseClockDigits('0830')).toEqual({ h: 8, m: 30 });
    expect(parseClockDigits('830')).toEqual({ h: 8, m: 30 });
    expect(parseClockDigits('8:30 Uhr')).toEqual({ h: 8, m: 30 });
    expect(parseClockDigits('24:00')).toEqual({ h: 0, m: 0 });
    for (const bad of ['24:01', '8:60', '25:00', '8:3', 'abc', '', '8:30:00']) expect(parseClockDigits(bad), bad).toBeNull();
  });

  it('official: one time, any spelling of it', () => {
    for (const typed of ['20:25', '2025', '20.25', '20:25 Uhr']) expect(check('uz-z-2025-o', typed), typed).toMatchObject({ verdict: 'correct' });
    expect(check('uz-z-2025-o', '8:25').verdict).toBe('wrong');
  });

  it('a wrong time says what it would be called', () => {
    const z = item('uz-z-0825-i');
    expect(z).toMatchObject({ exercise: 'set-clock', dayPart: null });
    expect(check('uz-z-0825-i', '9:30')).toEqual({
      verdict: 'wrong', transliterated: false, trapWhy: '09:30 — це «halb zehn». А «fünf vor halb neun» = 08:25.',
    });
    // a time without an informal phrase is named officially
    expect(check('uz-z-0825-i', '9:07').trapWhy).toBe('09:07 — це «neun Uhr sieben». А «fünf vor halb neun» = 08:25.');
  });

  it('informal without a tag: both 12-hour readings; with a tag: the one of the part of the day', () => {
    expect(check('uz-z-0825-i', '8:25')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-z-0825-i', '20:25')).toMatchObject({ verdict: 'correct' });
    const tagged = item('uz-z-0100-i');
    expect(tagged).toMatchObject({ dayPart: 'nachts' });
    expect(check('uz-z-0100-i', '1:00')).toMatchObject({ verdict: 'correct' });
    expect(check('uz-z-0100-i', '13:00').verdict).toBe('wrong');
  });

  it('kurz: every minute of the range', () => {
    // 11:02 is index 36 of the informal set-clock times: even, so tagged (vormittags)
    for (const typed of ['11:01', '11:02', '11:03', '11:04']) expect(check('uz-z-1102-i', typed), typed).toMatchObject({ verdict: 'correct' });
    expect(check('uz-z-1102-i', '11:05').verdict).toBe('wrong');
    expect(check('uz-z-1102-i', '23:02').verdict).toBe('wrong');
    // 17:58 is odd: no tag, both readings of the range
    for (const typed of ['17:56', '05:59', '5:58']) expect(check('uz-z-1758-i', typed), typed).toMatchObject({ verdict: 'correct' });
  });

  it('words where digits are asked are a retry', () => {
    expect(check('uz-z-0825-i', 'halb neun')).toEqual({ verdict: 'retry', transliterated: false, retryHint: GRAMMAR_COPY.writeInDigits });
  });
});

describe('sameGrammarRetype (the web retype after a wrong answer)', () => {
  it('compares times by value', () => {
    expect(sameGrammarRetype('8:25', '08:25')).toBe(true);
    expect(sameGrammarRetype('0825', '08:25')).toBe(true);
    expect(sameGrammarRetype('8:26', '08:25')).toBe(false);
    expect(sameGrammarRetype('halb', '08:25')).toBe(false);
  });

  it('ignores «Es ist», punctuation and commas of a sentence; folds umlauts', () => {
    expect(sameGrammarRetype('Es ist Viertel nach elf.', 'Viertel nach elf')).toBe(true);
    expect(sameGrammarRetype('nehmen sie platz bitte', 'Nehmen Sie Platz, bitte!')).toBe(true);
    expect(sameGrammarRetype('Raeum das Zimmer auf', 'Räum das Zimmer auf!')).toBe(true);
    expect(sameGrammarRetype('Nimm Wasser', 'Nimm das Wasser!')).toBe(false);
  });

  it('is sameGrammarAnswer for the forms of the old kinds', () => {
    for (const [typed, expected] of [['musst', 'musst'], ['mögt', 'moegt'], ['stehe ... auf', 'stehe auf'], ['muss', 'musst'], ['Muss', 'muss']]) {
      expect(sameGrammarRetype(typed!, expected!), `${typed} ${expected}`).toBe(sameGrammarAnswer(typed!, expected!));
    }
  });
});

describe('review fixes: «Minuten», optional «Uhr», digits that are no time', () => {
  /** A clock-face item at any informal time, built like the topic's own. */
  const at = (h: number, m: number): GrammarItem => {
    const phrases = clockPhrases(h, m, 'informal')!;
    return { ...item('uz-k-1130-i'), h, m, answer: phrases.main, alternatives: phrases.accepted, traps: clockTraps(h, m, 'informal') } as GrammarItem;
  };
  const say = (h: number, m: number, typed: string) => checkItem(at(h, m), typed, clock);

  it('the five-minute phrases may carry «Minuten»', () => {
    expect(say(11, 5, 'fünf Minuten nach elf').verdict).toBe('correct');
    expect(say(11, 50, 'zehn Minuten vor zwölf').verdict).toBe('correct');
    expect(say(11, 20, 'zwanzig Minuten nach elf').verdict).toBe('correct');
    expect(say(11, 20, 'zehn Minuten vor halb zwölf').verdict).toBe('correct');
    expect(say(11, 25, 'fünf Minuten vor halb zwölf').verdict).toBe('correct');
    expect(say(11, 35, 'fünf Minuten nach halb zwölf').verdict).toBe('correct');
    expect(say(11, 40, 'zehn Minuten nach halb zwölf').verdict).toBe('correct');
    expect(say(11, 5, 'fünf Minuten nach zwölf').trapWhy).toBe('nach — після ПОТОЧНОЇ години: fünf nach elf.');
  });

  it('«Uhr» after kurz, halb and Viertel is right (with a note); after zwanzig nach it is a trap', () => {
    expect(say(11, 2, 'kurz nach elf Uhr')).toMatchObject({ verdict: 'correct', note: "Uhr тут необов'язкове: kurz nach elf." });
    expect(say(11, 15, 'Viertel nach elf Uhr').verdict).toBe('correct');
    expect(say(0, 30, 'halb ein Uhr').verdict).toBe('correct');
    expect(say(0, 30, 'halb eins Uhr').verdict).toBe('wrong');
    expect(say(11, 20, 'zwanzig nach elf Uhr')).toMatchObject({ verdict: 'wrong', trapWhy: 'Після «zwanzig nach» Uhr зазвичай не кажуть: zwanzig nach elf.' });
  });

  it('the official «Чому» of 01:01 does not contradict its answer', () => {
    expect(clockWhy(1, 1, 'official')).toBe('Офіційно: година + Uhr + хвилини: 01:01 = ein Uhr eins. (година — ein Uhr, не eins Uhr)');
  });

  it('digits that are no time are a retry, not a wrong answer', () => {
    expect(check('uz-z-0825-i', '83:0')).toEqual({ verdict: 'retry', transliterated: false, retryHint: GRAMMAR_COPY.writeInDigits });
    expect(check('uz-z-0825-i', '825')).toMatchObject({ verdict: 'correct' });
  });
});
