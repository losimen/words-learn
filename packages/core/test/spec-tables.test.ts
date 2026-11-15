// Executable form of every example table of SPEC.md section 4 (T1-T19): one vitest case per table row.
// Generated together with the tables of the specification; the strings are the test data VERBATIM.
// Test strings are written as string-literal SOURCE and decoded by ev(), so escapes read exactly as in the spec tables.
import { describe, expect, it } from 'vitest';
import {
  cleanText, compareKey, searchKey, stripUmlauts, detectScript, parseCardLine, parseCardText, looksLikeCardInput, hasWeakDash, makeDraft, osaDistance,
  checkAnswer, applyReview, pickNext, cardStage, dayKey, shiftDayKey, computeStreak, typoAllowance, boxInterval,
  PROTECTED_DE, pluralUk, type ScheduleItem, type ProgressState, type Verdict, type Mode, type CardProgress,
} from '../src/index';
import { extraTables } from './spec-tables-extra';

interface Case {
  label: string;
  actual: unknown;
  expected: unknown;
}
const collected: Case[] = [];

const ev = (src: string): string => JSON.parse('"' + src.replace(/"/g, '\\"') + '"') as string;
const code = (src: string): string => src;
/** Registers one expectation; all of them become test cases at the bottom of the file. */
function check(label: string, actual: unknown, expected: unknown): void {
  collected.push({ label, actual, expected });
}
/** The spec renders these rows as Markdown; here the call only groups the checks made while building the rows. */
function table(_title: string, _header: string[], _rows: string[][]): void {}

// ---------- T1 cleanText ----------
{
  const cases: Array<[string, string, string]> = [
    ['  der   Hund  ', 'der Hund', 'trim + collapse'],
    ['der\\u00A0Hund', 'der Hund', 'NBSP is whitespace'],
    ['ich\\tbin\\nhier', 'ich bin hier', 'tabs and newlines'],
    ['a\\u0308', '\\u00E4', 'NFC composes a + U+0308 into ä'],
    ['\\u0438\\u0306', '\\u0439', 'NFC composes и + U+0306 into й'],
    ['Hund\\u200B', 'Hund', 'zero-width space removed'],
    ['\\uFEFFHund', 'Hund', 'BOM removed'],
    ['Soft\\u00ADhyphen', 'Softhyphen', 'soft hyphen removed'],
    ['Wie geht\\u2019s?', 'Wie geht\\u2019s?', 'punctuation and case are preserved'],
    ['   ', '', 'blank'],
  ];
  table('T1 cleanText', ['input', 'cleanText(input)', 'note'], cases.map(([i, o, n]) => { check(`cleanText ${i}`, cleanText(ev(i)), ev(o)); return [code(i), code(o), n]; }));
}

// ---------- T2 compareKey (Latin-only so the key is readable) ----------
{
  const cases: Array<[string, string, string]> = [
    ['Der Hund', 'der hund', 'lower case'],
    ['  der   HUND!  ', 'der hund', 'whitespace + punctuation'],
    ['Wie geht\'s?', 'wie gehts', 'apostrophe inside a word is deleted'],
    ['Wie geht\\u2019s?', 'wie gehts', 'typographic apostrophe'],
    ['\\u201EHallo\\u201C, sagte er.', 'hallo sagte er', 'German quotes, comma, full stop'],
    ['\\u00ABHallo\\u00BB', 'hallo', 'guillemets'],
    ['E-Mail', 'e mail', 'hyphen separates tokens'],
    ['U-Bahn-Station', 'u bahn station', ''],
    ['Stra\\u00DFe', 'stra\\u00DFe', 'ß is NOT folded in the key'],
    ['STRA\\u1E9EE', 'stra\\u00DFe', 'capital ẞ lower-cases to ß'],
    ['Sch\\u00F6n', 'sch\\u00F6n', 'umlaut kept'],
    ['Scho\\u0308n', 'sch\\u00F6n', 'decomposed umlaut composed by NFC'],
    ['5 Uhr', '5 uhr', 'digits are token characters'],
    ['100 %', '100', 'symbols dropped'],
    ['Was?! \\u2014 Nichts...', 'was nichts', 'dashes and ellipsis'],
    ['...', '', 'no letters or digits -> empty key'],
    ['\\uD83D\\uDE00', '', 'emoji only -> empty key'],
    ['d\\u0435r Hund', 'der hund', 'Cyrillic е (U+0435) inside a Latin word folds to Latin e'],
    ['\\u0441\\u043E\\u043C', 'co\\u043C', 'Cyrillic "сом": с->c, о->o, м stays (keys are never displayed)'],
    ['Lehrer*innen', 'lehrerinnen', 'an asterisk between two letters is deleted like an apostrophe'],
  ];
  table('T2 compareKey', ['input', 'compareKey(input)', 'note'], cases.map(([i, o, n]) => { check(`compareKey ${i}`, compareKey(ev(i)), ev(o)); return [code(i), code(o), n]; }));
}

// ---------- T3 key equivalence ----------
{
  const cases: Array<[string, string, boolean, string]> = [
    ['м\'ясо', 'м\\u2019ясо', true, 'U+0027 vs U+2019'],
    ['м\'ясо', 'м\\u02BCясо', true, 'U+02BC modifier apostrophe'],
    ['м\'ясо', 'м\\u0060ясо', true, 'backtick U+0060'],
    ['м\'ясо', 'мясо', true, 'apostrophe omitted'],
    ['п\'ять', 'пять', true, ''],
    ['вікно', 'в\\u0069кно', true, 'Latin i typed instead of Cyrillic і'],
    ['сом', '\\u0063ом', true, 'Latin c typed instead of Cyrillic с'],
    ['Привіт, як справи?', 'привіт як справи', true, 'case + punctuation'],
    ['за\\u0301мок', 'замок', true, 'stress mark U+0301 removed'],
    ['будь-який', 'будь який', true, 'hyphen equals space'],
    ['Straße', 'Strasse', false, 'ß vs ss differ at key level (folded only when checking answers)'],
    ['schön', 'schon', false, ''],
    ['schön', 'schoen', false, ''],
    ['кіт', 'кит', false, 'і vs и are different letters'],
    ['ґанок', 'ганок', true, 'ґ folds to г (spelling variant, not a different word)'],
    ['Hund', 'Hunde', false, ''],
    ['м\'ясо', 'м"ясо', true, 'straight double quote typed for the apostrophe'],
    ['м\'ясо', 'м*ясо', true, 'asterisk typed for the apostrophe'],
    ['п\'ять', 'п\\u201Dять', true, 'curly quote U+201D (what iOS makes of ")'],
    ['м\'ясо', 'м\\u02B9ясо', true, 'modifier prime U+02B9'],
  ];
  table('T3 key equivalence', ['a', 'b', 'compareKey(a) === compareKey(b)', 'note'], cases.map(([a, b, eq, n]) => { check(`keyEq ${a} ${b}`, compareKey(ev(a)) === compareKey(ev(b)), eq); return [code(a), code(b), String(eq), n]; }));
}

// ---------- T4 detectScript ----------
{
  const cases: Array<[string, string, string]> = [
    ['Hund', 'latin', ''],
    ['собака', 'cyrillic', ''],
    ['в\\u0069кно', 'cyrillic', '4 Cyrillic letters vs 1 Latin'],
    ['der Hund (пес)', 'latin', '7 Latin vs 3 Cyrillic'],
    ['123 !?', 'other', 'no letters'],
    ['ab вг', 'other', 'tie'],
    ['', 'other', ''],
  ];
  table('T4 detectScript', ['input', 'detectScript(input)', 'note'], cases.map(([i, o, n]) => { check(`detectScript ${i}`, detectScript(ev(i)), o); return [code(i), '`' + o + '`', n]; }));
}

// ---------- T5 parseCardLine ----------
{
  type Exp = { foreign: string; native: string; swapped: boolean } | string;
  const long = 'a'.repeat(301);
  const cases: Array<[string, Exp, string]> = [
    ['Hund --- собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'canonical form'],
    ['собака --- Hund', { foreign: 'Hund', native: 'собака', swapped: true }, 'Cyrillic left + Latin right -> swapped'],
    ['Hund---собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'no spaces needed around a strong separator'],
    ['Hund \\u2014- собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'em dash + hyphen (macOS / Telegram Desktop rewrite of ---; ---- typed on iOS), weight 3'],
    ['Hund -\\u2014 собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'hyphen + em dash, weight 3'],
    ['Hund \\u2014\\u2014 собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'two em dashes (typed ----), weight 4'],
    ['Hund \\u2013- собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'en dash + hyphen, weight 3'],
    ['Hund ---- собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'four hyphens, weight 4'],
    ['Hund \\u2011\\u2011\\u2011 собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'three non-breaking hyphens, weight 3'],
    ['Hund \\u2014 собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'WEAK: lone em dash, scripts differ'],
    ['Hund \\u2013 собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'WEAK: lone en dash, scripts differ'],
    ['Hund -- собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'WEAK: double hyphen, scripts differ'],
    ['Hund\\u2014собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'WEAK: unspaced em dash, scripts differ'],
    ['Hund - собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'WEAK: single spaced hyphen, scripts differ'],
    ['Hund \\u2212 собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'WEAK: spaced minus sign U+2212'],
    ['собака \\u2014 Hund', { foreign: 'Hund', native: 'собака', swapped: true }, 'WEAK + swap'],
    ['Berlin \\u2014 Берлін', { foreign: 'Berlin', native: 'Берлін', swapped: false }, 'WEAK'],
    ['Знання \\u2014 сила', 'no_separator', 'spaced em dash inside a Ukrainian sentence (same script on both sides)'],
    ['Ich wei\\u00DF es nicht \\u2013 noch nicht', 'no_separator', 'en dash inside a German sentence'],
    ['Привіт - це вітання', 'no_separator', 'spaced hyphen, same script'],
    ['Hund-собака', 'no_separator', 'a single unspaced hyphen is never a separator'],
    ['Hund -собака', 'no_separator', 'hyphen spaced on one side only'],
    ['Hund собака', 'no_separator', ''],
    ['Hund \\u2014 собака \\u2014 пес', 'no_separator', 'two weak dashes -> ambiguous'],
    ['Hund - собака - пес', 'no_separator', 'two spaced hyphens -> ambiguous'],
    ['E-Mail --- електронна пошта', { foreign: 'E-Mail', native: 'електронна пошта', swapped: false }, 'hyphen inside a word is untouched'],
    ['будь-який - irgendein', { foreign: 'irgendein', native: 'будь-який', swapped: true }, 'unspaced hyphen ignored, spaced hyphen splits'],
    ['Ich wei\\u00DF es nicht \\u2013 noch nicht --- Я не знаю \\u2014 ще ні', { foreign: 'Ich wei\\u00DF es nicht \\u2013 noch nicht', native: 'Я не знаю \\u2014 ще ні', swapped: false }, 'strong separator wins; inner dashes stay in the text'],
    ['Ich bin m\\u00FCde - sehr m\\u00FCde \\u2014 я втомився', { foreign: 'Ich bin m\\u00FCde - sehr m\\u00FCde', native: 'я втомився', swapped: false }, 'WEAK: the lone weight-2 dash outranks the spaced hyphen'],
    ['a --- b --- c', 'multiple_separators', 'two strong runs'],
    ['--- собака', 'empty_side', ''],
    ['Hund ---', 'empty_side', ''],
    ['---', 'empty_side', ''],
    ['Hund --- ?!', 'empty_side', 'right side has no letters or digits'],
    ['\\u2014 собака', 'no_separator', 'weak dash with an empty side is not a separator'],
    ['Katze --- cat', { foreign: 'Katze', native: 'cat', swapped: false }, 'same script on both sides is fine with a strong separator'],
    ['кіт --- кішка', { foreign: 'кіт', native: 'кішка', swapped: false }, 'Cyrillic on both sides: no swap'],
    ['  Guten   Morgen  ---  Доброго   ранку  ', { foreign: 'Guten Morgen', native: 'Доброго ранку', swapped: false }, 'both sides cleaned'],
    ['Wie geht\'s? --- Як справи?', { foreign: 'Wie geht\'s?', native: 'Як справи?', swapped: false }, 'punctuation and case preserved in stored text'],
    ['\\u2022 Hund --- собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'leading bullet stripped'],
    ['- Hund - собака', { foreign: 'Hund', native: 'собака', swapped: false }, 'leading "- " bullet stripped, then weak spaced hyphen'],
    ['-5 Grad --- мінус п\'ять градусів', { foreign: '-5 Grad', native: 'мінус п\'ять градусів', swapped: false }, '"-5" is not a bullet (no space after the hyphen)'],
    [long + ' --- довго', 'too_long', 'left side has 301 characters (a x 301)'],
    ['кіт \\u2014 кішка', 'no_separator', 'iOS turns a typed --- into ONE em dash: with the same script on both sides it is not a separator'],
    ['Katze \\u2014 cat', 'no_separator', 'the same in Latin'],
    ['zw\\u00F6lf \\u2014 12', 'no_separator', 'a side without letters has no script'],
    ['кіт \\u2014- кішка', { foreign: 'кіт', native: 'кішка', swapped: false }, 'the way out on iOS: four hyphens arrive as em dash + hyphen, weight 3'],
  ];
  table('T5 parseCardLine', ['line', 'result', 'note'], cases.map(([i, exp, n]) => {
    const r = parseCardLine(ev(i));
    if (typeof exp === 'string') { check(`parse ${i}`, r, { ok: false, error: exp }); }
    else { check(`parse ${i}`, r, { ok: true, draft: { foreign: ev(exp.foreign), native: ev(exp.native), swapped: exp.swapped } }); }
    const shown = i.startsWith('aaaa') ? '`"a".repeat(301) + " --- довго"`' : code(i);
    const res = typeof exp === 'string' ? `error \`${exp}\`` : `foreign ${code(exp.foreign)}, native ${code(exp.native)}, swapped \`${exp.swapped}\``;
    return [shown, res, n];
  }));
}

// ---------- T6 makeDraft ----------
{
  const cases: Array<[string, string, unknown, string]> = [
    ['der Hund', 'собака', { ok: true, draft: { foreign: 'der Hund', native: 'собака', swapped: false } }, ''],
    ['собака', 'der Hund', { ok: true, draft: { foreign: 'der Hund', native: 'собака', swapped: true } }, 'same swap rule as the line parser'],
    ['a --- b', 'текст', { ok: false, error: 'multiple_separators' }, 'a side may never contain a strong separator'],
    ['Hund - Rüde', 'пес', { ok: true, draft: { foreign: 'Hund - Rüde', native: 'пес', swapped: false } }, 'weak dashes inside a side are plain text'],
    ['  ', 'собака', { ok: false, error: 'empty_side' }, ''],
    ['Hund', '!!!', { ok: false, error: 'empty_side' }, ''],
  ];
  table('T6 makeDraft', ['left', 'right', 'result', 'note'], cases.map(([l, r, exp, n]) => { check(`makeDraft ${l}`, makeDraft(l, r), exp); return [code(l), code(r), '`' + JSON.stringify(exp) + '`', n]; }));
}

// ---------- T7 looksLikeCardInput / parseCardText ----------
{
  const cases: Array<[string, boolean, string]> = [
    ['Hund --- собака', true, ''],
    ['Hund - собака', true, 'weak separator that parses'],
    ['Знання \\u2014 сила', false, 'sentence with a dash: not card input (hasWeakDash is true: the bot asks what was meant)'],
    ['просто текст', false, ''],
    ['собака', false, ''],
    ['--- собака', true, 'explicit strong separator: card input even though the line is invalid'],
    ['a --- b --- c', true, ''],
    ['якась нотатка\\nHund --- собака', true, 'any line qualifies the whole message'],
    ['рядок один\\nрядок два', false, ''],
    ['кіт \\u2014 кішка', false, 'the iOS form of "кіт --- кішка" cannot be told from a sentence'],
    ['1. der Hund - собака\\n2. die Katze - кішка', true, 'numbered list'],
  ];
  table('T7 looksLikeCardInput', ['text', 'looksLikeCardInput(text)', 'note'], cases.map(([i, o, n]) => { check(`looks ${i}`, looksLikeCardInput(ev(i)), o); return [code(i), String(o), n]; }));
  const weak: Array<[string, boolean, string]> = [
    ['Знання \\u2014 сила', true, 'spaced em dash and no strong run'],
    ['кіт \\u2013 кішка', true, 'spaced en dash'],
    ['Katze -- cat', true, 'two hyphens weigh 2'],
    ['Hund - собака', false, 'a single hyphen weighs 1'],
    ['Hund --- собака', false, 'strong run'],
    ['Hund\\u2014собака', false, 'not spaced'],
    ['\\u2014 Привіт!', false, 'a dash at the start of the line is not spaced'],
    ['просто текст', false, ''],
    ['рядок один\\nЗнання \\u2014 сила', true, 'any line qualifies the whole text'],
    ['Знання \\u2014 сила --- Wissen ist Macht', false, 'the line has a strong run'],
  ];
  table('T7b hasWeakDash', ['text', 'hasWeakDash(text)', 'note'], weak.map(([i, o, n]) => { check(`weakDash ${i}`, hasWeakDash(ev(i)), o); return [code(i), String(o), n]; }));
  const numbered: Array<[string, Array<[string, string]>, string]> = [
    ['1. der Hund - собака\\n2. die Katze \\u2014 кішка', [['der Hund', 'собака'], ['die Katze', 'кішка']], 'every line is numbered: the numbering is dropped'],
    ['1) Hund --- собака\\n2) Katze --- кішка', [['Hund', 'собака'], ['Katze', 'кішка']], '"1)" works like "1."'],
    ['1. Mai --- перше травня', [['1. Mai', 'перше травня']], 'a single line is left alone'],
    ['1. Hund --- собака\\nKatze --- кішка', [['1. Hund', 'собака'], ['Katze', 'кішка']], 'not every line is numbered: nothing is dropped'],
  ];
  table('T7c parseCardText numbering', ['text', 'drafts (foreign / native)', 'note'], numbered.map(([i, exp, n]) => {
    check(`numbered ${i}`, parseCardText(ev(i)).map((r) => (r.ok ? [r.draft.foreign, r.draft.native] : r.error)), exp);
    return [code(i), exp.map(([f, t]) => `${code(f)} / ${code(t)}`).join('; '), n];
  }));
  const text = 'Hund --- собака\n\n  \nKatze — кішка\nпросто рядок\n--- порожньо\r\nHund --- собака';
  const res = parseCardText(text);
  check('parseCardText multi', res, [
    { line: 1, raw: 'Hund --- собака', ok: true, draft: { foreign: 'Hund', native: 'собака', swapped: false } },
    { line: 4, raw: 'Katze — кішка', ok: true, draft: { foreign: 'Katze', native: 'кішка', swapped: false } },
    { line: 5, raw: 'просто рядок', ok: false, error: 'no_separator' },
    { line: 6, raw: '--- порожньо', ok: false, error: 'empty_side' },
    { line: 7, raw: 'Hund --- собака', ok: true, draft: { foreign: 'Hund', native: 'собака', swapped: false } },
  ]);
  const many = Array.from({ length: 201 }, (_, i) => `w${i} --- слово${i}`).join('\n');
  const mres = parseCardText(many);
  check('too_many_lines count', [mres.length, mres[199]!.ok, mres[200]!.ok, (mres[200] as { error?: string }).error], [201, true, false, 'too_many_lines']);
}

// ---------- T8 osaDistance / typoAllowance ----------
{
  const cases: Array<[string, string, number]> = [
    ['abc', 'abc', 0], ['hund', 'hunt', 1], ['abc', 'acb', 1], ['abc', 'ab', 1], ['', 'abc', 3], ['kitten', 'sitting', 3], ['ca', 'abc', 3],
    ['schmetterling', 'schmetterlnig', 1], ['schmetterling', 'shmeterling', 2], ['schmetterling', 'schmetrlink', 3], ['доброго', 'добрий', 3],
  ];
  table('T8 osaDistance', ['a', 'b', 'osaDistance(a, b)'], cases.map(([a, b, d]) => { check(`osa ${a} ${b}`, osaDistance(a, b), d); return [code(a), code(b), String(d)]; }));
  const al: Array<[number, number]> = [[1, 0], [4, 0], [5, 1], [8, 1], [9, 2], [30, 2]];
  table('T8b typoAllowance', ['minLen', 'typoAllowance(minLen)'], al.map(([n, a]) => { check(`allow ${n}`, typoAllowance(n), a); return [String(n), String(a)]; }));
  for (const w of ['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines', 'kein', 'keine', 'keinen', 'meine', 'meinem', 'deiner', 'seines', 'ihr', 'ihre', 'ihren', 'ihnen', 'unser', 'unsere', 'unserem', 'euer', 'eure', 'eurem', 'dieser', 'diese', 'dieses', 'jeder', 'jedem', 'welche', 'welcher']) {
    check(`protected ${w}`, PROTECTED_DE.has(w), true);
  }
  check('protected size', PROTECTED_DE.size, 8 + 66);
  for (const w of ['kleinen', 'hund', 'haben', 'ihrer' /* is protected */]) void w;
  check('ihrer', PROTECTED_DE.has('ihrer'), true);
  check('kleinen', PROTECTED_DE.has('kleinen'), false);
}

// ---------- T9 checkAnswer ----------
{
  type Row = [string, string[], string, Verdict, string | null, boolean, number | null, boolean, boolean, string];
  // answer, accepted, lang, verdict, reason, transliterated, matchedIndex, articleMismatch, umlautMissing, note
  const de: Row[] = [
    ['der Hund', ['der Hund'], 'de', 'correct', null, false, 0, false, false, 'exact'],
    ['Der hund', ['der Hund'], 'de', 'correct', null, false, 0, false, false, 'case-insensitive'],
    ['  der   Hund!! ', ['der Hund'], 'de', 'correct', null, false, 0, false, false, 'whitespace + punctuation'],
    ['d\\u0435r Hund', ['der Hund'], 'de', 'correct', null, false, 0, false, false, 'Cyrillic е typed inside "der"'],
    ['Hund', ['der Hund'], 'de', 'almost', 'article_missing', false, 0, false, false, 'article omitted: accepted but never promoted'],
    ['die Hund', ['der Hund'], 'de', 'wrong', null, false, null, true, false, 'wrong article is never forgiven'],
    ['das Hund', ['der Hund'], 'de', 'wrong', null, false, null, true, false, ''],
    ['ein Hund', ['der Hund'], 'de', 'wrong', null, false, null, true, false, 'ein vs der: both articles, different'],
    ['der Hunt', ['der Hund'], 'de', 'wrong', null, false, null, false, false, '"hund" has 4 letters: exact match required'],
    ['der Hund', ['Hund'], 'de', 'almost', 'article_extra', false, 0, false, false, 'card has no article, answer adds one'],
    ['den Hund', ['der Hund'], 'de', 'wrong', null, false, null, false, false, '"den" is not a leading article form; 3-letter token mismatch'],
    ['schoen', ['schön'], 'de', 'correct', null, true, 0, false, false, 'oe for ö'],
    ['Strasse', ['Straße'], 'de', 'correct', null, true, 0, false, false, 'ss for ß'],
    ['Straße', ['Strasse'], 'de', 'correct', null, false, 0, false, false, 'folding is symmetric; the card itself has no ß, so there is nothing to remind of'],
    ['fuer', ['für'], 'de', 'correct', null, true, 0, false, false, 'ue for ü'],
    ['fur', ['für'], 'de', 'wrong', null, false, null, false, true, 'bare vowel for an umlaut in a short token: wrong, with the umlaut hint'],
    ['Maedchen', ['Mädchen'], 'de', 'correct', null, true, 0, false, false, ''],
    ['Madchen', ['Mädchen'], 'de', 'almost', 'typo', false, 0, false, true, 'bare vowel in a 7-letter token = 1 edit after folding'],
    ['schon', ['schön'], 'de', 'almost', 'typo', false, 0, false, true, '5 letters, 1 edit after folding (schon vs schoen)'],
    ['die Tuer', ['die Tür'], 'de', 'correct', null, true, 0, false, false, ''],
    ['Tür', ['die Tür'], 'de', 'almost', 'article_missing', false, 0, false, false, ''],
    ['Tuer', ['die Tür'], 'de', 'almost', 'article_missing', false, 0, false, false, 'remainder matches by folding'],
    ['Schmetterlnig', ['Schmetterling'], 'de', 'almost', 'typo', false, 0, false, false, 'adjacent transposition = 1 edit'],
    ['Shmeterling', ['Schmetterling'], 'de', 'almost', 'typo', false, 0, false, false, '2 edits, min length 11 -> allowance 2'],
    ['Schmetrlink', ['Schmetterling'], 'de', 'wrong', null, false, null, false, false, '3 edits'],
    ['Guten Morgan', ['Guten Morgen'], 'de', 'almost', 'typo', false, 0, false, false, ''],
    ['Morgen Guten', ['Guten Morgen'], 'de', 'wrong', null, false, null, false, false, 'word order matters'],
    ['gud', ['gut'], 'de', 'wrong', null, false, null, false, false, 'short token'],
    ['ich habe einen Hund', ['Ich habe einen Hund.'], 'de', 'correct', null, false, 0, false, false, 'sentence'],
    ['ich habe einem Hund', ['Ich habe einen Hund.'], 'de', 'wrong', null, false, null, false, false, 'einem/einen: protected determiners match exactly'],
    ['Ich habe Hund', ['Ich habe einen Hund.'], 'de', 'wrong', null, false, null, false, false, 'missing word (only a LEADING article may be omitted)'],
    ['einen Hund habe ich', ['Ich habe einen Hund.'], 'de', 'wrong', null, false, null, false, false, 'word order'],
    ['ich habe einen kleinen Hund', ['Ich habe einen kleinen Hund.'], 'de', 'correct', null, false, 0, false, false, ''],
    ['ich habe einen kleinem Hund', ['Ich habe einen kleinen Hund.'], 'de', 'almost', 'typo', false, 0, false, false, 'documented limitation: a 1-letter slip in a long non-determiner token is "almost"'],
    ['meiner Mutter', ['meine Mutter'], 'de', 'wrong', null, false, null, false, false, 'meiner/meine protected'],
    ['Haus Aufgabe', ['Hausaufgabe'], 'de', 'almost', 'spacing', false, 0, false, false, 'same letters, wrong word boundary'],
    ['E Mail', ['E-Mail'], 'de', 'correct', null, false, 0, false, false, 'hyphen equals space'],
    ['Email', ['E-Mail'], 'de', 'almost', 'spacing', false, 0, false, false, ''],
    ['Wie gehts', ['Wie geht\'s?'], 'de', 'correct', null, false, 0, false, false, ''],
    ['Entschuldigun', ['Entschuldigung'], 'de', 'almost', 'typo', false, 0, false, false, ''],
    ['Maedchen', ['Mädel', 'Mädchen'], 'de', 'correct', null, true, 1, false, false, 'synonym card matched (index 1)'],
    ['', ['der Hund'], 'de', 'wrong', null, false, null, false, false, 'empty answer'],
    ['?!', ['der Hund'], 'de', 'wrong', null, false, null, false, false, 'no tokens'],
    ['собака', ['der Hund'], 'de', 'wrong', null, false, null, false, false, 'answered in the wrong language'],
    ['Mädchen', ['Maedchen'], 'de', 'correct', null, false, 0, false, false, 'card stored with a digraph, answer has the umlaut: plain correct'],
    ['ich bin mude', ['Ich bin müde.'], 'de', 'wrong', null, false, null, false, true, 'sentence, bare vowel in a 4-letter token'],
    ['glücklich', ['unglücklich'], 'de', 'wrong', null, false, null, false, false, 'a missing prefix makes another word, not a typo'],
    ['unzufrieden', ['zufrieden'], 'de', 'wrong', null, false, null, false, false, 'an added prefix likewise'],
    ['die Hund', ['der Hund', 'Hund'], 'de', 'wrong', null, false, null, true, false, 'a synonym card without an article does not excuse a wrong article'],
    ['der Hund', ['der Hund (die Hunde)'], 'de', 'correct', null, false, 0, false, false, 'the bracketed part of a card is optional'],
    ['der Hund die Hunde', ['der Hund (die Hunde)'], 'de', 'correct', null, false, 0, false, false, 'typing it is fine too'],
    ['Hund', ['der Hund (die Hunde)'], 'de', 'almost', 'article_missing', false, 0, false, false, ''],
    ['sich erinnern', ['sich erinnern (an + Akk.)'], 'de', 'correct', null, false, 0, false, false, ''],
    ['(ugs.)', ['(ugs.)'], 'de', 'correct', null, false, 0, false, false, 'a side that is only a bracket keeps its text'],
    ['freuen', ['sich freuen'], 'de', 'wrong', null, false, null, false, false, 'documented limitation: "sich" is part of the answer'],
    ['Wie geht es?', ['Wie geht\'s?'], 'de', 'wrong', null, false, null, false, false, 'documented limitation: contractions are not expanded'],
    ['der Hund', ['der Hund, -e'], 'de', 'wrong', null, false, null, false, false, 'documented limitation: an ending after a comma is part of the text (write it in brackets)'],
  ];
  const uk: Row[] = [
    ['собака', ['собака'], 'uk', 'correct', null, false, 0, false, false, ''],
    ['Собака.', ['собака'], 'uk', 'correct', null, false, 0, false, false, ''],
    ['сабака', ['собака'], 'uk', 'almost', 'typo', false, 0, false, false, '6 letters, 1 edit'],
    ['кит', ['кіт'], 'uk', 'wrong', null, false, null, false, false, '3 letters: exact (and it is a different word)'],
    ['мясо', ['м\'ясо'], 'uk', 'correct', null, false, 0, false, false, 'apostrophe is optional'],
    ['м\\u2019ясо', ['м\'ясо'], 'uk', 'correct', null, false, 0, false, false, ''],
    ['в\\u0069кно', ['вікно'], 'uk', 'correct', null, false, 0, false, false, 'Latin i'],
    ['привіт', ['Привіт!'], 'uk', 'correct', null, false, 0, false, false, ''],
    ['превіт', ['Привіт!'], 'uk', 'almost', 'typo', false, 0, false, false, ''],
    ['привт', ['Привіт!'], 'uk', 'almost', 'typo', false, 0, false, false, 'min length 5 -> allowance 1'],
    ['тек', ['так'], 'uk', 'wrong', null, false, null, false, false, ''],
    ['доброго ранку', ['Доброго ранку'], 'uk', 'correct', null, false, 0, false, false, ''],
    ['доброго ранка', ['Доброго ранку'], 'uk', 'almost', 'typo', false, 0, false, false, ''],
    ['добрий ранок', ['Доброго ранку'], 'uk', 'wrong', null, false, null, false, false, 'too many edits'],
    ['я тебе кохаю', ['Я тебе кохаю!'], 'uk', 'correct', null, false, 0, false, false, ''],
    ['тебе я кохаю', ['Я тебе кохаю!'], 'uk', 'wrong', null, false, null, false, false, 'word order'],
    ['пес', ['собака', 'пес'], 'uk', 'correct', null, false, 1, false, false, 'synonym card matched (index 1)'],
    ['собака', ['собака', 'пес'], 'uk', 'correct', null, false, 0, false, false, ''],
    ['песс', ['собака', 'пес'], 'uk', 'wrong', null, false, null, false, false, ''],
    ['будь який', ['будь-який'], 'uk', 'correct', null, false, 0, false, false, ''],
    ['будьякий', ['будь-який'], 'uk', 'almost', 'spacing', false, 0, false, false, ''],
    ['strasse', ['straße'], 'uk', 'wrong', null, false, null, false, false, 'German folding applies only when lang is "de"'],
    ['Hund', ['der Hund'], 'uk', 'wrong', null, false, null, false, false, 'article rules apply only when lang is "de"'],
    ['сабака', ['собака', 'сабака'], 'uk', 'correct', null, false, 1, false, false, 'exact match on index 1 outranks "almost" on index 0'],
    ['правильно', ['неправильно'], 'uk', 'wrong', null, false, null, false, false, 'a missing prefix makes another word, not a typo'],
    ['безпечний', ['небезпечний'], 'uk', 'wrong', null, false, null, false, false, ''],
    ['робити', ['зробити'], 'uk', 'wrong', null, false, null, false, false, ''],
    ['замок', ['замок (на дверях)'], 'uk', 'correct', null, false, 0, false, false, 'the bracketed part of a card is optional'],
    ['замок на дверях', ['замок (на дверях)'], 'uk', 'correct', null, false, 0, false, false, ''],
    ['п"ять', ['п\'ять'], 'uk', 'correct', null, false, 0, false, false, '" typed for the apostrophe'],
    ['гава', ['ґава'], 'uk', 'correct', null, false, 0, false, false, 'ґ and г compare as one letter'],
    ['собака', ['собака, пес'], 'uk', 'wrong', null, false, null, false, false, 'documented limitation: a comma list is one text (use synonym cards)'],
  ];
  const render = (rows: Row[], title: string) => table(title, ['answer', 'accepted', 'verdict', 'reason', 'transliterated', 'matchedIndex', 'articleMismatch', 'umlautMissing', 'note'], rows.map(([ans, acc, lang, verdict, reason, tr, idx, am, um, n]) => {
    const r = checkAnswer({ answer: ev(ans), accepted: acc.map(ev), lang });
    check(`check[${lang}] ${ans} vs ${acc.join('|')}`, r, { verdict, matchedIndex: idx, transliterated: tr, reason, articleMismatch: am, umlautMissing: um });
    return [code(ans), acc.map(code).join(', '), `**${verdict}**`, reason ? '`' + reason + '`' : '`null`', String(tr), idx === null ? 'null' : String(idx), String(am), String(um), n];
  }));
  render(de, 'T9 checkAnswer lang=de');
  render(uk, 'T10 checkAnswer lang=uk');
}

// ---------- T11 applyReview ----------
{
  const T = 1_700_000_000_000;
  const P = (box: number, dueDelta: number, seen = 3, c = 2, a = 0, w = 1): ProgressState => ({ box, dueAt: T + dueDelta, seenCount: seen, correctCount: c, almostCount: a, wrongCount: w, lastSeenAt: T - 1000 });
  const cases: Array<[string, ProgressState | null, Verdict, { box: number; dueDelta: number }, string]> = [
    ['null (new)', null, 'correct', { box: 1, dueDelta: boxInterval(1) }, 'first success'],
    ['null (new)', null, 'almost', { box: 1, dueDelta: boxInterval(1) }, ''],
    ['null (new)', null, 'wrong', { box: 0, dueDelta: 0 }, 'due immediately'],
    ['box 0, dueAt T-5000', P(0, -5000), 'correct', { box: 1, dueDelta: boxInterval(1) }, 'failed card answered correctly'],
    ['box 0, dueAt T-5000', P(0, -5000), 'almost', { box: 1, dueDelta: boxInterval(1) }, '"almost" lifts box 0 to 1'],
    ['box 1, dueAt T (due: dueAt <= now)', P(1, 0), 'correct', { box: 2, dueDelta: boxInterval(2) }, 'boundary counts as due'],
    ['box 1, dueAt T+1000 (not due)', P(1, 1000), 'correct', { box: 1, dueDelta: 1000 }, 'early practice: box and dueAt unchanged'],
    ['box 3, dueAt T-1', P(3, -1), 'almost', { box: 3, dueDelta: boxInterval(3) }, '"almost" keeps the box, reschedules'],
    ['box 3, dueAt T+1000 (not due)', P(3, 1000), 'almost', { box: 3, dueDelta: 1000 }, 'early practice: unchanged'],
    ['box 4, dueAt T+1000 (not due)', P(4, 1000), 'wrong', { box: 2, dueDelta: 0 }, 'a slip in free practice: two levels down, due now'],
    ['box 1, dueAt T+1000 (not due)', P(1, 1000), 'wrong', { box: 0, dueDelta: 0 }, 'never below 0'],
    ['box 4, dueAt T-1', P(4, -1), 'correct', { box: 5, dueDelta: boxInterval(5) }, ''],
    ['box 5, dueAt T-1', P(5, -1), 'correct', { box: 5, dueDelta: boxInterval(5) }, 'box is capped at 5'],
    ['box 5, dueAt T-1', P(5, -1), 'wrong', { box: 0, dueDelta: 0 }, ''],
  ];
  table('T11 applyReview', ['prev', 'verdict', 'box', 'dueAt - T', 'note'], cases.map(([label, prev, verdict, exp, n]) => {
    const r = applyReview(prev, verdict, T);
    check(`applyReview ${label} ${verdict}`, { box: r.box, dueDelta: r.dueAt - T }, exp);
    const base = prev ?? { seenCount: 0, correctCount: 0, almostCount: 0, wrongCount: 0 };
    check(`applyReview counters ${label} ${verdict}`, [r.seenCount, r.correctCount, r.almostCount, r.wrongCount, r.lastSeenAt], [base.seenCount + 1, base.correctCount + (verdict === 'correct' ? 1 : 0), base.almostCount + (verdict === 'almost' ? 1 : 0), base.wrongCount + (verdict === 'wrong' ? 1 : 0), T]);
    return [label, verdict, String(exp.box), String(exp.dueDelta), n];
  }));
  const iv = [0, 1, 2, 3, 4, 5].map((b) => [String(b), String(boxInterval(b))]);
  check('intervals', iv.map((x) => x[1]), ['0', '72000000', '244800000', '590400000', '1195200000', '2577600000']);
  table('T11b boxInterval', ['box', 'boxInterval(box) ms'], iv);
}

// ---------- T12 pickNext ----------
{
  const F = 'foreign_to_native' as const;
  const N = 'native_to_foreign' as const;
  const now = 1000;
  const it = (cardId: number, direction: typeof F | typeof N, box: number, dueAt: number | null, batchId = 0): ScheduleItem => ({ cardId, direction, box, dueAt, batchId });
  const show = (items: ScheduleItem[]) => items.map((i) => `(${i.cardId},${i.direction === F ? 'F' : 'N'},${i.box},${i.dueAt === null ? 'new' : i.dueAt}${i.batchId === 0 ? '' : ',b' + i.batchId})`).join(' ');
  const cases: Array<[ScheduleItem[], number[], number, unknown, string]> = [
    [[], [], 0, null, 'no items'],
    [[it(1, F, 0, null)], [1], 0, { cardId: 1, direction: F, tier: 'new' }, 'the only card may repeat'],
    [[it(1, F, 2, 500), it(2, F, 0, null)], [], 0, { cardId: 1, direction: F, tier: 'due' }, 'due beats new'],
    [[it(1, F, 2, 100), it(2, F, 0, 900), it(3, F, 0, 800)], [], 0, { cardId: 3, direction: F, tier: 'due' }, 'due: lowest box first; failed items (box 0) oldest first'],
    [[it(1, F, 2, 100), it(2, F, 0, 900), it(3, F, 0, 800)], [3], 0, { cardId: 2, direction: F, tier: 'due' }, 'last asked card excluded'],
    [[it(1, F, 2, 100), it(2, F, 0, 900), it(3, F, 0, 800)], [3, 2], 0, { cardId: 1, direction: F, tier: 'due' }, 'recent cards excluded'],
    [[it(1, F, 1, 100), it(2, F, 1, 200)], [2, 1], 0, { cardId: 1, direction: F, tier: 'due' }, 'everything recent -> only the last asked card (2) is excluded'],
    [[it(1, F, 1, 1000)], [], 0, { cardId: 1, direction: F, tier: 'due' }, 'dueAt == now is due'],
    [[it(1, F, 1, 1001), it(2, F, 0, null)], [], 0, { cardId: 2, direction: F, tier: 'new' }, 'new beats practice'],
    [[it(5, N, 0, null), it(5, F, 0, null), it(3, N, 0, null)], [], 0, { cardId: 3, direction: N, tier: 'new' }, 'new, same batch: lowest cardId first'],
    [[it(5, N, 0, null), it(5, F, 0, null)], [], 0, { cardId: 5, direction: F, tier: 'new' }, 'new, same card: foreign_to_native first'],
    [[it(1, F, 0, 900), it(2, F, 1, 5000), it(3, F, 1, 5000), it(4, F, 1, 5000), it(5, F, 0, null)], [1, 2, 3], 0, { cardId: 5, direction: F, tier: 'new' }, 'failed card 1 is cooling down; a new card fills the gap'],
    [[it(1, F, 0, 900), it(2, F, 1, 5000), it(3, F, 1, 5000), it(4, F, 1, 5000), it(5, F, 1, 5000)], [4, 3, 2], 0, { cardId: 1, direction: F, tier: 'due' }, 'failed card 1 returns once 3 other cards were asked'],
    [[it(1, F, 1, 5000), it(2, F, 3, 5000), it(3, F, 5, 5000)], [], 0, { cardId: 1, direction: F, tier: 'practice' }, 'practice weights 16/4/1, total 21, r = 0'],
    [[it(1, F, 1, 5000), it(2, F, 3, 5000), it(3, F, 5, 5000)], [], 0.75, { cardId: 1, direction: F, tier: 'practice' }, 'r = 15.75 < 16'],
    [[it(1, F, 1, 5000), it(2, F, 3, 5000), it(3, F, 5, 5000)], [], 0.77, { cardId: 2, direction: F, tier: 'practice' }, 'r = 16.17 < 20'],
    [[it(1, F, 1, 5000), it(2, F, 3, 5000), it(3, F, 5, 5000)], [], 0.96, { cardId: 3, direction: F, tier: 'practice' }, 'r = 20.16 < 21'],
    [[it(1, F, 4, 5000), it(1, N, 1, 5000)], [], 0.05, { cardId: 1, direction: F, tier: 'practice' }, 'random mode: weights 2/16, total 18, r = 0.9'],
    [[it(1, F, 4, 5000), it(1, N, 1, 5000)], [], 0.5, { cardId: 1, direction: N, tier: 'practice' }, 'r = 9: the weaker direction is 8x more likely'],
    [[it(1, F, 1, 5000), it(2, F, 1, 5000)], [1], 0, { cardId: 2, direction: F, tier: 'practice' }, 'practice never repeats the last card'],
    [[it(2, F, 1, 5000), it(1, F, 1, 5000)], [], 0.5, { cardId: 2, direction: F, tier: 'practice' }, 'practice order is by cardId (input order irrelevant): weights 16/16, r = 16 -> second'],
    [[it(1, F, 1, 100), it(2, F, 1, 200), it(3, F, 1, 300)], [], 0, { cardId: 1, direction: F, tier: 'due' }, 'due, lowest box >= 1: one of its 3 items by rng (index floor(rng * 3))'],
    [[it(1, F, 1, 100), it(2, F, 1, 200), it(3, F, 1, 300)], [], 0.5, { cardId: 2, direction: F, tier: 'due' }, ''],
    [[it(1, F, 1, 100), it(2, F, 1, 200), it(3, F, 1, 300)], [], 0.99, { cardId: 3, direction: F, tier: 'due' }, ''],
    [[it(1, F, 1, 100), it(2, F, 0, 900)], [], 0.9, { cardId: 2, direction: F, tier: 'due' }, 'box 0 goes first and is never shuffled'],
    [[it(1, F, 2, 100), it(2, F, 1, 900), it(3, F, 1, 950)], [], 0.6, { cardId: 3, direction: F, tier: 'due' }, 'only the lowest box takes part: candidates are cards 2 and 3'],
    [[it(1, F, 0, null, 1), it(2, F, 0, null, 1), it(9, F, 0, null, 2)], [], 0, { cardId: 9, direction: F, tier: 'new' }, 'new: the most recently added batch first'],
    [[it(1, F, 0, null), it(2, F, 0, null, 3), it(3, F, 0, null, 3)], [], 0, { cardId: 2, direction: F, tier: 'new' }, 'inside a batch the lowest cardId; cards without a batch come last'],
  ];
  table('T12 pickNext', ['items (cardId,dir,box,dueAt[,batch])', 'recentCardIds', 'rng()', 'result', 'note'], cases.map(([items, recent, rnd, exp, n]) => {
    const r = pickNext(items, { now, rng: () => rnd, recentCardIds: recent });
    check(`pickNext ${show(items)} recent ${recent}`, r, exp);
    const res = exp === null ? '`null`' : `card ${(exp as { cardId: number }).cardId} ${(exp as { direction: string }).direction === F ? 'F' : 'N'} \`${(exp as { tier: string }).tier}\``;
    return [show(items) || '(none)', '[' + recent.join(', ') + ']', String(rnd), res, n];
  }));
}

// ---------- T13 cardStage ----------
{
  const dp = (box: number, seen: number) => ({ box, seen, dueAt: 0 });
  const cases: Array<[CardProgress, Mode, string, string]> = [
    [{ foreign_to_native: null, native_to_foreign: null }, 'random', 'new', ''],
    [{ foreign_to_native: dp(1, 1), native_to_foreign: null }, 'random', 'learning', ''],
    [{ foreign_to_native: dp(4, 6), native_to_foreign: dp(4, 5) }, 'random', 'learned', ''],
    [{ foreign_to_native: dp(5, 9), native_to_foreign: dp(3, 4) }, 'random', 'learning', 'both directions must reach box 4'],
    [{ foreign_to_native: dp(4, 6), native_to_foreign: null }, 'foreign_to_native', 'learned', 'only the admissible direction counts'],
    [{ foreign_to_native: dp(4, 6), native_to_foreign: null }, 'native_to_foreign', 'new', ''],
    [{ foreign_to_native: dp(0, 2), native_to_foreign: null }, 'foreign_to_native', 'learning', 'seen but failed'],
  ];
  const sh = (p: CardProgress['foreign_to_native']) => (p === null ? 'null' : `{box:${p.box},seen:${p.seen}}`);
  table('T13 cardStage', ['foreign_to_native', 'native_to_foreign', 'mode', 'cardStage', 'note'], cases.map(([p, mode, exp, n]) => { check(`stage ${JSON.stringify(p)} ${mode}`, cardStage(p, mode), exp); return [sh(p.foreign_to_native), sh(p.native_to_foreign), mode, '`' + exp + '`', n]; }));
}

// ---------- T14 time ----------
{
  const dk: Array<[string, number, string, string, string]> = [
    ['Date.UTC(2026, 0, 1, 21, 59, 59)', Date.UTC(2026, 0, 1, 21, 59, 59), 'Europe/Kyiv', '2026-01-01', 'UTC+2 in winter'],
    ['Date.UTC(2026, 0, 1, 22, 0, 0)', Date.UTC(2026, 0, 1, 22, 0, 0), 'Europe/Kyiv', '2026-01-02', ''],
    ['Date.UTC(2026, 6, 1, 20, 59, 59)', Date.UTC(2026, 6, 1, 20, 59, 59), 'Europe/Kyiv', '2026-07-01', 'UTC+3 in summer'],
    ['Date.UTC(2026, 6, 1, 21, 0, 0)', Date.UTC(2026, 6, 1, 21, 0, 0), 'Europe/Kyiv', '2026-07-02', ''],
    ['Date.UTC(2026, 0, 1, 23, 30, 0)', Date.UTC(2026, 0, 1, 23, 30, 0), 'UTC', '2026-01-01', ''],
    ['Date.UTC(2026, 0, 1, 4, 59, 0)', Date.UTC(2026, 0, 1, 4, 59, 0), 'America/New_York', '2025-12-31', ''],
  ];
  table('T14 dayKey', ['ms', 'timeZone', 'dayKey', 'note'], dk.map(([label, ms, tz, exp, n]) => { check(`dayKey ${label} ${tz}`, dayKey(ms, tz), exp); return ['`' + label + '`', tz, exp, n]; }));
  const sd: Array<[string, number, string]> = [['2026-03-01', -1, '2026-02-28'], ['2024-03-01', -1, '2024-02-29'], ['2026-12-31', 1, '2027-01-01'], ['2026-10-12', 0, '2026-10-12'], ['2026-10-12', -7, '2026-10-05']];
  table('T14b shiftDayKey', ['key', 'deltaDays', 'result'], sd.map(([k, d, exp]) => { check(`shift ${k} ${d}`, shiftDayKey(k, d), exp); return [k, String(d), exp]; }));
  const st: Array<[string[], string, number, string]> = [
    [[], '2026-10-12', 0, ''],
    [['2026-10-12'], '2026-10-12', 1, ''],
    [['2026-10-12', '2026-10-11', '2026-10-10'], '2026-10-12', 3, ''],
    [['2026-10-11', '2026-10-10'], '2026-10-12', 2, 'nothing yet today: the streak is still alive'],
    [['2026-10-10'], '2026-10-12', 0, 'a full day was missed'],
    [['2026-10-12', '2026-10-10'], '2026-10-12', 1, 'gap'],
  ];
  table('T14c computeStreak', ['activeDays', 'today', 'streak', 'note'], st.map(([days, today, exp, n]) => { check(`streak ${days}`, computeStreak(days, today), exp); return ['[' + days.join(', ') + ']', today, String(exp), n]; }));
}

// ---------- T15 searchKey ----------
{
  const cases: Array<[string, string]> = [['Schön', 'schoen'], ['schoen', 'schoen'], ['Straße', 'strasse'], ['Tür!', 'tuer'], ['Hund', 'hund']];
  table('T15 searchKey', ['input', 'searchKey(input)'], cases.map(([i, o]) => { check(`searchKey ${i}`, searchKey(i), o); return [code(i), code(o)]; }));
  const bare: Array<[string, string]> = [['schön', 'schon'], ['mädchen', 'madchen'], ['für', 'fur'], ['straße', 'strasse'], ['hund', 'hund']];
  table('T15b stripUmlauts', ['lower-case input', 'stripUmlauts(input)'], bare.map(([i, o]) => { check(`stripUmlauts ${i}`, stripUmlauts(i), o); return [code(i), code(o)]; }));
}

// ---------- T16 pluralUk ----------
{
  const forms = ['картка', 'картки', 'карток'] as const;
  const cases: Array<[number, string]> = [[0, 'карток'], [1, 'картка'], [2, 'картки'], [4, 'картки'], [5, 'карток'], [11, 'карток'], [12, 'карток'], [14, 'карток'], [21, 'картка'], [22, 'картки'], [25, 'карток'], [101, 'картка'], [111, 'карток'], [112, 'карток']];
  table('T16 pluralUk', ['n', "pluralUk(n, ['картка', 'картки', 'карток'])"], cases.map(([n, exp]) => { check('plural ' + n, pluralUk(n, forms), exp); return [String(n), exp]; }));
}

extraTables(check, table);

describe('SPEC section 4 tables', () => {
  it.each(collected.map((c, i) => ({ ...c, n: i + 1 })))('#$n $label', ({ actual, expected }) => {
    expect(JSON.stringify(actual)).toBe(JSON.stringify(expected));
  });

  it('contains every table row', () => {
    expect(collected.length).toBeGreaterThanOrEqual(380);
  });
});
