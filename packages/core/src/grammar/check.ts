// Strict answer check for grammar forms (no typo tolerance, see decisions «Checking»).
import { cleanText, foldGerman } from '../text';
import { formOf } from './topics';
import type { FormCheckResult, GrammarExpectation, GrammarVerbRow, OtherForm } from './types';

/**
 * Trim, collapse spaces, case-insensitive. A gap written as "...", "…" or "___" counts as a space, so "stehe ... auf"
 * is "stehe auf". Nothing else: no typo tolerance.
 */
const norm = (s: string): string => cleanText(s.replace(/\.{2,}|…|_+/gu, ' ')).toLowerCase();

/** The same answer: the same norm on both sides, and the German folding (ä = ae, ß = ss …). */
export function sameGrammarAnswer(typed: string, expected: string): boolean {
  return foldGerman(norm(typed)) === foldGerman(norm(expected));
}

/** The gaps "___" of a German sentence: one, or two for a separable verb («Ich ___ jeden Tag um 7 Uhr ___»). */
export function gapCount(de: string): number {
  return (de.match(/___/gu) ?? []).length;
}

/**
 * Strict check of a typed form against the expected answers. `verbs` is the conjugation table of the topic the item
 * belongs to (empty for a lexicon topic). A wrong answer that is another form of the same paradigm (`muss` for du), the
 * right form of another verb of the topic (`darf` for können) or a separable verb without its prefix (`stehe` for
 * `stehe auf`, `aufstehe` for it) carries `otherForm`, so the UI can say which form it is.
 */
export function checkForm(answer: string, expected: GrammarExpectation, verbs: readonly GrammarVerbRow[]): FormCheckResult {
  const a = norm(answer);
  const forms = expected.answers ?? [formOf(verbs, expected.verb, expected.p), ...(expected.accept ?? []).map((v) => formOf(verbs, v, expected.p))];
  if (forms.some((f) => norm(f) === a)) return { verdict: 'correct', transliterated: false };
  const folded = foldGerman(a);
  if (forms.some((f) => foldGerman(norm(f)) === folded)) return { verdict: 'correct', transliterated: true };

  // The other forms are looked for only for a verb of the paradigm: a lexicon word has no other forms.
  if (!verbs.some((v) => v.inf === expected.verb)) return { verdict: 'wrong', transliterated: false };

  const persons: number[] = [];
  for (let q = 0; q < 7; q++) {
    if (q !== expected.p && foldGerman(norm(formOf(verbs, expected.verb, q))) === folded) persons.push(q);
  }
  if (persons.length > 0) return { verdict: 'wrong', transliterated: false, otherForm: { kind: 'person', p: persons } satisfies OtherForm };

  // «stehe auf» is a finite word and a prefix: the prefix at the end of the sentence, «stehe», «aufstehe» are its mistakes.
  const parts = norm(forms[0]!).split(' ');
  if (parts.length === 2) {
    const [finite, prefix] = parts as [string, string];
    if (folded === foldGerman(finite) || folded === foldGerman(prefix + finite)) {
      return { verdict: 'wrong', transliterated: false, otherForm: { kind: 'prefix', prefix } satisfies OtherForm };
    }
  }

  for (const row of verbs) {
    if (row.inf !== expected.verb && foldGerman(norm(formOf(verbs, row.inf, expected.p))) === folded) {
      return { verdict: 'wrong', transliterated: false, otherForm: { kind: 'verb', verb: row.inf } };
    }
  }
  return { verdict: 'wrong', transliterated: false };
}
