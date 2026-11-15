// The table of «Відмінки» and the items of the module, built from content/cases.ts. Every answer comes from the table
// (articleOf), so a content row cannot disagree with it. Ids (positional, append-only): three-forms
// 'cs-f-<case>-<gender>-<determiner>', contrast 'cs-q-NNN-<case>', sentences 'cs-s-NNN', context 'cs-c-NNN', transform
// 'cs-x-NNN'. formKey = '<case>-<gender>:<determiner>': the weak forms are the cells of the table.
import { CASE_DOUBLES, CASE_FIX, CASE_SENTENCES, CASE_TRIOS } from '../content/cases';
import { fixItem, gapOk } from '../drills';
import type {
  CaseGap, ContextItem, ContrastItem, Determiner, GermanCase, GermanGender, GrammarItem, ItemTrap, SentenceItem, ThreeFormsItem,
} from '../types';

const serial = (i: number): string => String(i).padStart(3, '0');

/** The table: case → gender → determiner (der, ein, kein, mein). `null`: «ein» has no plural. */
export const CASE_TABLE: Readonly<Record<GermanCase, Readonly<Record<GermanGender, readonly [string, string | null, string, string]>>>> = {
  nom: { m: ['der', 'ein', 'kein', 'mein'], f: ['die', 'eine', 'keine', 'meine'], n: ['das', 'ein', 'kein', 'mein'], pl: ['die', null, 'keine', 'meine'] },
  akk: { m: ['den', 'einen', 'keinen', 'meinen'], f: ['die', 'eine', 'keine', 'meine'], n: ['das', 'ein', 'kein', 'mein'], pl: ['die', null, 'keine', 'meine'] },
  dat: { m: ['dem', 'einem', 'keinem', 'meinem'], f: ['der', 'einer', 'keiner', 'meiner'], n: ['dem', 'einem', 'keinem', 'meinem'], pl: ['den', null, 'keinen', 'meinen'] },
};

export const GERMAN_CASES: readonly GermanCase[] = ['nom', 'akk', 'dat'];
export const GERMAN_GENDERS: readonly GermanGender[] = ['m', 'f', 'n', 'pl'];
const DETERMINERS: readonly Determiner[] = [0, 1, 2, 3];

/** The cells of a «Таблиця» card: index = determiner. */
export const CASE_LABELS: readonly string[] = ['der/die/das', 'ein/eine', 'kein/keine', 'mein/meine'];

/** The name of a case, the questions of the card (as on the learner's own table), the question of a «Три відмінки» line. */
const CASE_META: Readonly<Record<GermanCase, { name: string; ask: string; label: string }>> = {
  nom: { name: 'Nominativ', ask: 'Wer? Was?', label: 'Wer?' },
  akk: { name: 'Akkusativ', ask: 'Wen? Wohin?', label: 'Wen?' },
  dat: { name: 'Dativ', ask: 'Wem? Wo?', label: 'Wem?' },
};

/** The gender in Ukrainian, its short form and the noun of its «Таблиця» cards. */
const GENDER_META: Readonly<Record<GermanGender, { uk: string; short: string; noun: string }>> = {
  m: { uk: 'чоловічий рід', short: 'чол.', noun: 'der Tisch' },
  f: { uk: 'жіночий рід', short: 'жін.', noun: 'die Lampe' },
  n: { uk: 'середній рід', short: 'сер.', noun: 'das Buch' },
  pl: { uk: 'множина', short: 'мн.', noun: 'die Kinder' },
};

/** The cell of the table; throws for «ein» in the plural, which does not exist. */
export function articleOf(c: GermanCase, g: GermanGender, d: Determiner): string {
  const form = CASE_TABLE[c][g][d];
  if (form === null) throw new Error(`no article for ${c} ${g} ${d}`);
  return form;
}

/** The cells of a column that have this form: «Akkusativ чол., Dativ мн.». */
function cellNames(form: string, d: Determiner): string {
  return GERMAN_CASES.flatMap((c) => {
    const genders = GERMAN_GENDERS.filter((g) => CASE_TABLE[c][g][d] === form).map((g) => GENDER_META[g].short);
    return genders.length === 0 ? [] : [`${CASE_META[c].name} ${genders.join('/')}`];
  }).join(', ');
}

/**
 * The known wrong answers of a cell: another cell of the column says which case and gender it is, the same cell of
 * another column says that the case was right and the determiner was not.
 */
export function articleTraps(c: GermanCase, g: GermanGender, d: Determiner): ItemTrap[] {
  const answer = articleOf(c, g, d);
  const traps = new Map<string, string>();
  for (const cc of GERMAN_CASES) {
    for (const gg of GERMAN_GENDERS) {
      const form = CASE_TABLE[cc][gg][d];
      if (form === null || form === answer) continue;
      traps.set(form, `${form} — це ${cellNames(form, d)}; тут ${CASE_META[c].name} ${GENDER_META[g].short}: ${answer}.`);
    }
  }
  for (const dd of DETERMINERS) {
    const form = CASE_TABLE[c][g][dd];
    if (form === null || form === answer || traps.has(form)) continue;
    traps.set(form, `Відмінок правильний, але підказка каже ${articleOf('nom', g, d)}: ${answer}.`);
  }
  return [...traps].map(([text, why]) => ({ text, why }));
}

