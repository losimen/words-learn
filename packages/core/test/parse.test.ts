// SPEC 4.4 - card input (parse.ts).
// Tables T5, T6, T7, T7b, T7c, T17 and T17b: every row of the document is one test, numbered like the row; a trailing
// comment is the row's note. Then the parseCardText example and the 201-line case of 4.4.
import { describe, expect, it } from 'vitest';
import {
  MAX_BULK_LINES, MAX_SIDE_LENGTH, hasStrongSeparator, hasWeakDash, looksLikeCardInput, makeDraft, parseCardLine, parseCardText, validateSide,
  type DraftResult, type ParseErrorCode, type SideResult,
} from '../src/index';

const draft = (foreign: string, native: string, swapped: boolean): DraftResult => ({ ok: true, draft: { foreign, native, swapped } });
const error = (code: ParseErrorCode): DraftResult => ({ ok: false, error: code });

describe('T5: parseCardLine', () => {
  // #, line, result
  const rows: Array<[number, string, DraftResult]> = [
    [1, 'Hund --- собака', draft('Hund', 'собака', false)], // canonical form
    [2, 'собака --- Hund', draft('Hund', 'собака', true)], // Cyrillic left + Latin right -> swapped
    [3, 'Hund---собака', draft('Hund', 'собака', false)], // no spaces needed around a strong separator
    [4, 'Hund \u{2014}- собака', draft('Hund', 'собака', false)], // em dash + hyphen (macOS / Telegram Desktop rewrite of ---; ---- typed on iOS), weight 3
    [5, 'Hund -\u{2014} собака', draft('Hund', 'собака', false)], // hyphen + em dash, weight 3
    [6, 'Hund \u{2014}\u{2014} собака', draft('Hund', 'собака', false)], // two em dashes (typed ----), weight 4
    [7, 'Hund \u{2013}- собака', draft('Hund', 'собака', false)], // en dash + hyphen, weight 3
    [8, 'Hund ---- собака', draft('Hund', 'собака', false)], // four hyphens, weight 4
    [9, 'Hund \u{2011}\u{2011}\u{2011} собака', draft('Hund', 'собака', false)], // three non-breaking hyphens, weight 3
    [10, 'Hund \u{2014} собака', draft('Hund', 'собака', false)], // WEAK: lone em dash, scripts differ
    [11, 'Hund \u{2013} собака', draft('Hund', 'собака', false)], // WEAK: lone en dash, scripts differ
    [12, 'Hund -- собака', draft('Hund', 'собака', false)], // WEAK: double hyphen, scripts differ
    [13, 'Hund\u{2014}собака', draft('Hund', 'собака', false)], // WEAK: unspaced em dash, scripts differ
    [14, 'Hund - собака', draft('Hund', 'собака', false)], // WEAK: single spaced hyphen, scripts differ
    [15, 'Hund \u{2212} собака', draft('Hund', 'собака', false)], // WEAK: spaced minus sign U+2212
    [16, 'собака \u{2014} Hund', draft('Hund', 'собака', true)], // WEAK + swap
    [17, 'Berlin \u{2014} Берлін', draft('Berlin', 'Берлін', false)], // WEAK
    [18, 'Знання \u{2014} сила', error('no_separator')], // spaced em dash inside a Ukrainian sentence (same script on both sides)
    [19, 'Ich wei\u{00DF} es nicht \u{2013} noch nicht', error('no_separator')], // en dash inside a German sentence
    [20, 'Привіт - це вітання', error('no_separator')], // spaced hyphen, same script
    [21, 'Hund-собака', error('no_separator')], // a single unspaced hyphen is never a separator
    [22, 'Hund -собака', error('no_separator')], // hyphen spaced on one side only
    [23, 'Hund собака', error('no_separator')],
    [24, 'Hund \u{2014} собака \u{2014} пес', error('no_separator')], // two weak dashes -> ambiguous
    [25, 'Hund - собака - пес', error('no_separator')], // two spaced hyphens -> ambiguous
    [26, 'E-Mail --- електронна пошта', draft('E-Mail', 'електронна пошта', false)], // hyphen inside a word is untouched
    [27, 'будь-який - irgendein', draft('irgendein', 'будь-який', true)], // unspaced hyphen ignored, spaced hyphen splits
    [28, 'Ich wei\u{00DF} es nicht \u{2013} noch nicht --- Я не знаю \u{2014} ще ні', draft('Ich wei\u{00DF} es nicht \u{2013} noch nicht', 'Я не знаю \u{2014} ще ні', false)], // strong separator wins; inner dashes stay in the text
    [29, 'Ich bin m\u{00FC}de - sehr m\u{00FC}de \u{2014} я втомився', draft('Ich bin m\u{00FC}de - sehr m\u{00FC}de', 'я втомився', false)], // WEAK: the lone weight-2 dash outranks the spaced hyphen
    [30, 'a --- b --- c', error('multiple_separators')], // two strong runs
    [31, '--- собака', error('empty_side')],
    [32, 'Hund ---', error('empty_side')],
    [33, '---', error('empty_side')],
    [34, 'Hund --- ?!', error('empty_side')], // right side has no letters or digits
    [35, '\u{2014} собака', error('no_separator')], // weak dash with an empty side is not a separator
    [36, 'Katze --- cat', draft('Katze', 'cat', false)], // same script on both sides is fine with a strong separator
    [37, 'кіт --- кішка', draft('кіт', 'кішка', false)], // Cyrillic on both sides: no swap
    [38, '  Guten   Morgen  ---  Доброго   ранку  ', draft('Guten Morgen', 'Доброго ранку', false)], // both sides cleaned
    [39, "Wie geht's? --- Як справи?", draft("Wie geht's?", 'Як справи?', false)], // punctuation and case preserved in stored text
    [40, '\u{2022} Hund --- собака', draft('Hund', 'собака', false)], // leading bullet stripped
    [41, '- Hund - собака', draft('Hund', 'собака', false)], // leading "- " bullet stripped, then weak spaced hyphen
    [42, "-5 Grad --- мінус п'ять градусів", draft('-5 Grad', "мінус п'ять градусів", false)], // "-5" is not a bullet (no space after the hyphen)
    [43, 'a'.repeat(301) + ' --- довго', error('too_long')], // left side has 301 characters (a x 301)
    [44, 'кіт \u{2014} кішка', error('no_separator')], // iOS turns a typed --- into ONE em dash: with the same script on both sides it is not a separator
    [45, 'Katze \u{2014} cat', error('no_separator')], // the same in Latin
    [46, 'zw\u{00F6}lf \u{2014} 12', error('no_separator')], // a side without letters has no script
    [47, 'кіт \u{2014}- кішка', draft('кіт', 'кішка', false)], // the way out on iOS: four hyphens arrive as em dash + hyphen, weight 3
  ];

  it.each(rows)('#%i %j', (_n, line, expected) => {
    expect(parseCardLine(line)).toStrictEqual(expected);
  });
});

