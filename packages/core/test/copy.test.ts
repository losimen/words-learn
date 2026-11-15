// SPEC 4.8 - shared copy (copy.ts).
// Tables T16, T18 and T19: every row of the document is one test, numbered like the row. Then the sanity checks of 4.8.
import { describe, expect, it } from 'vitest';
import {
  ADD_ERROR_COPY, ADD_REPORT_COPY, ANSWER_FORMS, AddErrorCodeSchema, CARD_FORMS, DAY_FORMS, FEEDBACK_COPY, HELP_SECTIONS, MODE_ORDER, ModeSchema,
  countUk, directionLabel, directionMarker, langName, levelChangeCopy, modeHint, modeLabel, pluralUk, queueLine, verdictCopy,
  type VerdictCopyInput,
} from '../src/index';

describe('T16: pluralUk', () => {
  // #, n, pluralUk(n, ['картка', 'картки', 'карток'])
  const rows: Array<[number, number, string]> = [
    [1, 0, 'карток'],
    [2, 1, 'картка'],
    [3, 2, 'картки'],
    [4, 4, 'картки'],
    [5, 5, 'карток'],
    [6, 11, 'карток'],
    [7, 12, 'карток'],
    [8, 14, 'карток'],
    [9, 21, 'картка'],
    [10, 22, 'картки'],
    [11, 25, 'карток'],
    [12, 101, 'картка'],
    [13, 111, 'карток'],
    [14, 112, 'карток'],
  ];

  it.each(rows)('#%i pluralUk(%i) -> %s', (_n, count, expected) => {
    expect(pluralUk(count, ['картка', 'картки', 'карток'])).toBe(expected);
  });
});

describe('T18: verdictCopy', () => {
  /** Fields that a row does not name are false / null. */
  const base: VerdictCopyInput = { verdict: 'correct', revealed: false, reason: null, transliterated: false, articleMismatch: false, umlautMissing: false };

  // #, input as the document writes it, the fields it names, emoji, title, note
  const rows: Array<[number, string, Partial<VerdictCopyInput>, string, string, string | null]> = [
    [1, 'correct', {}, '✅', 'Правильно!', null],
    [2, 'correct, transliterated', { transliterated: true }, '✅', 'Правильно!', 'Зверни увагу на написання з ä, ö, ü, ß.'],
    [3, 'almost, typo', { verdict: 'almost', reason: 'typo' }, '🟡', 'Майже!', 'Є одруківка.'],
    [4, 'almost, spacing', { verdict: 'almost', reason: 'spacing' }, '🟡', 'Майже!', 'Перевір пробіли й дефіси.'],
    [5, 'almost, article_missing', { verdict: 'almost', reason: 'article_missing' }, '🟡', 'Майже!', 'Не вистачає артикля — спитаю ще раз.'],
    [6, 'almost, article_extra', { verdict: 'almost', reason: 'article_extra' }, '🟡', 'Майже!', 'На картці немає артикля — допиши його в картку, і я перевірятиму й артикль.'],
    [7, 'almost, typo, umlautMissing', { verdict: 'almost', reason: 'typo', umlautMissing: true }, '🟡', 'Майже!', 'Тут потрібна літера з умлаутом або ß. Немає їх на клавіатурі — пиши ae, oe, ue, ss.'],
    [8, 'wrong', { verdict: 'wrong' }, '❌', 'Неправильно', null],
    [9, 'wrong, articleMismatch', { verdict: 'wrong', articleMismatch: true }, '❌', 'Неправильно', 'Інший артикль.'],
    [10, 'wrong, umlautMissing', { verdict: 'wrong', umlautMissing: true }, '❌', 'Неправильно', 'Тут потрібна літера з умлаутом або ß. Немає їх на клавіатурі — пиши ae, oe, ue, ss.'],
    [11, 'revealed (verdict wrong)', { verdict: 'wrong', revealed: true }, '💡', 'Ось відповідь', null],
  ];

  it.each(rows)('#%i %s', (_n, _label, named, emoji, title, note) => {
    expect(verdictCopy({ ...base, ...named })).toStrictEqual({ emoji, title, note });
  });
});

