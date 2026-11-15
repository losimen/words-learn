// Tables T17-T19 and a few extra checks. Imported by spec-tables.test.ts (this file is not a test file itself).
import {
  hasStrongSeparator, validateSide, verdictCopy, directionMarker, directionLabel, modeLabel, modeHint, langName, countUk, CARD_FORMS, ANSWER_FORMS, DAY_FORMS,
  queueLine, levelChangeCopy,
  checkAnswer, MAX_ANSWER_LENGTH, type VerdictCopyInput,
} from '../src/index';

type Check = (label: string, actual: unknown, expected: unknown) => void;
type Table = (title: string, header: string[], rows: string[][]) => void;
const ev = (src: string): string => JSON.parse('"' + src.replace(/"/g, '\\"') + '"') as string;
const code = (src: string): string => '`' + src + '`';

export function extraTables(check: Check, table: Table): void {
  // ---------- T17 hasStrongSeparator ----------
  {
    const cases: Array<[string, boolean]> = [
      ['a --- b', true], ['Hund \\u2014- собака', true], ['a ---- b', true], ['a \\u2014 b', false], ['a -- b', false], ['E-Mail', false], ['будь-який', false], ['', false],
    ];
    table('T17 hasStrongSeparator', ['text', 'hasStrongSeparator(text)'], cases.map(([i, o]) => { check('strong ' + i, hasStrongSeparator(ev(i)), o); return [i === '' ? '`(empty)`' : code(i), String(o)]; }));
  }
  // ---------- T17b validateSide ----------
  {
    const cases: Array<[string, unknown, string]> = [
      ['  der   Hund ', { ok: true, text: 'der Hund' }, 'returns the cleanText form'],
      ['', { ok: false, error: 'empty_side' }, ''],
      ['?!', { ok: false, error: 'empty_side' }, 'no letters or digits'],
      ['a --- b', { ok: false, error: 'multiple_separators' }, 'strong separator inside a side'],
      ['---', { ok: false, error: 'empty_side' }, 'emptiness is checked first'],
      ['Hund - Rüde', { ok: true, text: 'Hund - Rüde' }, 'weak dashes are fine'],
    ];
    table('T17b validateSide', ['text', 'validateSide(text)', 'note'], cases.map(([i, o, n]) => { check('validateSide ' + i, validateSide(i), o); return [i === '' ? '`(empty)`' : code(i), '`' + JSON.stringify(o) + '`', n]; }));
    check('validateSide too long', validateSide('a'.repeat(301)), { ok: false, error: 'too_long' });
    check('validateSide at limit', validateSide('a'.repeat(300)).ok, true);
  }
  // ---------- T18 verdictCopy ----------
  {
    const base: VerdictCopyInput = { verdict: 'correct', revealed: false, reason: null, transliterated: false, articleMismatch: false, umlautMissing: false };
    const umlaut = 'Тут потрібна літера з умлаутом або ß. Немає їх на клавіатурі — пиши ae, oe, ue, ss.';
    const cases: Array<[string, Partial<VerdictCopyInput>, string, string, string | null]> = [
      ['correct', {}, '✅', 'Правильно!', null],
      ['correct, transliterated', { transliterated: true }, '✅', 'Правильно!', 'Зверни увагу на написання з ä, ö, ü, ß.'],
      ['almost, typo', { verdict: 'almost', reason: 'typo' }, '🟡', 'Майже!', 'Є одруківка.'],
      ['almost, spacing', { verdict: 'almost', reason: 'spacing' }, '🟡', 'Майже!', 'Перевір пробіли й дефіси.'],
      ['almost, article_missing', { verdict: 'almost', reason: 'article_missing' }, '🟡', 'Майже!', 'Не вистачає артикля — спитаю ще раз.'],
      ['almost, article_extra', { verdict: 'almost', reason: 'article_extra' }, '🟡', 'Майже!', 'На картці немає артикля — допиши його в картку, і я перевірятиму й артикль.'],
      ['almost, typo, umlautMissing', { verdict: 'almost', reason: 'typo', umlautMissing: true }, '🟡', 'Майже!', umlaut],
      ['wrong', { verdict: 'wrong' }, '❌', 'Неправильно', null],
      ['wrong, articleMismatch', { verdict: 'wrong', articleMismatch: true }, '❌', 'Неправильно', 'Інший артикль.'],
      ['wrong, umlautMissing', { verdict: 'wrong', umlautMissing: true }, '❌', 'Неправильно', umlaut],
      ['revealed (verdict wrong)', { verdict: 'wrong', revealed: true }, '💡', 'Ось відповідь', null],
    ];
    table('T18 verdictCopy', ['input', 'emoji', 'title', 'note'], cases.map(([label, patch, emoji, title, note]) => {
      check('verdictCopy ' + label, verdictCopy({ ...base, ...patch }), { emoji, title, note });
      return [label, emoji, title, note ?? '`null`'];
    }));
  }
  // ---------- T19 labels ----------
  {
    const rows: Array<[string, string | null, string | null]> = [
      ["directionMarker('foreign_to_native', 'de', 'uk')", directionMarker('foreign_to_native', 'de', 'uk'), '🇩🇪 → 🇺🇦'],
      ["directionMarker('native_to_foreign', 'de', 'uk')", directionMarker('native_to_foreign', 'de', 'uk'), '🇺🇦 → 🇩🇪'],
      ["directionLabel('foreign_to_native', 'de', 'uk')", directionLabel('foreign_to_native', 'de', 'uk'), 'Німецька → українська'],
      ["directionLabel('native_to_foreign', 'de', 'uk')", directionLabel('native_to_foreign', 'de', 'uk'), 'Українська → німецька'],
      ["modeLabel('random', 'de', 'uk')", modeLabel('random', 'de', 'uk'), 'Випадково'],
      ["modeLabel('native_to_foreign', 'de', 'uk')", modeLabel('native_to_foreign', 'de', 'uk'), 'Українська → німецька'],
      ["modeHint('random', 'de', 'uk')", modeHint('random', 'de', 'uk'), 'Обидва напрямки впереміш.'],
      ["modeHint('foreign_to_native', 'de', 'uk')", modeHint('foreign_to_native', 'de', 'uk'), 'Бачиш слово німецькою — пишеш українською.'],
      ["modeHint('native_to_foreign', 'de', 'uk')", modeHint('native_to_foreign', 'de', 'uk'), 'Бачиш слово українською — пишеш німецькою.'],
      ["langName('fr')", langName('fr'), 'FR'],
      ["directionMarker('foreign_to_native', 'fr', 'uk')", directionMarker('foreign_to_native', 'fr', 'uk'), 'FR → 🇺🇦'],
      ['countUk(1, CARD_FORMS)', countUk(1, CARD_FORMS), '1 картка'],
      ['countUk(3, CARD_FORMS)', countUk(3, CARD_FORMS), '3 картки'],
      ['countUk(12, ANSWER_FORMS)', countUk(12, ANSWER_FORMS), '12 відповідей'],
      ['countUk(21, DAY_FORMS)', countUk(21, DAY_FORMS), '21 день'],
      ['countUk(2, DAY_FORMS)', countUk(2, DAY_FORMS), '2 дні'],
      ['queueLine({ due: 12, fresh: 20 })', queueLine({ due: 12, fresh: 20 }), 'На зараз: 12 повторень і 20 нових запитань.'],
      ['queueLine({ due: 1, fresh: 0 })', queueLine({ due: 1, fresh: 0 }), 'На зараз: 1 повторення.'],
      ['queueLine({ due: 0, fresh: 2 })', queueLine({ due: 0, fresh: 2 }), 'На зараз: 2 нові запитання.'],
      ['queueLine({ due: 0, fresh: 0 })', queueLine({ due: 0, fresh: 0 }), 'На зараз нічого не чекає — можна практикуватись.'],
      ['levelChangeCopy(0, 1)', levelChangeCopy(0, 1), 'Рівень 0 → 1 з 5'],
      ['levelChangeCopy(4, 2)', levelChangeCopy(4, 2), 'Рівень 4 → 2 з 5'],
      ['levelChangeCopy(3, 3)', levelChangeCopy(3, 3), null],
    ];
    table('T19 labels', ['call', 'result'], rows.map(([call, actual, exp]) => { check('label ' + call, actual, exp); return [code(call), exp ?? '`null`']; }));
  }
  // ---------- misc ----------
  check('answer too long', checkAnswer({ answer: 'a'.repeat(MAX_ANSWER_LENGTH + 1), accepted: ['a'.repeat(MAX_ANSWER_LENGTH + 1)], lang: 'de' }).verdict, 'wrong');
  check('answer at limit', checkAnswer({ answer: 'a'.repeat(MAX_ANSWER_LENGTH), accepted: ['a'.repeat(MAX_ANSWER_LENGTH)], lang: 'de' }).verdict, 'correct');
}