describe('T6: makeDraft', () => {
  // #, left, right, result
  const rows: Array<[number, string, string, DraftResult]> = [
    [1, 'der Hund', 'собака', draft('der Hund', 'собака', false)],
    [2, 'собака', 'der Hund', draft('der Hund', 'собака', true)], // same swap rule as the line parser
    [3, 'a --- b', 'текст', error('multiple_separators')], // a side may never contain a strong separator
    [4, 'Hund - Rüde', 'пес', draft('Hund - Rüde', 'пес', false)], // weak dashes inside a side are plain text
    [5, '  ', 'собака', error('empty_side')],
    [6, 'Hund', '!!!', error('empty_side')],
  ];

  it.each(rows)('#%i makeDraft(%j, %j)', (_n, left, right, expected) => {
    expect(makeDraft(left, right)).toStrictEqual(expected);
  });
});

describe('T17: hasStrongSeparator', () => {
  // #, text, hasStrongSeparator(text)
  const rows: Array<[number, string, boolean]> = [
    [1, 'a --- b', true],
    [2, 'Hund \u{2014}- собака', true],
    [3, 'a ---- b', true],
    [4, 'a \u{2014} b', false],
    [5, 'a -- b', false],
    [6, 'E-Mail', false],
    [7, 'будь-який', false],
    [8, '', false],
  ];

  it.each(rows)('#%i hasStrongSeparator(%j) -> %s', (_n, text, expected) => {
    expect(hasStrongSeparator(text)).toBe(expected);
  });
});

