// SPEC 4.3 - text normalisation (text.ts).
// Tables T1-T4, T15 and T15b: every row of the document is one test, numbered like the row; a trailing comment is the
// row's note. Invisible and typographic characters are written as code point escapes, as the document prints them.
import { describe, expect, it } from 'vitest';
import { cleanText, compareKey, detectScript, foldGerman, searchKey, stripUmlauts, tokenize, type Script } from '../src/index';

describe('T1: cleanText', () => {
  // #, input, cleanText(input)
  const rows: Array<[number, string, string]> = [
    [1, '  der   Hund  ', 'der Hund'], // trim + collapse
    [2, 'der\u{00A0}Hund', 'der Hund'], // NBSP is whitespace
    [3, 'ich\tbin\nhier', 'ich bin hier'], // tabs and newlines
    [4, 'a\u{0308}', '\u{00E4}'], // NFC composes a + U+0308 into ä
    [5, '\u{0438}\u{0306}', '\u{0439}'], // NFC composes и + U+0306 into й
    [6, 'Hund\u{200B}', 'Hund'], // zero-width space removed
    [7, '\u{FEFF}Hund', 'Hund'], // BOM removed
    [8, 'Soft\u{00AD}hyphen', 'Softhyphen'], // soft hyphen removed
    [9, 'Wie geht\u{2019}s?', 'Wie geht\u{2019}s?'], // punctuation and case are preserved
    [10, '   ', ''], // blank
  ];

  it.each(rows)('#%i cleanText(%j) -> %j', (_n, input, expected) => {
    expect(cleanText(input)).toBe(expected);
  });
});

describe('T2: compareKey', () => {
  // #, input, compareKey(input)
  const rows: Array<[number, string, string]> = [
    [1, 'Der Hund', 'der hund'], // lower case
    [2, '  der   HUND!  ', 'der hund'], // whitespace + punctuation
    [3, "Wie geht's?", 'wie gehts'], // apostrophe inside a word is deleted
    [4, 'Wie geht\u{2019}s?', 'wie gehts'], // typographic apostrophe
    [5, '\u{201E}Hallo\u{201C}, sagte er.', 'hallo sagte er'], // German quotes, comma, full stop
    [6, '\u{00AB}Hallo\u{00BB}', 'hallo'], // guillemets
    [7, 'E-Mail', 'e mail'], // hyphen separates tokens
    [8, 'U-Bahn-Station', 'u bahn station'],
    [9, 'Stra\u{00DF}e', 'stra\u{00DF}e'], // ß is NOT folded in the key
    [10, 'STRA\u{1E9E}E', 'stra\u{00DF}e'], // capital ẞ lower-cases to ß
    [11, 'Sch\u{00F6}n', 'sch\u{00F6}n'], // umlaut kept
    [12, 'Scho\u{0308}n', 'sch\u{00F6}n'], // decomposed umlaut composed by NFC
    [13, '5 Uhr', '5 uhr'], // digits are token characters
    [14, '100 %', '100'], // symbols dropped
    [15, 'Was?! \u{2014} Nichts...', 'was nichts'], // dashes and ellipsis
    [16, '...', ''], // no letters or digits -> empty key
    [17, '\u{1F600}', ''], // emoji only -> empty key
    [18, 'd\u{0435}r Hund', 'der hund'], // Cyrillic е (U+0435) inside a Latin word folds to Latin e
    [19, '\u{0441}\u{043E}\u{043C}', 'co\u{043C}'], // Cyrillic "сом": с->c, о->o, м stays (keys are never displayed)
    [20, 'Lehrer*innen', 'lehrerinnen'], // an asterisk between two letters is deleted like an apostrophe
  ];

  it.each(rows)('#%i compareKey(%j) -> %j', (_n, input, expected) => {
    expect(compareKey(input)).toBe(expected);
  });
});

