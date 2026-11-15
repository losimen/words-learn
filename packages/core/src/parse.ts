import { MAX_BULK_LINES, MAX_SIDE_LENGTH } from './constants';
import { missingPlural } from './nouns';
import { cleanText, compareKey, detectScript } from './text';
import type { DraftResult, LineResult, SideResult } from './types';

/** Hyphen-like characters weigh 1, dash-like characters weigh 2 ("--" is what smart punctuation turns into a dash). */
const DASH_WEIGHT: Readonly<Record<string, number>> = {
  '-': 1, '\u{2010}': 1, '\u{2011}': 1, '\u{2212}': 1,
  '\u{2012}': 2, '\u{2013}': 2, '\u{2014}': 2, '\u{2015}': 2,
};
const DASH_RUN = /[-\u{2010}-\u{2015}\u{2212}]+/gu;
/** A list bullet at the start of a line: - * U+2022 U+00B7 U+25AA U+25E6 U+2023 U+2043, followed by whitespace. */
const BULLET = /^\s*[-*\u{2022}\u{00B7}\u{25AA}\u{25E6}\u{2023}\u{2043}]\s+/u;
/** The numbering of a pasted list at the start of a line: "1. " or "12) ". */
const NUMBERING = /^\d{1,3}[.)]\s+(?=\S)/u;
const LINE_BREAK = /\r\n|[\n\r\u{2028}\u{2029}]/u;

interface Run {
  start: number;
  end: number;
  weight: number;
}

function dashRuns(line: string): Run[] {
  const runs: Run[] = [];
  for (const m of line.matchAll(DASH_RUN)) {
    let weight = 0;
    for (const ch of m[0]) weight += DASH_WEIGHT[ch] ?? 0;
    runs.push({ start: m.index, end: m.index + m[0].length, weight });
  }
  return runs;
}

function scriptsDiffer(a: string, b: string): boolean {
  const x = detectScript(a);
  const y = detectScript(b);
  return (x === 'latin' && y === 'cyrillic') || (x === 'cyrillic' && y === 'latin');
}

function isSpaced(line: string, run: Run): boolean {
  return run.start > 0 && run.end < line.length && /\s/u.test(line.charAt(run.start - 1)) && /\s/u.test(line.charAt(run.end));
}

/**
 * Validates one card side on its own (used by makeDraft and by card edits).
 * A side must have at least one letter or digit, at most MAX_SIDE_LENGTH code points, and no strong separator run.
 */
export function validateSide(text: string): SideResult {
  const cleaned = cleanText(text);
  if (compareKey(cleaned) === '') return { ok: false, error: 'empty_side' };
  if (hasStrongSeparator(cleaned)) return { ok: false, error: 'multiple_separators' };
  if ([...cleaned].length > MAX_SIDE_LENGTH) return { ok: false, error: 'too_long' };
  return { ok: true, text: cleaned };
}

/** validateSide for the German side: a noun must come with its plural (missingPlural). */
export function validateForeignSide(text: string): SideResult {
  const side = validateSide(text);
  if (side.ok && missingPlural(side.text)) return { ok: false, error: 'plural_missing' };
  return side;
}

/** Builds a card draft from two already separated sides (web "one word" form); applies the same swap rule as a line. */
export function makeDraft(left: string, right: string): DraftResult {
  const l = validateSide(left);
  if (!l.ok) return l;
  const r = validateSide(right);
  if (!r.ok) return r;
  if (detectScript(l.text) === 'cyrillic' && detectScript(r.text) === 'latin') {
    return { ok: true, draft: { foreign: r.text, native: l.text, swapped: true } };
  }
  return { ok: true, draft: { foreign: l.text, native: r.text, swapped: false } };
}

/** Parses one `left --- right` line (SPEC 4.4). */
export function parseCardLine(rawLine: string): DraftResult {
  const line = cleanText(rawLine).replace(BULLET, '');
  const runs = dashRuns(line);

  // Tier 1 - strong: a run of weight >= 3.
  const strong = runs.filter((r) => r.weight >= 3);
  if (strong.length >= 2) return { ok: false, error: 'multiple_separators' };
  const s = strong[0];
  if (s) return makeDraft(line.slice(0, s.start), line.slice(s.end));

  // Tier 2 - weak: exactly one run of weight 2; otherwise (no run of weight 2) exactly one spaced run of weight 1.
  const medium = runs.filter((r) => r.weight === 2);
  let weak: Run | undefined;
  if (medium.length === 1) {
    weak = medium[0];
  } else if (medium.length === 0) {
    const spaced = runs.filter((r) => r.weight === 1 && isSpaced(line, r));
    if (spaced.length === 1) weak = spaced[0];
  }
  if (!weak) return { ok: false, error: 'no_separator' };
  const left = line.slice(0, weak.start);
  const right = line.slice(weak.end);
  // A weak separator counts only when it is unambiguous: both sides non-empty and written in different scripts.
  if (compareKey(left) === '' || compareKey(right) === '' || !scriptsDiffer(left, right)) {
    return { ok: false, error: 'no_separator' };
  }
  return makeDraft(left, right);
}

/** Parses a multi-line text: one result per non-empty line, in order. */
export function parseCardText(text: string): LineResult[] {
  const lines = text.split(LINE_BREAK).map((rawLine, i) => ({ line: i + 1, raw: cleanText(rawLine) })).filter((l) => l.raw !== '');
  // A pasted numbered list ("1. der Hund - собака"): the numbering is dropped only when EVERY line carries it.
  const numbered = lines.length >= 2 && lines.every((l) => NUMBERING.test(l.raw));
  return lines.map(({ line, raw }, index) => {
    if (index >= MAX_BULK_LINES) return { line, raw, ok: false, error: 'too_many_lines' };
    return { line, raw, ...parseCardLine(numbered ? raw.replace(NUMBERING, '') : raw) };
  });
}

/** true when at least one line is a valid card or carries an explicit (strong) separator. Used by bot routing. */
export function looksLikeCardInput(text: string): boolean {
  return parseCardText(text).some((r) => r.ok || r.error !== 'no_separator');
}

/** true when the text contains a strong separator run (weight >= 3) anywhere. Used to reject edits like "a --- b". */
export function hasStrongSeparator(text: string): boolean {
  return dashRuns(cleanText(text)).some((r) => r.weight >= 3);
}

/**
 * true when some line has a spaced dash run of weight 2 and no strong run: possibly a `---` that a phone turned into
 * one dash. Used by bot routing for texts that did not parse as card input.
 */
export function hasWeakDash(text: string): boolean {
  return text.split(LINE_BREAK).some((rawLine) => {
    const line = cleanText(rawLine).replace(BULLET, '');
    const runs = dashRuns(line);
    return !runs.some((r) => r.weight >= 3) && runs.some((r) => r.weight === 2 && isSpaced(line, r));
  });
}