const keyOf = (gap: Pick<CaseGap, 'c' | 'g'>): string => `${gap.c}-${gap.g}`;
const cueOf = (gap: CaseGap): string => `${articleOf('nom', gap.g, gap.d)} ${gap.noun}`;

/** The «Таблиця» cards, in the order of the table: a card is a case and a gender, its cells are the determiners. */
function tableItems(): ThreeFormsItem[] {
  return GERMAN_CASES.flatMap((c) =>
    GERMAN_GENDERS.flatMap((g) =>
      DETERMINERS.flatMap((d): ThreeFormsItem[] => {
        const answer = CASE_TABLE[c][g][d];
        if (answer === null) return [];
        const gap = { c, g };
        return [
          {
            id: `cs-f-${c}-${g}-${d}`, exercise: 'three-forms', verb: keyOf(gap), p: d, formKey: `${keyOf(gap)}:${d}`,
            why: `${CASE_META[c].name}, ${GENDER_META[g].uk}: ${articleOf('nom', g, d)} → ${answer}.`, answer, alternatives: [], check: 'sentence',
            group: `cs-${keyOf(gap)}`, cue: `${CASE_META[c].name} · ${GENDER_META[g].noun}`, uk: `${CASE_META[c].ask} · ${GENDER_META[g].uk}`,
            traps: articleTraps(c, g, d),
          },
        ];
      }),
    ),
  );
}

/** The lines of a «Три відмінки» card rotate, so that the case cannot be read from the position of the line. */
function rotated<T>(lines: readonly T[], i: number): T[] {
  const at = i % lines.length;
  return [...lines.slice(at), ...lines.slice(0, at)];
}

export function buildCaseItems(): GrammarItem[] {
  const items: GrammarItem[] = [...tableItems()];

  CASE_TRIOS.forEach((row, i) => {
    const lines = GERMAN_CASES.map((c) => ({ c, line: row[c] }));
    for (const { c, line } of rotated(lines, i)) {
      gapOk(line.de, `cs trio ${i}`);
      const item: ContrastItem = {
        id: `cs-q-${serial(i)}-${c}`, exercise: 'contrast', verb: keyOf({ c, g: row.g }), p: row.d, formKey: `${keyOf({ c, g: row.g })}:${row.d}`,
        why: line.why, answer: articleOf(c, row.g, row.d), alternatives: [], check: 'sentence', traps: articleTraps(c, row.g, row.d),
        group: `cs-q-${serial(i)}`, cue: `${articleOf('nom', row.g, row.d)} ${row.noun}`, de: line.de, uk: line.uk, label: CASE_META[c].label,
      };
      items.push(item);
    }
  });

  CASE_SENTENCES.forEach((row, i) => {
    gapOk(row.de, `cs sentence ${i}`);
    const item: SentenceItem = {
      id: `cs-s-${serial(i)}`, exercise: 'sentences', verb: keyOf(row), p: row.d, formKey: `${keyOf(row)}:${row.d}`, why: row.why,
      answer: articleOf(row.c, row.g, row.d), alternatives: [], check: 'sentence', traps: articleTraps(row.c, row.g, row.d),
      // the noun with the determiner to use is the cue: the sentence decides the case, not the determiner
      de: `${row.de} (${cueOf(row)})`, uk: row.uk, hint: null,
    };
    items.push(item);
  });

  CASE_DOUBLES.forEach((row, i) => {
    if (row.de.split('___').length !== 3) throw new Error(`cs double ${i}: '${row.de}' needs exactly two ___`);
    if (row.first.c === row.second.c) throw new Error(`cs double ${i}: both gaps are ${row.first.c}`);
    const a = articleOf(row.first.c, row.first.g, row.first.d);
    const b = articleOf(row.second.c, row.second.g, row.second.d);
    const gap = row.first.c === 'dat' ? row.first : row.second.c === 'dat' ? row.second : row.first;
    const item: ContextItem = {
      id: `cs-c-${serial(i)}`, exercise: 'context', verb: keyOf(gap), p: gap.d, formKey: `${keyOf(gap)}:${gap.d}`, why: row.why,
      answer: `${a} ${b}`, alternatives: [], check: 'sentence',
      traps: [
        ...articleTraps(row.first.c, row.first.g, row.first.d).map((t) => ({ text: `${t.text} ${b}`, why: t.why })),
        ...articleTraps(row.second.c, row.second.g, row.second.d).map((t) => ({ text: `${a} ${t.text}`, why: t.why })),
      ],
      uk: row.uk, de: `${row.de} (${cueOf(row.first)} · ${cueOf(row.second)})`, accept: [],
    };
    items.push(item);
  });

  CASE_FIX.forEach((row, i) => {
    const [c, g] = row.key.split('-') as [GermanCase, GermanGender];
    if (CASE_TABLE[c]?.[g] === undefined) throw new Error(`cs fix ${i}: unknown cell ${row.key}`);
    items.push(fixItem('cs', row, i));
  });

  return items;
}

/** The weak-form label of a cell: «Dativ жін. · mein/meine», with the form itself. */
export function describeCaseForm(key: string, p: number): { label: string; form: string } {
  const [c, g] = key.split('-') as [GermanCase, GermanGender];
  return { label: `${CASE_META[c].name} ${GENDER_META[g].short} · ${CASE_LABELS[p] ?? ''}`, form: CASE_TABLE[c][g][p as Determiner] ?? '' };
}