describe('T3: key equivalence', () => {
  // #, a, b, compareKey(a) === compareKey(b)
  const rows: Array<[number, string, string, boolean]> = [
    [1, "м'ясо", 'м\u{2019}ясо', true], // U+0027 vs U+2019
    [2, "м'ясо", 'м\u{02BC}ясо', true], // U+02BC modifier apostrophe
    [3, "м'ясо", 'м\u{0060}ясо', true], // backtick U+0060
    [4, "м'ясо", 'мясо', true], // apostrophe omitted
    [5, "п'ять", 'пять', true],
    [6, 'вікно', 'в\u{0069}кно', true], // Latin i typed instead of Cyrillic і
    [7, 'сом', '\u{0063}ом', true], // Latin c typed instead of Cyrillic с
    [8, 'Привіт, як справи?', 'привіт як справи', true], // case + punctuation
    [9, 'за\u{0301}мок', 'замок', true], // stress mark U+0301 removed
    [10, 'будь-який', 'будь який', true], // hyphen equals space
    [11, 'Straße', 'Strasse', false], // ß vs ss differ at key level (folded only when checking answers)
    [12, 'schön', 'schon', false],
    [13, 'schön', 'schoen', false],
    [14, 'кіт', 'кит', false], // і vs и are different letters
    [15, 'ґанок', 'ганок', true], // ґ folds to г (spelling variant, not a different word)
    [16, 'Hund', 'Hunde', false],
    [17, "м'ясо", 'м"ясо', true], // straight double quote typed for the apostrophe
    [18, "м'ясо", 'м*ясо', true], // asterisk typed for the apostrophe
    [19, "п'ять", 'п\u{201D}ять', true], // curly quote U+201D (what iOS makes of ")
    [20, "м'ясо", 'м\u{02B9}ясо', true], // modifier prime U+02B9
  ];

  it.each(rows)('#%i %j and %j have the same key: %s', (_n, a, b, same) => {
    expect(compareKey(a) === compareKey(b)).toBe(same);
  });
});

describe('T4: detectScript', () => {
  // #, input, detectScript(input)
  const rows: Array<[number, string, Script]> = [
    [1, 'Hund', 'latin'],
    [2, 'собака', 'cyrillic'],
    [3, 'в\u{0069}кно', 'cyrillic'], // 4 Cyrillic letters vs 1 Latin
    [4, 'der Hund (пес)', 'latin'], // 7 Latin vs 3 Cyrillic
    [5, '123 !?', 'other'], // no letters
    [6, 'ab вг', 'other'], // tie
    [7, '', 'other'],
  ];

  it.each(rows)('#%i detectScript(%j) -> %s', (_n, input, expected) => {
    expect(detectScript(input)).toBe(expected);
  });
});

describe('T15: searchKey', () => {
  // #, input, searchKey(input)
  const rows: Array<[number, string, string]> = [
    [1, 'Schön', 'schoen'],
    [2, 'schoen', 'schoen'],
    [3, 'Straße', 'strasse'],
    [4, 'Tür!', 'tuer'],
    [5, 'Hund', 'hund'],
  ];

  it.each(rows)('#%i searchKey(%j) -> %j', (_n, input, expected) => {
    expect(searchKey(input)).toBe(expected);
  });
});

describe('T15b: stripUmlauts', () => {
  // #, lower-case input, stripUmlauts(input)
  const rows: Array<[number, string, string]> = [
    [1, 'schön', 'schon'],
    [2, 'mädchen', 'madchen'],
    [3, 'für', 'fur'],
    [4, 'straße', 'strasse'],
    [5, 'hund', 'hund'],
  ];

  it.each(rows)('#%i stripUmlauts(%j) -> %j', (_n, input, expected) => {
    expect(stripUmlauts(input)).toBe(expected);
  });
});

