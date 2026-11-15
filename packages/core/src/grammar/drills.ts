// The items of «Прийменники» (content/prepositions.ts) and «Порівняння» (content/comparison.ts): topics without a
// paradigm whose exercises reuse the generic kinds (sentences, context, transform, three-forms). Ids (positional,
// append-only): '<prefix>-s-NNN' sentences, '-c-NNN' context, '-x-NNN' transform, '-f-<adjective index>-<p>' three-forms.
// formKey = '<preposition>:0' / '<adjective>:<p>' (p 0 Komparativ, 1 Superlativ): the weak forms are by preposition and
// by comparison form.
import { COMPARISON_ADJECTIVES, COMPARISON_FIX, COMPARISON_SENTENCES, COMPARISON_TRANSLATE } from './content/comparison';
import { PREP_ARTICLE, PREP_FIX, PREP_PICK } from './content/prepositions';
import type {
  ContextItem, FixRow, GrammarItem, ItemTrap, RowTrap, SentenceItem, ThreeFormsItem, TransformItem,
} from './types';

const serial = (i: number): string => String(i).padStart(3, '0');
const formKey = (key: string, p: number): string => `${key}:${p}`;
const trapsOf = (traps: readonly RowTrap[]): ItemTrap[] => traps.map((t) => ({ text: t.text, why: t.why }));

/** The task line of «Виправ помилку». */
export const FIX_ASK = 'Напиши речення правильно:';

/** The cells of a «Порівняння» card: index = p. */
export const COMPARISON_LABELS: readonly string[] = ['Komparativ', 'Superlativ'];

export function gapOk(de: string, where: string): void {
  if (de.split('___').length !== 2) throw new Error(`${where}: '${de}' needs exactly one ___`);
}

export function fixItem(prefix: string, row: FixRow, i: number): TransformItem {
  if (row.wrong === row.right) throw new Error(`${prefix} fix ${i}: the wrong sentence is the right one`);
  return {
    id: `${prefix}-x-${serial(i)}`, exercise: 'transform', verb: row.key, p: row.p, formKey: formKey(row.key, row.p), why: row.why,
    answer: row.right, alternatives: [...row.also], check: 'sentence', statement: row.wrong, particle: null, ask: FIX_ASK, uk: row.uk,
  };
}

export function buildPrepositionItems(): GrammarItem[] {
  const items: GrammarItem[] = [];
  PREP_ARTICLE.forEach((row, i) => {
    gapOk(row.de, `pr article ${i}`);
    const item: SentenceItem = {
      id: `pr-s-${serial(i)}`, exercise: 'sentences', verb: row.prep, p: 0, formKey: formKey(row.prep, 0), why: row.why,
      answer: row.answer, alternatives: [...row.also], check: 'sentence', traps: trapsOf(row.traps),
      // the noun with its article is the cue: the learner needs its gender to choose the form
      de: `${row.de} (${row.noun})`, uk: row.uk, hint: null,
    };
    items.push(item);
  });
  PREP_PICK.forEach((row, i) => {
    gapOk(row.de, `pr pick ${i}`);
    const item: ContextItem = {
      id: `pr-c-${serial(i)}`, exercise: 'context', verb: row.prep, p: 0, formKey: formKey(row.prep, 0), why: row.why,
      answer: row.answer, alternatives: [...row.also], check: 'sentence', traps: trapsOf(row.traps), uk: row.uk, de: row.de, accept: [],
    };
    items.push(item);
  });
  PREP_FIX.forEach((row, i) => items.push(fixItem('pr', row, i)));
  return items;
}

/** The weak-form label of a preposition: «mit + Dativ». */
export function describePrepositionForm(prep: string): { label: string; form: string } {
  const akk = ['durch', 'für', 'gegen', 'ohne', 'um', 'bis'].includes(prep);
  return { label: `${prep} + ${akk ? 'Akkusativ' : 'Dativ'}`, form: prep };
}

function adjectiveIndex(adj: string, where: string): number {
  const i = COMPARISON_ADJECTIVES.findIndex((a) => a.adj === adj);
  if (i < 0) throw new Error(`${where}: unknown adjective ${adj}`);
  return i;
}

export function buildComparisonItems(): GrammarItem[] {
  const items: GrammarItem[] = [];
  COMPARISON_ADJECTIVES.forEach((row, ai) => {
    [row.komparativ, row.superlativ].forEach((answer, p) => {
      const item: ThreeFormsItem = {
        id: `cp-f-${ai}-${p}`, exercise: 'three-forms', verb: row.adj, p, formKey: formKey(row.adj, p), why: row.why,
        answer, alternatives: [], check: 'sentence', group: `cp-${ai}`, cue: row.adj, uk: row.uk,
        traps: trapsOf(row.traps.filter((t) => t.p === p)),
      };
      items.push(item);
    });
  });
  COMPARISON_SENTENCES.forEach((row, i) => {
    gapOk(row.de, `cp sentence ${i}`);
    adjectiveIndex(row.adj, `cp sentence ${i}`);
    const item: SentenceItem = {
      id: `cp-s-${serial(i)}`, exercise: 'sentences', verb: row.adj, p: row.p, formKey: formKey(row.adj, row.p), why: row.why,
      answer: row.answer, alternatives: [...row.also], check: 'sentence', traps: trapsOf(row.traps), de: row.de, uk: row.uk, hint: null,
    };
    items.push(item);
  });
  COMPARISON_TRANSLATE.forEach((row, i) => {
    gapOk(row.de, `cp translate ${i}`);
    adjectiveIndex(row.adj, `cp translate ${i}`);
    const item: ContextItem = {
      id: `cp-c-${serial(i)}`, exercise: 'context', verb: row.adj, p: row.p, formKey: formKey(row.adj, row.p), why: row.why,
      answer: row.answer, alternatives: [...row.also], check: 'sentence', traps: trapsOf(row.traps), uk: row.uk, de: row.de, accept: [],
    };
    items.push(item);
  });
  COMPARISON_FIX.forEach((row, i) => {
    adjectiveIndex(row.key, `cp fix ${i}`);
    items.push(fixItem('cp', row, i));
  });
  return items;
}

/** The weak-form label of a comparison form: «alt · Komparativ», with the form itself. */
export function describeComparisonForm(adj: string, p: number): { label: string; form: string } {
  const row = COMPARISON_ADJECTIVES[adjectiveIndex(adj, 'describe')]!;
  return { label: `${adj} · ${COMPARISON_LABELS[p] ?? ''}`, form: p === 0 ? row.komparativ : row.superlativ };
}
