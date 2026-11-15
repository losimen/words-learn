// «Години»: the German number words, the parts of the day and the phrases of a time in both registers.
import { describe, expect, it } from 'vitest';
import { dayPartOf, fromDialAndPart } from '../src/grammar/clock/daypart';
import { germanNumber, hourWordOfficial, NUMBER_MISSPELLINGS, numberMisspellings } from '../src/grammar/clock/numbers';
import { clockPatternKey, clockWhy, describeClockForm } from '../src/grammar/clock/patterns';
import { clockPhrases, clockSentence } from '../src/grammar/clock/phrases';
import type { DayPart } from '../src/grammar/types';

describe('germanNumber', () => {
  it('spells 0..59 as one word, units before tens, «ein» in a compound', () => {
    const table: Record<number, string> = {
      0: 'null', 1: 'eins', 2: 'zwei', 6: 'sechs', 7: 'sieben', 11: 'elf', 12: 'zwölf', 13: 'dreizehn', 16: 'sechzehn',
      17: 'siebzehn', 19: 'neunzehn', 20: 'zwanzig', 21: 'einundzwanzig', 26: 'sechsundzwanzig', 27: 'siebenundzwanzig',
      30: 'dreißig', 31: 'einunddreißig', 40: 'vierzig', 45: 'fünfundvierzig', 50: 'fünfzig', 59: 'neunundfünfzig',
    };
    for (const [n, word] of Object.entries(table)) expect(germanNumber(Number(n)), n).toBe(word);
    for (let n = 0; n < 60; n++) expect(germanNumber(n)).toMatch(/^[a-zäöüß]+$/);
    expect(() => germanNumber(60)).toThrow();
    expect(() => germanNumber(-1)).toThrow();
  });

  it('the official hour word of 1 is «ein»; the rest are the numbers', () => {
    expect(hourWordOfficial(1)).toBe('ein');
    expect(hourWordOfficial(0)).toBe('null');
    expect(hourWordOfficial(21)).toBe('einundzwanzig');
    expect(hourWordOfficial(17)).toBe('siebzehn');
  });

  it('knows the typical misspellings, each with a reason', () => {
    expect(numberMisspellings('siebzehn').map((m) => m.text)).toEqual(['siebenzehn']);
    expect(numberMisspellings('sechzehn').map((m) => m.text)).toEqual(['sechszehn']);
    expect(numberMisspellings('dreißig').map((m) => m.text)).toEqual(['dreizig']);
    expect(numberMisspellings('einundzwanzig').map((m) => m.text)).toEqual(['ein und zwanzig', 'einsundzwanzig']);
    expect(numberMisspellings('fünfundzwanzig')[0]!.why).toBe('Число пишеться одним словом: fünfundzwanzig.');
    expect(NUMBER_MISSPELLINGS.has('elf')).toBe(false);
    for (const list of NUMBER_MISSPELLINGS.values()) for (const m of list) expect(m.why).not.toBe('');
  });
});

describe('dayPartOf', () => {
  it('splits the day into parts shorter than 12 hours', () => {
    const parts: DayPart[] = Array.from({ length: 24 }, (_, h) => dayPartOf(h));
    expect(parts.slice(0, 5)).toEqual(Array(5).fill('nachts'));
    expect(parts.slice(5, 10)).toEqual(Array(5).fill('morgens'));
    expect(parts.slice(10, 12)).toEqual(['vormittags', 'vormittags']);
    expect(parts.slice(12, 14)).toEqual(['mittags', 'mittags']);
    expect(parts.slice(14, 18)).toEqual(Array(4).fill('nachmittags'));
    expect(parts.slice(18, 22)).toEqual(Array(4).fill('abends'));
    expect(parts.slice(22)).toEqual(['nachts', 'nachts']);
  });

  it('a dial hour and its part name exactly one 24-hour time', () => {
    for (let h = 0; h < 24; h++) {
      const dial = h % 12 || 12;
      expect(fromDialAndPart(dial, dayPartOf(h)), `${h}`).toBe(h);
    }
  });
});