describe('T19: labels, counts, queue and level lines', () => {
  // #, call as the document writes it, the call, result
  const rows: Array<[number, string, () => string | null, string | null]> = [
    [1, "directionMarker('foreign_to_native', 'de', 'uk')", () => directionMarker('foreign_to_native', 'de', 'uk'), '🇩🇪 → 🇺🇦'],
    [2, "directionMarker('native_to_foreign', 'de', 'uk')", () => directionMarker('native_to_foreign', 'de', 'uk'), '🇺🇦 → 🇩🇪'],
    [3, "directionLabel('foreign_to_native', 'de', 'uk')", () => directionLabel('foreign_to_native', 'de', 'uk'), 'Німецька → українська'],
    [4, "directionLabel('native_to_foreign', 'de', 'uk')", () => directionLabel('native_to_foreign', 'de', 'uk'), 'Українська → німецька'],
    [5, "modeLabel('random', 'de', 'uk')", () => modeLabel('random', 'de', 'uk'), 'Випадково'],
    [6, "modeLabel('native_to_foreign', 'de', 'uk')", () => modeLabel('native_to_foreign', 'de', 'uk'), 'Українська → німецька'],
    [7, "modeHint('random', 'de', 'uk')", () => modeHint('random', 'de', 'uk'), 'Обидва напрямки впереміш.'],
    [8, "modeHint('foreign_to_native', 'de', 'uk')", () => modeHint('foreign_to_native', 'de', 'uk'), 'Бачиш слово німецькою — пишеш українською.'],
    [9, "modeHint('native_to_foreign', 'de', 'uk')", () => modeHint('native_to_foreign', 'de', 'uk'), 'Бачиш слово українською — пишеш німецькою.'],
    [10, "langName('fr')", () => langName('fr'), 'FR'],
    [11, "directionMarker('foreign_to_native', 'fr', 'uk')", () => directionMarker('foreign_to_native', 'fr', 'uk'), 'FR → 🇺🇦'],
    [12, 'countUk(1, CARD_FORMS)', () => countUk(1, CARD_FORMS), '1 картка'],
    [13, 'countUk(3, CARD_FORMS)', () => countUk(3, CARD_FORMS), '3 картки'],
    [14, 'countUk(12, ANSWER_FORMS)', () => countUk(12, ANSWER_FORMS), '12 відповідей'],
    [15, 'countUk(21, DAY_FORMS)', () => countUk(21, DAY_FORMS), '21 день'],
    [16, 'countUk(2, DAY_FORMS)', () => countUk(2, DAY_FORMS), '2 дні'],
    [17, 'queueLine({ due: 12, fresh: 20 })', () => queueLine({ due: 12, fresh: 20 }), 'На зараз: 12 повторень і 20 нових запитань.'],
    [18, 'queueLine({ due: 1, fresh: 0 })', () => queueLine({ due: 1, fresh: 0 }), 'На зараз: 1 повторення.'],
    [19, 'queueLine({ due: 0, fresh: 2 })', () => queueLine({ due: 0, fresh: 2 }), 'На зараз: 2 нові запитання.'],
    [20, 'queueLine({ due: 0, fresh: 0 })', () => queueLine({ due: 0, fresh: 0 }), 'На зараз нічого не чекає — можна практикуватись.'],
    [21, 'levelChangeCopy(0, 1)', () => levelChangeCopy(0, 1), 'Рівень 0 → 1 з 5'],
    [22, 'levelChangeCopy(4, 2)', () => levelChangeCopy(4, 2), 'Рівень 4 → 2 з 5'],
    [23, 'levelChangeCopy(3, 3)', () => levelChangeCopy(3, 3), null],
  ];

  it.each(rows)('#%i %s', (_n, _label, call, expected) => {
    expect(call()).toBe(expected);
  });
});

describe('4.8: sanity checks', () => {
  function expectPlainText(text: string): void {
    expect(text.trim()).not.toBe('');
    expect(text).not.toMatch(/[<>]/);
  }

  it('HELP_SECTIONS has 8 sections', () => {
    expect(HELP_SECTIONS).toHaveLength(8);
  });

  it.each(HELP_SECTIONS.map((section, i): [number, string, string] => [i + 1, section.title, section.body]))(
    'help section %i (%s): title and body are non-empty, the body contains no < or >',
    (_index, title, body) => {
      expect(title.trim()).not.toBe('');
      expectPlainText(body);
    },
  );

  it('ADD_ERROR_COPY has a non-empty entry for all seven codes', () => {
    expect(AddErrorCodeSchema.options).toHaveLength(7);
    expect(Object.keys(ADD_ERROR_COPY).sort()).toStrictEqual([...AddErrorCodeSchema.options].sort());
    for (const code of AddErrorCodeSchema.options) expect(ADD_ERROR_COPY[code].trim(), code).not.toBe('');
  });

  it('MODE_ORDER has the three modes', () => {
    expect(MODE_ORDER).toHaveLength(3);
    expect([...MODE_ORDER].sort()).toStrictEqual([...ModeSchema.options].sort());
  });

  /** A member of a copy object is a string, or a function of a number that returns one. */
  const textOf = (member: string | ((n: number) => string)): string => (typeof member === 'string' ? member : member(3));

  it.each(Object.entries(ADD_REPORT_COPY))('ADD_REPORT_COPY.%s is (or returns) a non-empty string without < or >', (_name, member) => {
    expectPlainText(textOf(member));
  });

  it.each(Object.entries(FEEDBACK_COPY))('FEEDBACK_COPY.%s is a non-empty string without < or >', (_name, member) => {
    expectPlainText(textOf(member));
  });
});

describe('verb_form note names the dictionary form', () => {
  it('the note says that the answer is a form and names the entry to type', () => {
    expect(verdictCopy({ verdict: 'almost', revealed: false, reason: 'verb_form', dictionaryForm: 'мусити', transliterated: false, articleMismatch: false, umlautMissing: false })).toStrictEqual({
      emoji: '🟡', title: 'Майже!', note: 'Це форма дієслова. Напиши початкову форму: мусити.',
    });
  });

  it('without a dictionaryForm the note still says what to do', () => {
    expect(verdictCopy({ verdict: 'almost', revealed: false, reason: 'verb_form', transliterated: false, articleMismatch: false, umlautMissing: false }).note).toBe(
      'Це форма дієслова. Напиши початкову форму.',
    );
  });
});