describe('T17b: validateSide', () => {
  // #, text, validateSide(text)
  const rows: Array<[number, string, SideResult]> = [
    [1, '  der   Hund ', { ok: true, text: 'der Hund' }], // returns the cleanText form
    [2, '', { ok: false, error: 'empty_side' }],
    [3, '?!', { ok: false, error: 'empty_side' }], // no letters or digits
    [4, 'a --- b', { ok: false, error: 'multiple_separators' }], // strong separator inside a side
    [5, '---', { ok: false, error: 'empty_side' }], // emptiness is checked first
    [6, 'Hund - Rüde', { ok: true, text: 'Hund - Rüde' }], // weak dashes are fine
  ];

  it.each(rows)('#%i validateSide(%j)', (_n, text, expected) => {
    expect(validateSide(text)).toStrictEqual(expected);
  });

  it('300 x "a" is ok', () => {
    expect(validateSide('a'.repeat(300))).toStrictEqual({ ok: true, text: 'a'.repeat(300) });
  });

  it('301 x "a" is too_long', () => {
    expect(validateSide('a'.repeat(301))).toStrictEqual({ ok: false, error: 'too_long' });
  });
});

describe('T7: looksLikeCardInput', () => {
  // #, text, looksLikeCardInput(text)
  const rows: Array<[number, string, boolean]> = [
    [1, 'Hund --- собака', true],
    [2, 'Hund - собака', true], // weak separator that parses
    [3, 'Знання \u{2014} сила', false], // sentence with a dash: not card input (hasWeakDash is true: the bot asks what was meant)
    [4, 'просто текст', false],
    [5, 'собака', false],
    [6, '--- собака', true], // explicit strong separator: card input even though the line is invalid
    [7, 'a --- b --- c', true],
    [8, 'якась нотатка\nHund --- собака', true], // any line qualifies the whole message
    [9, 'рядок один\nрядок два', false],
    [10, 'кіт \u{2014} кішка', false], // the iOS form of "кіт --- кішка" cannot be told from a sentence
    [11, '1. der Hund - собака\n2. die Katze - кішка', true], // numbered list
  ];

  it.each(rows)('#%i looksLikeCardInput(%j) -> %s', (_n, text, expected) => {
    expect(looksLikeCardInput(text)).toBe(expected);
  });
});

describe('T7b: hasWeakDash', () => {
  // #, text, hasWeakDash(text)
  const rows: Array<[number, string, boolean]> = [
    [1, 'Знання \u{2014} сила', true], // spaced em dash and no strong run
    [2, 'кіт \u{2013} кішка', true], // spaced en dash
    [3, 'Katze -- cat', true], // two hyphens weigh 2
    [4, 'Hund - собака', false], // a single hyphen weighs 1
    [5, 'Hund --- собака', false], // strong run
    [6, 'Hund\u{2014}собака', false], // not spaced
    [7, '\u{2014} Привіт!', false], // a dash at the start of the line is not spaced
    [8, 'просто текст', false],
    [9, 'рядок один\nЗнання \u{2014} сила', true], // any line qualifies the whole text
    [10, 'Знання \u{2014} сила --- Wissen ist Macht', false], // the line has a strong run
  ];

  it.each(rows)('#%i hasWeakDash(%j) -> %s', (_n, text, expected) => {
    expect(hasWeakDash(text)).toBe(expected);
  });
});

describe('T7c: parseCardText and numbered lists', () => {
  // #, text, [foreign, native] of every resulting line
  const rows: Array<[number, string, Array<[string, string]>]> = [
    [1, '1. der Hund - собака\n2. die Katze \u{2014} кішка', [['der Hund', 'собака'], ['die Katze', 'кішка']]], // every line is numbered: the numbering is dropped
    [2, '1) Hund --- собака\n2) Katze --- кішка', [['Hund', 'собака'], ['Katze', 'кішка']]], // "1)" works like "1."
    [3, '1. Mai --- перше травня', [['1. Mai', 'перше травня']]], // a single line is left alone
    [4, '1. Hund --- собака\nKatze --- кішка', [['1. Hund', 'собака'], ['Katze', 'кішка']]], // not every line is numbered: nothing is dropped
  ];

  it.each(rows)('#%i %j', (_n, text, expected) => {
    const drafts = parseCardText(text).map((line) => (line.ok ? [line.draft.foreign, line.draft.native] : line.error));
    expect(drafts).toStrictEqual(expected);
  });
});