describe('clockPhrases: informal', () => {
  it('every five-minute step of the day has a main phrase', () => {
    for (let h = 0; h < 24; h++) {
      for (let m = 0; m < 60; m += 5) {
        const p = clockPhrases(h, m, 'informal');
        expect(p, `${h}:${m}`).not.toBeNull();
        expect(p!.main).toMatch(/^[A-Za-zäöüß ]+$/);
      }
    }
  });

  it('minutes from 25 on name the NEXT hour (halb zwölf = 11:30)', () => {
    expect(clockPhrases(11, 20, 'informal')!.main).toBe('zwanzig nach elf');
    expect(clockPhrases(11, 25, 'informal')!.main).toBe('fünf vor halb zwölf');
    expect(clockPhrases(11, 30, 'informal')!.main).toBe('halb zwölf');
    expect(clockPhrases(11, 35, 'informal')!.main).toBe('fünf nach halb zwölf');
    expect(clockPhrases(11, 40, 'informal')).toEqual({ main: 'zwanzig vor zwölf', accepted: ['zehn nach halb zwölf', 'zwanzig Minuten vor zwölf', 'zehn Minuten nach halb zwölf'], regional: [] });
    expect(clockPhrases(11, 45, 'informal')).toEqual({ main: 'Viertel vor zwölf', accepted: [], regional: ['dreiviertel zwölf'] });
    expect(clockPhrases(11, 15, 'informal')).toEqual({ main: 'Viertel nach elf', accepted: [], regional: ['viertel zwölf'] });
    expect(clockPhrases(9, 20, 'informal')!.accepted).toEqual(['zehn vor halb zehn', 'zwanzig Minuten nach neun', 'zehn Minuten vor halb zehn']);
    expect(clockPhrases(8, 25, 'informal')!.main).toBe('fünf vor halb neun');
  });

  it('wraps around twelve and midnight, 12-hour words only', () => {
    expect(clockPhrases(12, 45, 'informal')!.main).toBe('Viertel vor eins');
    expect(clockPhrases(0, 30, 'informal')!.main).toBe('halb eins');
    expect(clockPhrases(23, 55, 'informal')!.main).toBe('fünf vor zwölf');
    expect(clockPhrases(18, 30, 'informal')!.main).toBe('halb sieben');
    expect(clockPhrases(0, 0, 'informal')).toEqual({ main: 'zwölf', accepted: ['zwölf Uhr', 'Mitternacht'], regional: [] });
    expect(clockPhrases(12, 0, 'informal')).toEqual({ main: 'zwölf', accepted: ['zwölf Uhr', 'Mittag'], regional: [] });
  });

  it('one o\'clock is «eins» alone and «ein Uhr» with Uhr', () => {
    expect(clockPhrases(1, 0, 'informal')).toEqual({ main: 'eins', accepted: ['ein Uhr'], regional: [] });
    expect(clockPhrases(13, 0, 'informal')!.main).toBe('eins');
    expect(clockPhrases(12, 30, 'informal')!.main).toBe('halb eins');
  });

  it('kurz: 1–4 minutes around the full and the half hour', () => {
    expect(clockPhrases(11, 2, 'informal')).toEqual({ main: 'kurz nach elf', accepted: ['zwei nach elf', 'zwei Minuten nach elf'], regional: [] });
    expect(clockPhrases(7, 1, 'informal')!.accepted).toEqual(['eine Minute nach sieben']);
    expect(clockPhrases(11, 57, 'informal')).toEqual({ main: 'kurz vor zwölf', accepted: ['drei vor zwölf', 'drei Minuten vor zwölf'], regional: [] });
    expect(clockPhrases(8, 27, 'informal')!.main).toBe('kurz vor halb neun');
    expect(clockPhrases(8, 27, 'informal')!.accepted).toEqual(['drei vor halb neun', 'drei Minuten vor halb neun']);
    expect(clockPhrases(10, 32, 'informal')!.main).toBe('kurz nach halb elf');
  });

  it('a minute without a standard informal phrase has none', () => {
    for (const m of [6, 7, 13, 18, 22, 38, 44, 47, 53]) expect(clockPhrases(11, m, 'informal'), `${m}`).toBeNull();
    expect(clockPatternKey(11, 7, 'informal')).toBeNull();
  });
});

