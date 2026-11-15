// Frames of «Імператив»: a German command with one verb slot '{V}' (for Sie the slot form is «<verb> Sie»), the
// separable prefix written literally at the end. From a frame and a verb row this file builds the accepted answers
// (the forms of the person, the optional du -e, «bitte» moved to the start or the end) and the known wrong answers
// with their targeted «why» (decisions «Імператив» §3.1).
import { normalizeItemAnswer } from '../normalize';
import type { ImperativeVerbRow, ItemTrap } from '../types';

/** The pronoun labels of the paradigm: index = p (0 du, 1 ihr, 2 Sie). */
export const IMPERATIVE_LABELS = ['du', 'ihr', 'Sie'] as const;

/** The default «who is it for» hints of the persons, used in the «other person» feedback. */
const PERSON_HINTS = [' (одна людина, на «ти»)', ' (кілька людей, на «ви»)', ' (ввічливо)'] as const;

/** The verb slot of a frame. */
const SLOT = '{V}';

const capitalise = (s: string): string => (s === '' ? s : s[0]!.toUpperCase() + s.slice(1));

/** The frame with `form` in its slot, the first letter upper case: ('{V} mal!', 'sieh') → «Sieh mal!». */
export function expandFrame(frame: string, form: string): string {
  if (frame.split(SLOT).length !== 2) throw new Error(`frame '${frame}' must have exactly one ${SLOT}`);
  return capitalise(frame.replace(SLOT, form));
}

/** The frame without its separable prefix at the end: ('{V} das Zimmer auf!', 'auf') → '{V} das Zimmer!'. */
function withoutPrefix(frame: string, prefix: string): string | null {
  const re = new RegExp(` ${prefix}([!.?]?)$`, 'u');
  return re.test(frame) ? frame.replace(re, '$1') : null;
}

/**
 * «Geben Sie mir bitte das Handy!» → «Bitte geben Sie mir das Handy!» and «Geben Sie mir das Handy, bitte!»: a «bitte»
 * anywhere inside the sentence may move to the start or the end.
 */
function bitteVariants(sentence: string): string[] {
  const body = sentence.replace(/[!.?]+$/u, '');
  const words = body.split(' ');
  const at = words.indexOf('bitte');
  if (at < 1 || at === words.length - 1) return [];
  const rest = [...words.slice(0, at), ...words.slice(at + 1)].join(' ');
  return [`Bitte ${rest[0]!.toLowerCase()}${rest.slice(1)}!`, `${rest}, bitte!`];
}

/** The forms of a person: forms[p], and for du the optional -e forms (duAlt). */
const formsOf = (row: ImperativeVerbRow, p: number): string[] => [row.forms[p]!, ...(p === 0 ? row.duAlt : [])];

/** Removes repeats by the sentence norm, keeping the first spelling. */
function dedupe(list: readonly string[]): string[] {
  const seen = new Set<string>();
  return list.filter((text) => {
    const key = normalizeItemAnswer('sentence', text);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The accepted answers of person `p` in `frames`: every form × every frame, then `also` (full sentences), then the
 * «bitte» moves of each. The first one is the canonical answer.
 */
export function answersOf(row: ImperativeVerbRow, p: number, frames: readonly string[], also: readonly string[]): string[] {
  const base = [...frames.flatMap((frame) => formsOf(row, p).map((form) => expandFrame(frame, form))), ...also];
  return dedupe([...base, ...base.flatMap(bitteVariants)]);
}

/** What the traps need beyond the row: how to name the persons, the statement of «Скажи як наказ», word-order rules. */
export interface TrapContext {
  /** « (кілька дітей чи друзів)»: the hint after a person's label; default: PERSON_HINTS */
  personHint?: (q: number) => string;
  /** the Präsens statement of a transform item: typing it back is a trap */
  statement?: string;
  /** word-order items: the prefix right after the verb is a trap too */
  wordOrder?: boolean;
}

/**
 * The known wrong answers of person `p` in `frames` (§3.1, in this order): another person's form, the pronoun kept,
 * the -st kept, Sie dropped or first, a glued or misplaced separable prefix, the row's own traps, and for a transform
 * the statement itself. A trap that normalises to an accepted answer is dropped.
 */
export function imperativeTraps(
  row: ImperativeVerbRow, p: number, frames: readonly string[], also: readonly string[], ctx: TrapContext = {},
): ItemTrap[] {
  const accepted = answersOf(row, p, frames, also);
  const expected = accepted[0]!;
  const hint = ctx.personHint ?? ((q: number) => PERSON_HINTS[q] ?? '');
  const label = (q: number): string => IMPERATIVE_LABELS[q] ?? String(q);
  const out: ItemTrap[] = [];
  const each = (slot: string, why: string, extra: Partial<ItemTrap> = {}): void => {
    for (const frame of frames) out.push({ text: expandFrame(frame, slot), why, ...extra });
  };

  for (let q = 0; q < 3; q++) {
    if (q === p) continue;
    for (const form of formsOf(row, q)) {
      each(form, `Це форма для ${label(q)}${hint(q)}. Тут ${label(p)}: ${expected}`, { otherForm: { kind: 'person', p: [q] } });
    }
  }
  if (p === 0) for (const form of formsOf(row, 0)) each(`${form} du`, `У наказі du немає: ${expected}`);
  if (p === 1) {
    each(`${row.forms[1]} ihr`, `У наказі ihr немає: ${expected}`);
    each(`ihr ${row.forms[1]}`, `У наказі ihr немає: ${expected}`);
  }
  // sein has its own trap for «bist» (Sei is not «bist» without -st)
  if (p === 0 && !row.traps.some((t) => t.p === 0 && t.form === row.presentDu)) {
    each(row.presentDu, `-st відпадає: du ${row.presentDu} → ${capitalise(row.forms[0])}!`);
  }
  if (p === 2) {
    const verb = row.forms[2].replace(/ Sie$/u, '');
    each(verb, `Sie обов'язкове: ${expected}`);
    each(`Sie ${verb}`, `Спершу дієслово, потім Sie: ${expected}`);
  }
  if (row.prefix !== null) {
    const prefix = row.prefix;
    const why = `Префікс ${prefix} іде в кінець: ${expected}`;
    for (const frame of frames) {
      const bare = withoutPrefix(frame, prefix);
      if (bare === null) continue;
      for (const form of formsOf(row, p)) {
        const [verb, ...rest] = form.split(' ');
        const glued = [`${prefix}${verb}`, ...rest].join(' ');
        out.push({ text: expandFrame(bare, glued), why, otherForm: { kind: 'prefix', prefix } });
        if (ctx.wordOrder === true) out.push({ text: expandFrame(bare, `${form} ${prefix}`), why, otherForm: { kind: 'prefix', prefix } });
      }
    }
  }
  for (const trap of row.traps) if (trap.p === p) each(trap.form, trap.why);
  if (ctx.statement !== undefined) out.push({ text: ctx.statement, why: `Це ще розповідь. Наказ: ${expected}` });

  const acceptedKeys = new Set(accepted.map((text) => normalizeItemAnswer('sentence', text)));
  const seen = new Set<string>();
  return out.filter((trap) => {
    const key = normalizeItemAnswer('sentence', trap.text);
    if (acceptedKeys.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
