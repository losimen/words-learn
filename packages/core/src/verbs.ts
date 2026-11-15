// Conjugated forms of the verbs the trainer knows, so that «мушу» for «мусити» or «muss» for «müssen» is named as a
// form of the verb and not graded as a plain wrong word. Conservative on purpose: only the listed verbs, and only a
// whole single-word answer that is one of their forms. Append rows to extend; nothing else is inferred.
import { HABEN_SEIN_VERBS } from './grammar/content/haben-sein';
import { MODAL_VERBS } from './grammar/content/modal-verbs';
import { foldGerman, tokenize } from './text';

/** A verb the answer may name by a conjugated form. `infinitive` is the dictionary form, shown to the learner. */
export interface VerbParadigm {
  infinitive: string;
  /** Tokenized, folded (foldGerman) forms in the language of the infinitive, without the infinitive itself. */
  forms: ReadonlySet<string>;
}

/** Ukrainian verbs: present and past forms (1st–3rd person, past by gender and number). Infinitive → forms. */
const UK_VERBS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['могти', ['можу', 'можеш', 'може', 'можемо', 'можете', 'можуть', 'міг', 'могла', 'могло', 'могли']],
  ['вміти', ['умію', 'вмієш', 'вміє', 'вміємо', 'вмієте', 'вміють', 'вмів', 'вміла', 'вміло', 'вміли']],
  ['хотіти', ['хочу', 'хочеш', 'хоче', 'хочемо', 'хочете', 'хочуть', 'хотів', 'хотіла', 'хотіло', 'хотіли']],
  ['мусити', ['мушу', 'мусиш', 'мусить', 'мусимо', 'мусите', 'мусять', 'мусив', 'мусила', 'мусило', 'мусили']],
  ['мати', ['маю', 'маєш', 'має', 'маємо', 'маєте', 'мають', 'мав', 'мала', 'мало', 'мали']],
  ['бути', ['є', 'буду', 'будеш', 'буде', 'будемо', 'будете', 'будуть', 'був', 'була', 'було', 'були']],
];

/** German Präteritum of the modal verbs (the present comes from grammar's MODAL_VERBS). Infinitive → forms. */
const DE_PRETERITE: Readonly<Record<string, readonly string[]>> = {
  können: ['konnte', 'konnten'],
  wollen: ['wollte', 'wollten'],
  müssen: ['musste', 'mussten'],
  sollen: ['sollte', 'sollten'],
  dürfen: ['durfte', 'durften'],
  mögen: ['mochte', 'mochten'],
};

/** The form used for lookups: tokenize (Latin look-alikes of Cyrillic letters included) and folded. */
const norm = (s: string): string => foldGerman(tokenize(s).join(' '));

function paradigm(infinitive: string, forms: readonly string[]): readonly [string, VerbParadigm] {
  const key = norm(infinitive);
  const set = new Set(forms.map(norm).filter((f) => f !== key));
  return [key, { infinitive, forms: set }];
}

const PARADIGMS: ReadonlyMap<string, VerbParadigm> = new Map([
  ...MODAL_VERBS.map((row) => paradigm(row.inf, [...row.forms, ...(DE_PRETERITE[row.inf] ?? [])])),
  ...HABEN_SEIN_VERBS.map((row) => paradigm(row.inf, row.forms)),
  ...UK_VERBS.map(([inf, forms]) => paradigm(inf, forms)),
]);

/** The paradigm whose infinitive is `token` (already tokenized: lower case, one word); undefined for any other word. */
export function verbByInfinitive(token: string): VerbParadigm | undefined {
  return PARADIGMS.get(norm(token));
}

/** The paradigm of `token` when `answer` (one tokenized word) is one of its forms, else undefined. */
export function verbFormOf(answer: string, token: string): VerbParadigm | undefined {
  const verb = verbByInfinitive(token);
  return verb && verb.forms.has(norm(answer)) ? verb : undefined;
}