describe('parseCardText', () => {
  it('the example of 4.4, verbatim', () => {
    // 7 lines: line 2 is empty, line 3 is two spaces, line 4 uses an em dash, lines 6 and 7 are separated by \r\n.
    const text = 'Hund --- собака\n\n  \nKatze \u{2014} кішка\nпросто рядок\n--- порожньо\r\nHund --- собака';

    expect(parseCardText(text)).toStrictEqual([
      { line: 1, raw: 'Hund --- собака', ok: true, draft: { foreign: 'Hund', native: 'собака', swapped: false } },
      { line: 4, raw: 'Katze \u{2014} кішка', ok: true, draft: { foreign: 'Katze', native: 'кішка', swapped: false } },
      { line: 5, raw: 'просто рядок', ok: false, error: 'no_separator' },
      { line: 6, raw: '--- порожньо', ok: false, error: 'empty_side' },
      { line: 7, raw: 'Hund --- собака', ok: true, draft: { foreign: 'Hund', native: 'собака', swapped: false } },
    ]);
  });

  it('201 lines yield 201 results: the first 200 ok, the last one too_many_lines', () => {
    const text = Array.from({ length: 201 }, (_, i) => `w${i} --- слово${i}`).join('\n');
    const results = parseCardText(text);

    expect(MAX_BULK_LINES).toBe(200);
    expect(results).toHaveLength(201);
    expect(results.slice(0, 200).every((r) => r.ok)).toBe(true);
    expect(results[0]).toStrictEqual({ line: 1, raw: 'w0 --- слово0', ok: true, draft: { foreign: 'w0', native: 'слово0', swapped: false } });
    expect(results[199]).toStrictEqual({ line: 200, raw: 'w199 --- слово199', ok: true, draft: { foreign: 'w199', native: 'слово199', swapped: false } });
    expect(results[200]).toStrictEqual({ line: 201, raw: 'w200 --- слово200', ok: false, error: 'too_many_lines' });
  });

  it('only non-empty lines count towards the limit', () => {
    const text = Array.from({ length: 200 }, (_, i) => `w${i} --- слово${i}`).join('\n\n');
    const results = parseCardText(text);

    expect(results).toHaveLength(200);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(results[199]?.line).toBe(399);
  });

  it('splits on \\r\\n, \\n, \\r, U+2028 and U+2029; "line" is the 1-based number in the original text', () => {
    const text = 'w1 --- слово1\rw2 --- слово2\u{2028}w3 --- слово3\u{2029}w4 --- слово4\r\nw5 --- слово5\n\nw7 --- слово7';

    expect(parseCardText(text).map((r) => [r.line, r.raw])).toStrictEqual([
      [1, 'w1 --- слово1'], [2, 'w2 --- слово2'], [3, 'w3 --- слово3'], [4, 'w4 --- слово4'], [5, 'w5 --- слово5'], [7, 'w7 --- слово7'],
    ]);
  });

  it('a number of more than three digits is not the numbering of a list', () => {
    const results = parseCardText('1999. Jahr --- рік\n2000. Jahr --- рік');

    expect(results.map((r) => r.ok && r.draft.foreign)).toStrictEqual(['1999. Jahr', '2000. Jahr']);
  });

  it('"raw" of a numbered list is the cleaned line as typed, numbering included', () => {
    const results = parseCardText('1.  der Hund - собака\n2) die Katze \u{2014} кішка');

    expect(results.map((r) => r.raw)).toStrictEqual(['1. der Hund - собака', '2) die Katze \u{2014} кішка']);
    expect(results.map((r) => r.ok && r.draft.foreign)).toStrictEqual(['der Hund', 'die Katze']);
  });
});

