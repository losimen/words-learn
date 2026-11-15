// The items of «Імператив», built from content/imperative.ts. Ids (positional, append-only): scene 'im-s-NNN',
// transform 'im-t-NNN', three-forms 'im-f-<verb index>-<p>', note 'im-n-NNN-G' (note, gap), word-order 'im-o-NNN'.
// formKey = '<infinitive>:<p>' (p 0 du, 1 ihr, 2 Sie), so the weak forms are the cells of the verb table.
import {
  IMPERATIVE_NOTES, IMPERATIVE_SCENES, IMPERATIVE_STATEMENTS, IMPERATIVE_VERBS, IMPERATIVE_WORD_ORDER,
} from '../content/imperative';
import { normalizeItemAnswer } from '../normalize';
import type {
  GrammarItem, GrammarVerbRow, ImperativeVerbRow, ItemTrap, NoteItem, SceneItem, ThreeFormsItem, TransformItem, WordOrderItem,
} from '../types';
import { IMPERATIVE_LABELS, answersOf, imperativeTraps } from './frames';
import { ADDRESSEE_META, sceneAlt, sceneSvg } from './scene';

const serial = (i: number): string => String(i).padStart(3, '0');
const truncate = (text: string, max: number): string => ([...text].length <= max ? text : `${[...text].slice(0, max - 1).join('')}…`);

/** The verb row of an infinitive; throws for a verb the table does not have. */
export function imperativeVerbRow(inf: string): ImperativeVerbRow {
  const row = IMPERATIVE_VERBS.find((v) => v.inf === inf);
  if (row === undefined) throw new Error(`imperative: unknown verb ${inf}`);
  return row;
}

/** The verb table as the topic's paradigm: three forms (du, ihr, Sie) and their Ukrainian. */
export const IMPERATIVE_VERB_ROWS: readonly GrammarVerbRow[] = IMPERATIVE_VERBS.map((v) => ({
  inf: v.inf, uk: v.uk, forms: [...v.forms], formUk: [...v.formUk], why: v.why,
}));

/** A frame of a separable verb must end with its prefix: «{V} euer Zimmer auf!». */
function checkFrame(row: ImperativeVerbRow, frame: string, where: string): void {
  if (frame.split('{V}').length !== 2) throw new Error(`${where}: frame '${frame}' needs exactly one {V}`);
  if (!frame.endsWith('!')) throw new Error(`${where}: frame '${frame}' must end with '!'`);
  if (row.prefix !== null && !frame.endsWith(` ${row.prefix}!`)) throw new Error(`${where}: frame '${frame}' must end with the prefix ${row.prefix}`);
}

/** One piece of a parsed note body: text, a verb gap, or the prefix gap of the preceding separable verb. */
type NoteToken = { kind: 'text'; text: string } | { kind: 'gap'; inf: string; gap: number } | { kind: 'prefix'; gap: number };

/** Parses '[inf]' (a gap) and '[/]' (the prefix of the preceding separable verb) out of a note body. */
function parseNoteBody(body: string, where: string): NoteToken[] {
  const tokens: NoteToken[] = [];
  let gap = -1;
  let openPrefix: number | null = null;
  let last = 0;
  for (const match of body.matchAll(/\[([^\]]+)\]/gu)) {
    if (match.index > last) tokens.push({ kind: 'text', text: body.slice(last, match.index) });
    last = match.index + match[0].length;
    if (match[1] === '/') {
      if (openPrefix === null) throw new Error(`${where}: '[/]' without a separable verb before it`);
      tokens.push({ kind: 'prefix', gap: openPrefix });
      openPrefix = null;
      continue;
    }
    if (openPrefix !== null) throw new Error(`${where}: the separable verb of gap ${openPrefix} has no '[/]'`);
    gap += 1;
    const row = imperativeVerbRow(match[1]!);
    tokens.push({ kind: 'gap', inf: row.inf, gap });
    if (row.prefix !== null) openPrefix = gap;
  }
  if (openPrefix !== null) throw new Error(`${where}: the separable verb of gap ${openPrefix} has no '[/]'`);
  if (last < body.length) tokens.push({ kind: 'text', text: body.slice(last) });
  return tokens;
}

/** A part of a note as a prompt shows it: text, or a gap with its item, the infinitive (null: a prefix) and the expected text. */
export type NotePartDef =
  | { kind: 'text'; text: string }
  | { kind: 'gap'; itemId: string; infinitive: string | null; expected: string };

const noteItemId = (note: number, gap: number): string => `im-n-${serial(note)}-${gap}`;

