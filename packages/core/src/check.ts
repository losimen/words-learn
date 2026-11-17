import { MAX_ANSWER_LENGTH, MAX_TOTAL_TYPOS } from './constants';
import { cleanText, foldGerman, stripUmlauts, tokenize } from './text';
import type { AlmostReason, CheckInput, CheckResult } from './types';
import { verbFormOf } from './verbs';
import { singularOf } from './nouns';

/** Optimal string alignment distance (insert, delete, substitute, adjacent transposition = 1 each), on code points. */
export function osaDistance(a: string, b: string): number {
  const s = [...a];
  const t = [...b];
  const n = s.length;
  const m = t.length;
  const d: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i]![0] = i;
  for (let j = 0; j <= m; j++) d[0]![j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[n]![m]!;
}

/** Articles that may be omitted/added at the START of a German answer at the price of an 'almost'. */
export const LEADING_ARTICLES_DE: ReadonlySet<string> = new Set(['der', 'die', 'das', 'ein', 'eine']);

const DETERMINER_STEMS = ['ein', 'kein', 'mein', 'dein', 'sein', 'ihr', 'unser', 'eur', 'dies', 'jed', 'welch'];
const DETERMINER_ENDINGS = ['', 'e', 'en', 'em', 'er', 'es'];
/** German tokens that must match exactly (after folding) whatever their length: 8 + 11 x 6 = 74 entries. */
export const PROTECTED_DE: ReadonlySet<string> = new Set([
  'der', 'die', 'das', 'den', 'dem', 'des', 'euer', 'ihnen',
  ...DETERMINER_STEMS.flatMap((stem) => DETERMINER_ENDINGS.map((ending) => stem + ending)),
]);

/** Allowed edits for one token; `minLen` = min(code points of the answer token, code points of the expected token). */
export function typoAllowance(minLen: number): number {
  return minLen <= 4 ? 0 : minLen <= 8 ? 1 : 2;
}

type Level = 'none' | 'almost' | 'translit' | 'exact';
interface Match {
  level: Level;
  reason: AlmostReason | null;
  articleMismatch: boolean;
  /** level 'translit' only: the answer has ae/oe/ue/ss where the expected token has ä/ö/ü/ß. */
  digraph: boolean;
  /** reason 'verb_form' only: the accepted text the answer is a form of, bracketed parts left out: the entry to type. */
  dictionaryForm?: string;
}
const NO_MATCH: Match = { level: 'none', reason: null, articleMismatch: false, digraph: false };
const RANK: Readonly<Record<Level, number>> = { none: 0, almost: 1, translit: 2, exact: 3 };
const UMLAUT = /[äöüß]/u;
/** Explanations in round or square brackets: "замок (на дверях)", "der Hund [die Hunde]". Not nested. */
const BRACKETED = /\([^()]*\)|\[[^[\]]*\]/gu;

/** Positional comparison of two token lists of equal length. The only 'almost' reason it produces is 'typo'. */
function matchTokens(a: readonly string[], e: readonly string[], lang: string): Match {
  if (a.length !== e.length || a.length === 0) return NO_MATCH;
  if (a.every((t, i) => t === e[i])) return { level: 'exact', reason: null, articleMismatch: false, digraph: false };
  const german = lang === 'de';
  const fa = german ? a.map(foldGerman) : a;
  const fe = german ? e.map(foldGerman) : e;
  if (fa.every((t, i) => t === fe[i])) {
    return { level: 'translit', reason: null, articleMismatch: false, digraph: e.some((t, i) => t !== a[i] && UMLAUT.test(t)) };
  }
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    const x = fa[i]!;
    const y = fe[i]!;
    if (x === y) continue;
    let allow = typoAllowance(Math.min([...a[i]!].length, [...e[i]!].length));
    if (german && (PROTECTED_DE.has(x) || PROTECTED_DE.has(y))) allow = 0;
    // A missing or added prefix (un-, не-, з-) makes another word, not a typo.
    if (x.endsWith(y) || y.endsWith(x)) allow = 0;
    if (allow === 0) return NO_MATCH;
    // The distance is never smaller than the difference in length: skip the quadratic work when that already fails.
    if (Math.abs([...x].length - [...y].length) > allow) return NO_MATCH;
    const distance = osaDistance(x, y);
    if (distance > allow) return NO_MATCH;
    total += distance;
  }
  if (total > MAX_TOTAL_TYPOS) return NO_MATCH;
  return { level: 'almost', reason: 'typo', articleMismatch: false, digraph: false };
}

/** The single-word alternatives of an accepted text (split at , ; /, bracketed parts left out): candidate infinitives. */
function singleWords(text: string): string[] {
  return text
    .replace(BRACKETED, ' ')
    .split(/[,;/]/)
    .map((part) => tokenize(part))
    .filter((words) => words.length === 1)
    .map((words) => words[0]!);
}

/**
 * A one-word answer that is a conjugated form of a verb the accepted text names ('мушу' for 'мусити').
 * The note names the whole accepted text: module words carry one meaning per card, so that is the single entry to type.
 * A legacy comma list still has to be typed whole, so the note names the whole list there.
 */