// Rules that 4.3 states in prose and that no table row exercises on its own.
describe('4.3: rules stated in prose', () => {
  const hex = (ch: string): string => (ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0');
  const titled = (chars: string[]): Array<[string, string]> => chars.map((ch) => [hex(ch), ch]);

  it('cleanText deletes all six invisible characters (step 2)', () => {
    expect(cleanText('a\u{00AD}b\u{200B}c\u{200E}d\u{200F}e\u{2060}f\u{FEFF}g')).toBe('abcdefg');
  });

  it('cleanText normalises to NFC, not NFKC: a typed ligature and the ellipsis survive', () => {
    expect(cleanText('\u{FB01}n\u{2026}')).toBe('\u{FB01}n\u{2026}');
  });

  it('tokenize deletes format characters (category Cf) that cleanText keeps (step 2)', () => {
    expect(cleanText('Hu\u{200D}nd')).toBe('Hu\u{200D}nd');
    expect(tokenize('Hu\u{200D}nd')).toStrictEqual(['hund']);
  });

  // The 16 apostrophe-like characters of step 3: ten apostrophes and six characters typed instead of one.
  const apostrophes = [
    "'", '\u{2019}', '\u{02BC}', '`', '\u{00B4}', '\u{2018}', '\u{02BB}', '\u{2032}', '\u{FF07}', '\u{201B}',
    '"', '*', '\u{201C}', '\u{201D}', '\u{2033}', '\u{02B9}',
  ];
  // Three of them are modifier LETTERS (general category Lm): outside a word they are token characters themselves.
  // The other thirteen are punctuation or symbols there and fall under step 5.
  const modifierLetters = ['\u{02BC}', '\u{02BB}', '\u{02B9}'];

  it('the list above has the 16 characters of step 3', () => {
    expect(new Set(apostrophes).size).toBe(16);
  });

  it.each(titled(apostrophes))('U+%s is deleted between two letters or digits (step 3)', (_code, ch) => {
    expect(compareKey(`м${ch}ясо`)).toBe(compareKey('мясо'));
    expect(compareKey(`geht${ch}s`)).toBe('gehts');
    expect(compareKey(`5${ch}a`)).toBe('5a');
  });

  it.each(titled(apostrophes.filter((ch) => !modifierLetters.includes(ch))))(
    'U+%s is a quotation mark or a symbol elsewhere: it separates tokens (steps 3 and 5)',
    (_code, ch) => {
      expect(tokenize(`${ch}Hund${ch} bellt`)).toStrictEqual(['hund', 'bellt']);
      expect(tokenize(`a ${ch} b`)).toStrictEqual(['a', 'b']);
    },
  );

  // Step 4: a Cyrillic letter -> the Latin letter it looks like; and the spelling variant U+0491 -> U+0433.
  const lookAlikes: Array<[string, string]> = [
    ['\u{0430}', 'a'], ['\u{0435}', 'e'], ['\u{0456}', 'i'], ['\u{043E}', 'o'], ['\u{0440}', 'p'], ['\u{0441}', 'c'], ['\u{0443}', 'y'], ['\u{0445}', 'x'],
    ['\u{0491}', '\u{0433}'],
  ];

  it.each(lookAlikes.map(([from, to]): [string, string, string, string] => [hex(from), hex(to), from, to]))(
    'U+%s folds to U+%s, in lower and in upper case (step 4)',
    (_from, _to, from, to) => {
      expect(compareKey(from)).toBe(to);
      expect(compareKey(from.toUpperCase())).toBe(to);
    },
  );

  it('tokenize splits on everything that is neither a letter nor a digit; without letters and digits there are no tokens (steps 5, 6)', () => {
    expect(tokenize('E-Mail')).toStrictEqual(['e', 'mail']);
    expect(tokenize('')).toStrictEqual([]);
    expect(tokenize('  ?! \u{2014} ...')).toStrictEqual([]);
  });

  it('foldGerman replaces the umlauts and the sharp s by their digraphs, nothing else', () => {
    expect(foldGerman('ä ö ü ß a o u ss')).toBe('ae oe ue ss a o u ss');
  });
});

describe('isSentence', () => {
  it('a closing . ! ? after two or more words is a sentence', async () => {
    const { isSentence } = await import('../src/text');
    for (const t of ['Ich bin krank.', 'Ich bin zu Hause, denn ich bin krank.', 'Pass auf!', 'Wie spät ist es?', ' Gute Besserung! ']) expect(isSentence(t)).toBe(true);
    for (const t of ['der Hund', 'auf jeden Fall', 'Stimmt!', 'Sehr geehrter Herr …', 'ich darf nicht', 'z.B.']) expect(isSentence(t)).toBe(false);
  });
});