/** The parts of note `note` (IMPERATIVE_NOTES index), with the ids of its gap items. */
export function noteParts(note: number): NotePartDef[] {
  const row = IMPERATIVE_NOTES[note];
  if (row === undefined) throw new Error(`imperative: no note ${note}`);
  const tokens = parseNoteBody(row.body, `note ${note}`);
  const infOf = new Map(tokens.flatMap((t) => (t.kind === 'gap' ? [[t.gap, t.inf] as const] : [])));
  return tokens.map((t): NotePartDef => {
    if (t.kind === 'text') return t;
    const verb = imperativeVerbRow(infOf.get(t.gap)!);
    if (t.kind === 'prefix') return { kind: 'gap', itemId: noteItemId(note, t.gap), infinitive: null, expected: verb.prefix! };
    return { kind: 'gap', itemId: noteItemId(note, t.gap), infinitive: verb.inf, expected: verb.forms[row.p] };
  });
}

/** The traps of a note gap: the slot alone, the prefix appended for a separable verb; none equal to an accepted answer. */
function noteTraps(row: ImperativeVerbRow, p: number, expected: string, accepted: readonly string[]): ItemTrap[] {
  const withPrefix = (form: string): string => (row.prefix === null ? form : `${form} ${row.prefix}`);
  const out: ItemTrap[] = [];
  for (let q = 0; q < 3; q++) {
    if (q === p) continue;
    for (const form of [row.forms[q]!, ...(q === 0 ? row.duAlt : [])]) {
      out.push({ text: withPrefix(form), why: `Це форма для ${IMPERATIVE_LABELS[q]}. Тут ${IMPERATIVE_LABELS[p]}: ${expected}`, otherForm: { kind: 'person', p: [q] } });
    }
  }
  if (row.prefix !== null) {
    const [verb, ...rest] = row.forms[p]!.split(' ');
    const why = `Префікс ${row.prefix} іде в кінець: ${expected}`;
    out.push({ text: [`${row.prefix}${verb}`, ...rest].join(' '), why, otherForm: { kind: 'prefix', prefix: row.prefix } });
    out.push({ text: row.forms[p]!, why, otherForm: { kind: 'prefix', prefix: row.prefix } });
  }
  // sein has its own trap for «bist» (Sei is not «bist» without -st)
  if (p === 0 && !row.traps.some((t) => t.p === 0 && t.form === row.presentDu)) {
    out.push({ text: withPrefix(row.presentDu), why: `-st відпадає: du ${row.presentDu} → ${expected}` });
  }
  if (p === 2) out.push({ text: withPrefix(row.forms[2].replace(/ Sie$/u, '')), why: `Sie обов'язкове: ${expected}` });
  for (const trap of row.traps) if (trap.p === p) out.push({ text: withPrefix(trap.form), why: trap.why });
  const seen = new Set(accepted.map((text) => normalizeItemAnswer('sentence', text)));
  return out.filter((trap) => {
    const key = normalizeItemAnswer('sentence', trap.text);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** A deterministic PRNG (mulberry32) seeded by a string: the tiles of an item are the same on every build. */
export function seededRng(seed: string): () => number {
  let a = 0;
  for (const ch of seed) a = (Math.imul(a, 31) + ch.codePointAt(0)!) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The words of a command as tiles: no terminal punctuation, no commas. */
export const tokensOf = (sentence: string): string[] => sentence.replace(/[!.?]+$/u, '').replace(/,/gu, '').split(' ').filter((w) => w !== '');

/** The tiles of a word-order item: shuffled (seeded by the id) until no accepted order is left as it is. */
function shuffledTiles(id: string, answers: readonly string[]): string[] {
  const tiles = tokensOf(answers[0]!);
  const accepted = new Set(answers.map((a) => normalizeItemAnswer('sentence', a)));
  const rng = seededRng(id);
  for (let attempt = 0; attempt < 100; attempt++) {
    const out = [...tiles];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    if (!accepted.has(normalizeItemAnswer('sentence', out.join(' ')))) return out;
  }
  throw new Error(`word-order ${id}: the tiles cannot be shuffled away from the answer`);
}

/** Items of «Імператив»; throws on content errors (unknown verbs, a scene whose person does not fit its addressee …). */
export function buildImperativeItems(): GrammarItem[] {
  const items: GrammarItem[] = [];
  const formKey = (verb: string, p: number): string => `${verb}:${p}`;

  IMPERATIVE_SCENES.forEach((s, i) => {
    const where = `scene ${i}`;
    const row = imperativeVerbRow(s.verb);
    const meta = ADDRESSEE_META[s.addressee];
    if (meta.p !== s.p) throw new Error(`${where}: ${s.addressee} is person ${meta.p}, not ${s.p}`);
    checkFrame(row, s.frame, where);
    const answers = answersOf(row, s.p, [s.frame], s.also);
    const item: SceneItem = {
      id: `im-s-${serial(i)}`, exercise: 'scene', verb: row.inf, p: s.p, formKey: formKey(row.inf, s.p),
      why: truncate(`${meta.ruleUk}. ${row.why}`, 120), answer: answers[0]!, alternatives: answers.slice(1), check: 'sentence',
      traps: imperativeTraps(row, s.p, [s.frame], s.also),
      addressee: s.addressee, label: s.label, emoji: meta.emoji, uk: s.uk, svg: sceneSvg(s.addressee, s.object), alt: sceneAlt(s.addressee, s.object),
    };
    items.push(item);
  });

  IMPERATIVE_STATEMENTS.forEach((s, i) => {
    const where = `statement ${i}`;
    const row = imperativeVerbRow(s.verb);
    checkFrame(row, s.frame, where);
    if (s.particle !== null && !s.frame.split(' ').includes(s.particle)) throw new Error(`${where}: the frame has no ${s.particle}`);
    const answers = answersOf(row, s.p, [s.frame], s.also);
    const item: TransformItem = {
      id: `im-t-${serial(i)}`, exercise: 'transform', verb: row.inf, p: s.p, formKey: formKey(row.inf, s.p), why: row.why,
      answer: answers[0]!, alternatives: answers.slice(1), check: 'sentence',
      traps: imperativeTraps(row, s.p, [s.frame], s.also, { statement: s.statement }),
      statement: s.statement, particle: s.particle,
    };
    items.push(item);
  });

  IMPERATIVE_VERBS.forEach((row, vi) => {
    checkFrame(row, row.cue.frame, `cue of ${row.inf}`);
    const rest = row.cue.frame.replace('{V}', '').replace(/[!.?]+$/u, '').trim();
    for (let p = 0; p < 3; p++) {
      const answers = answersOf(row, p, [row.cue.frame], []);
      const item: ThreeFormsItem = {
        id: `im-f-${vi}-${p}`, exercise: 'three-forms', verb: row.inf, p, formKey: formKey(row.inf, p), why: row.why,
        answer: answers[0]!, alternatives: answers.slice(1), check: 'sentence', traps: imperativeTraps(row, p, [row.cue.frame], []),
        group: `v${vi}`, cue: rest === '' ? row.inf : `${row.inf} · ${rest}`, uk: row.cue.uk,
      };
      items.push(item);
    }
  });

  IMPERATIVE_NOTES.forEach((note, ni) => {
    const tokens = parseNoteBody(note.body, `note ${ni}`);
    for (const t of tokens) {
      if (t.kind !== 'gap') continue;
      const row = imperativeVerbRow(t.inf);
      const withPrefix = (form: string): string => (row.prefix === null ? form : `${form} ${row.prefix}`);
      const answer = withPrefix(row.forms[note.p]);
      const alternatives = note.p === 0 ? row.duAlt.map(withPrefix) : [];
      const item: NoteItem = {
        id: noteItemId(ni, t.gap), exercise: 'note', verb: row.inf, p: note.p, formKey: formKey(row.inf, note.p),
        why: truncate(`${note.greeting.replace(/,$/u, '')} → ${IMPERATIVE_LABELS[note.p]}. ${row.why}`, 140),
        answer, alternatives, check: 'sentence', traps: noteTraps(row, note.p, answer, [answer, ...alternatives]),
        group: `n${ni}`, note: ni, gap: t.gap, infinitive: row.inf,
      };
      items.push(item);
    }
  });

  IMPERATIVE_WORD_ORDER.forEach((w, i) => {
    const where = `word-order ${i}`;
    const row = imperativeVerbRow(w.verb);
    checkFrame(row, w.frame, where);
    const id = `im-o-${serial(i)}`;
    const answers = answersOf(row, w.p, [w.frame], w.also);
    const item: WordOrderItem = {
      id, exercise: 'word-order', verb: row.inf, p: w.p, formKey: formKey(row.inf, w.p), why: row.why,
      answer: answers[0]!, alternatives: answers.slice(1), check: 'sentence',
      traps: imperativeTraps(row, w.p, [w.frame], w.also, { wordOrder: true }), tiles: shuffledTiles(id, answers), uk: w.uk,
    };
    items.push(item);
  });

  return items;
}