function matchVerbForm(a: readonly string[], text: string): Match {
  if (a.length !== 1) return NO_MATCH;
  for (const word of singleWords(text)) {
    if (verbFormOf(a[0]!, word)) {
      return { level: 'almost', reason: 'verb_form', articleMismatch: false, digraph: false, dictionaryForm: cleanText(text.replace(BRACKETED, ' ')) };
    }
  }
  return NO_MATCH;
}

function matchOne(a: readonly string[], e: readonly string[], lang: string): Match {
  if (a.length === 0 || e.length === 0) return NO_MATCH;
  const direct = matchTokens(a, e, lang);
  if (direct.level !== 'none') return direct;

  const fold = lang === 'de' ? foldGerman : (s: string) => s;
  if (fold(a.join('')) === fold(e.join(''))) return { level: 'almost', reason: 'spacing', articleMismatch: false, digraph: false };

  if (lang === 'de') {
    const answerHasArticle = LEADING_ARTICLES_DE.has(a[0]!);
    const expectedHasArticle = LEADING_ARTICLES_DE.has(e[0]!);
    if (expectedHasArticle && !answerHasArticle && e.length >= 2 && matchTokens(a, e.slice(1), lang).level !== 'none') {
      return { level: 'almost', reason: 'article_missing', articleMismatch: false, digraph: false };
    }
    if (answerHasArticle && !expectedHasArticle && a.length >= 2 && matchTokens(a.slice(1), e, lang).level !== 'none') {
      return { level: 'almost', reason: 'article_extra', articleMismatch: false, digraph: false };
    }
    if (
      answerHasArticle && expectedHasArticle && a[0] !== e[0] && a.length >= 2 && e.length >= 2 &&
      matchTokens(a.slice(1), e.slice(1), lang).level !== 'none'
    ) {
      return { level: 'none', reason: null, articleMismatch: true, digraph: false };
    }
  }
  return NO_MATCH;
}

/** Token lists an accepted text may be answered with: the whole text, and the text without its bracketed parts. */
function candidates(text: string): string[][] {
  const full = tokenize(text);
  const bare = tokenize(text.replace(BRACKETED, ' '));
  return bare.length > 0 && bare.join(' ') !== full.join(' ') ? [full, bare] : [full];
}

/** true when `a` equals `e` except that some tokens of `e` carry ä/ö/ü/ß where `a` has the bare a/o/u/ss. */
function missesUmlaut(a: readonly string[], e: readonly string[]): boolean {
  if (a.length !== e.length) return false;
  let differs = false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === e[i]) continue;
    if (!UMLAUT.test(e[i]!) || stripUmlauts(a[i]!) !== stripUmlauts(e[i]!)) return false;
    differs = true;
  }
  return differs;
}

/** Checks a typed answer against the accepted texts (SPEC 4.5). */
export function checkAnswer(input: CheckInput): CheckResult {
  const wrong: CheckResult = { verdict: 'wrong', matchedIndex: null, transliterated: false, reason: null, articleMismatch: false, umlautMissing: false };
  if ([...input.answer].length > MAX_ANSWER_LENGTH) return wrong;
  const a = tokenize(input.answer);
  let best: Match = NO_MATCH;
  let bestIndex: number | null = null;
  let articleMismatch = false;
  let umlautMissing = false;
  for (let i = 0; i < input.accepted.length; i++) {
    for (const e of candidates(input.accepted[i]!)) {
      const m = matchOne(a, e, input.lang);
      if (m.articleMismatch) articleMismatch = true;
      if (input.lang === 'de' && missesUmlaut(a, e)) umlautMissing = true;
      if (RANK[m.level] > RANK[best.level]) {
        best = m;
        bestIndex = i;
      }
    }
    // The conjugation tables are German and Ukrainian: an English answer is never a «verb form» of its entry.
    const form = input.lang === 'en' ? NO_MATCH : matchVerbForm(a, input.accepted[i]!);
    if (RANK[form.level] > RANK[best.level]) {
      best = form;
      bestIndex = i;
    }
  }
  // «der Hund» for «der Hund, die Hunde»: the singular is right, the plural is missing.
  if (best.level === 'none' && input.lang === 'de') {
    for (let i = 0; i < input.accepted.length; i++) {
      const singular = singularOf(input.accepted[i]!);
      if (singular === null) continue;
      const m = matchOne(a, tokenize(singular), input.lang);
      if (m.level !== 'none' && m.reason !== 'article_missing') {
        best = { level: 'almost', reason: 'plural_missing', articleMismatch: false, digraph: false };
        bestIndex = i;
        break;
      }
    }
  }
  if (best.level === 'exact' || best.level === 'translit') {
    return { verdict: 'correct', matchedIndex: bestIndex, transliterated: best.digraph, reason: null, articleMismatch: false, umlautMissing: false };
  }
  // An added article is tolerated only when no accepted text says that the article is a different one.
  if (best.level === 'almost' && !(best.reason === 'article_extra' && articleMismatch)) {
    const result: CheckResult = {
      verdict: 'almost', matchedIndex: bestIndex, transliterated: false, reason: best.reason, articleMismatch: false, umlautMissing,
    };
    return best.dictionaryForm === undefined ? result : { ...result, dictionaryForm: best.dictionaryForm };
  }
  return { ...wrong, articleMismatch, umlautMissing };
}