// Rules that 4.4 states outside its numbered tables.
describe('4.4: definitions and rules stated in prose', () => {
  const hex = (ch: string): string => (ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0');

  // The dash characters of 4.4.2: character, weight.
  const dashes: Array<[string, number]> = [
    ['-', 1], ['\u{2010}', 1], ['\u{2011}', 1], ['\u{2212}', 1],
    ['\u{2012}', 2], ['\u{2013}', 2], ['\u{2014}', 2], ['\u{2015}', 2],
  ];

  // With the same script on both sides only a strong run (weight >= 3) separates, which measures the weight of a run.
  it.each(dashes.map(([ch, weight]): [string, number, string] => [hex(ch), weight, ch]))('U+%s weighs %i', (_code, weight, ch) => {
    for (const count of [1, 2, 3, 4]) {
      const result = parseCardLine(`кіт ${ch.repeat(count)} кішка`);
      expect(result.ok, `${count} in a row`).toBe(count * weight >= 3);
      expect(hasStrongSeparator(`a ${ch.repeat(count)} b`), `${count} in a row`).toBe(count * weight >= 3);
    }
    // One character between different scripts: a dash is a weak separator spaced or not, a hyphen only when spaced.
    expect(parseCardLine(`Hund ${ch} собака`)).toStrictEqual(draft('Hund', 'собака', false));
    expect(parseCardLine(`Hund${ch}собака`).ok).toBe(weight === 2);
  });

  it('the double vertical line U+2016, next to the dash block, is not a dash character', () => {
    expect(parseCardLine('Hund \u{2016}\u{2016}\u{2016} собака')).toStrictEqual(error('no_separator'));
  });

  // The list bullets of 4.4.3 step 1.
  const bullets = ['-', '*', '\u{2022}', '\u{00B7}', '\u{25AA}', '\u{25E6}', '\u{2023}', '\u{2043}'];

  it.each(bullets.map((ch): [string, string] => [hex(ch), ch]))('a leading U+%s followed by whitespace is a list bullet', (_code, ch) => {
    expect(parseCardLine(`${ch} Hund --- собака`)).toStrictEqual(draft('Hund', 'собака', false));
    expect(parseCardLine(`  ${ch}\tHund --- собака`)).toStrictEqual(draft('Hund', 'собака', false));
    // Without whitespace after it the character belongs to the text.
    expect(parseCardLine(`${ch}Hund --- собака`)).toStrictEqual(draft(`${ch}Hund`, 'собака', false));
  });

  it('only one leading bullet is stripped', () => {
    expect(parseCardLine('* * Hund --- собака')).toStrictEqual(draft('* Hund', 'собака', false));
  });

  it('two strong runs are multiple_separators, whatever the sides look like (4.4.3 step 3)', () => {
    expect(parseCardLine('--- Hund --- собака')).toStrictEqual(error('multiple_separators'));
  });

  it('a spaced hyphen is a candidate only when the line has no run of weight 2 (4.4.3 step 4)', () => {
    expect(parseCardLine('Rot \u{2014} Blau \u{2014} Gelb - жовтий')).toStrictEqual(error('no_separator'));
  });

  it('hasWeakDash looks at the line without its leading bullet', () => {
    expect(hasWeakDash('- Знання \u{2014} сила')).toBe(true);
    // Once the bullet is gone the dash stands at the start of the line, so it is not a spaced run.
    expect(hasWeakDash('- \u{2014} Привіт!')).toBe(false);
  });

  it('makeDraft returns the first error: the left side is validated before the right one', () => {
    expect(makeDraft('?!', 'a --- b')).toStrictEqual(error('empty_side'));
    expect(makeDraft('a --- b', '?!')).toStrictEqual(error('multiple_separators'));
    expect(makeDraft('Hund', 'a'.repeat(MAX_SIDE_LENGTH + 1))).toStrictEqual(error('too_long'));
  });

  it('validateSide checks in the order empty_side, multiple_separators, too_long', () => {
    expect(validateSide('-'.repeat(MAX_SIDE_LENGTH + 1))).toStrictEqual({ ok: false, error: 'empty_side' });
    expect(validateSide(`${'a'.repeat(MAX_SIDE_LENGTH)} --- b`)).toStrictEqual({ ok: false, error: 'multiple_separators' });
  });

  it('MAX_SIDE_LENGTH counts code points, not UTF-16 code units', () => {
    const letter = '\u{1D41A}'; // MATHEMATICAL BOLD SMALL A: one letter, two UTF-16 code units
    expect(validateSide(letter.repeat(MAX_SIDE_LENGTH)).ok).toBe(true);
    expect(validateSide(letter.repeat(MAX_SIDE_LENGTH + 1))).toStrictEqual({ ok: false, error: 'too_long' });
  });
});