describe('clockPhrases: official', () => {
  it('is 24-hour: the hour, «Uhr», the minutes', () => {
    expect(clockPhrases(20, 25, 'official')!.main).toBe('zwanzig Uhr fünfundzwanzig');
    expect(clockPhrases(17, 40, 'official')!.main).toBe('siebzehn Uhr vierzig');
    expect(clockPhrases(0, 10, 'official')!.main).toBe('null Uhr zehn');
    expect(clockPhrases(11, 1, 'official')!.main).toBe('elf Uhr eins');
    expect(clockPhrases(9, 9, 'official')!.main).toBe('neun Uhr neun');
  });

  it('a full hour has no minutes; one o\'clock is «ein Uhr», 21 is «einundzwanzig Uhr»; midnight has its alternatives', () => {
    expect(clockPhrases(1, 0, 'official')).toEqual({ main: 'ein Uhr', accepted: [], regional: [] });
    expect(clockPhrases(21, 0, 'official')!.main).toBe('einundzwanzig Uhr');
    expect(clockPhrases(1, 5, 'official')!.main).toBe('ein Uhr fünf');
    expect(clockPhrases(0, 0, 'official')).toEqual({ main: 'null Uhr', accepted: ['Mitternacht', 'vierundzwanzig Uhr'], regional: [] });
  });

  it('every minute of the day has an official phrase', () => {
    for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) expect(clockPhrases(h, m, 'official')).not.toBeNull();
  });
});

describe('the patterns and the «Чому» lines', () => {
  it('keys a time by its pattern (informal) or its hour (official)', () => {
    expect(clockPatternKey(11, 30, 'informal')).toBe('i:halb');
    expect(clockPatternKey(23, 45, 'informal')).toBe('i:viertel-vor');
    expect(clockPatternKey(7, 3, 'informal')).toBe('i:kurz-nach');
    expect(clockPatternKey(17, 40, 'official')).toBe('o:h:17');
  });

  it('labels the patterns in Ukrainian with an example', () => {
    expect(describeClockForm('i:halb')).toEqual({ label: 'halb · пів на наступну', form: 'halb zwölf = 11:30' });
    expect(describeClockForm('i:viertel-vor').label).toBe('Viertel vor · за чверть');
    expect(describeClockForm('o:h:17')).toEqual({ label: '17 Uhr', form: 'siebzehn' });
    expect(describeClockForm('o:h:1')).toEqual({ label: '1 Uhr', form: 'ein' });
    expect(describeClockForm('i:kurz-vor').form).toBe('kurz vor zwölf = 11:56–11:59');
  });

  it('explains every time in at most 120 characters', () => {
    for (let h = 0; h < 24; h++) {
      for (let m = 0; m < 60; m++) {
        for (const variant of ['informal', 'official'] as const) {
          if (clockPhrases(h, m, variant) === null) continue;
          const why = clockWhy(h, m, variant);
          expect(why.length, `${h}:${m} ${variant}`).toBeGreaterThan(10);
          expect([...why].length, `${h}:${m} ${variant}`).toBeLessThanOrEqual(120);
        }
      }
    }
    expect(clockWhy(11, 30, 'informal')).toBe('30 хв = halb + НАСТУПНА година: halb zwölf — «пів на дванадцяту».');
    expect(clockWhy(0, 10, 'official')).toBe('Офіційно: година + Uhr + хвилини: 00:10 = null Uhr zehn. (після півночі — null Uhr)');
  });

  it('a phrase in a sentence: «Es ist halb zwölf.»', () => {
    expect(clockSentence('halb zwölf')).toBe('Es ist halb zwölf.');
  });
});
