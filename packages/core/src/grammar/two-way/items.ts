// The items of «Wo чи Wohin?», built from content/two-way.ts and content/two-way-scenes.ts. Ids (positional, append-only):
// place 'wp-p-NNN-<0 stay, 1 move>', contrast 'wp-q-NNN-<line>', context 'wp-c-NNN', word-order 'wp-o-NNN', transform
// 'wp-x-NNN', sentences 'wp-s-NNN'. formKey = '<preposition>:<p>', p 1 = Akkusativ (Wohin?), 0 = Dativ (Wo?): the weak forms
// are a preposition in a case, in every exercise of the module, so «Мікс» can repeat them all.
import { CASE_TABLE } from '../cases/items';
import { PLACE_SCENES } from '../content/two-way-scenes';
import { TWO_WAY_FIX, TWO_WAY_MIX, TWO_WAY_ORDER, TWO_WAY_PAIRS, TWO_WAY_VERBS } from '../content/two-way';
import { fixItem, gapOk } from '../drills';
import { seededRng, tokensOf } from '../imperative/items';
import type {
  ContextItem, ContrastItem, GermanGender, GrammarItem, ItemTrap, PlaceItem, PlaceLandmark, RowTrap, SentenceItem, TwoWayPrep, WordOrderItem,
} from '../types';
import { placeSvg } from './scene';

const serial = (i: number): string => String(i).padStart(3, '0');
const trapsOf = (traps: readonly RowTrap[]): ItemTrap[] => traps.map((t) => ({ text: t.text, why: t.why }));

/** The nine Wechselpräpositionen with their Ukrainian meaning. */
export const TWO_WAY_PREPS: Readonly<Record<TwoWayPrep, string>> = {
  an: 'на (вертикальному), біля',
  auf: 'на (горизонтальному)',
  hinter: 'за, позаду',
  in: 'в, у',
  neben: 'біля, поруч',
  über: 'над',
  unter: 'під',
  vor: 'перед',
  zwischen: 'між',
};

/** The landmarks of the drawings: the noun, its gender and, for the plural, its Dativ form. */
export const PLACE_LANDMARKS: Readonly<Record<PlaceLandmark, { g: GermanGender; noun: string; dat?: string }>> = {
  table: { g: 'm', noun: 'Tisch' },
  sofa: { g: 'n', noun: 'Sofa' },
  bed: { g: 'n', noun: 'Bett' },
  box: { g: 'f', noun: 'Kiste' },
  bench: { g: 'f', noun: 'Bank' },
  wardrobe: { g: 'm', noun: 'Schrank' },
  door: { g: 'f', noun: 'Tür' },
  shelf: { g: 'n', noun: 'Regal' },
  wall: { g: 'f', noun: 'Wand' },
  window: { g: 'n', noun: 'Fenster' },
  chairs: { g: 'pl', noun: 'Stühle', dat: 'Stühlen' },
};

/** The contractions every German writes, and the spoken ones an answer may use: both are right. */
const CONTRACTIONS: Readonly<Record<string, string>> = { 'in dem': 'im', 'in das': 'ins', 'an dem': 'am', 'an das': 'ans' };
const SPOKEN: Readonly<Record<string, string>> = {
  'auf das': 'aufs', 'unter das': 'unters', 'hinter das': 'hinters', 'vor das': 'vors', 'über das': 'übers',
  'unter dem': 'unterm', 'hinter dem': 'hinterm', 'vor dem': 'vorm', 'über dem': 'überm',
};

/**
 * Every way to say the place: the expected chunk («im Regal», «auf den Tisch») first, then the long form, the spoken
 * contraction and the same without the noun, which the prompt shows anyway.
 */
export function placeForms(prep: TwoWayPrep, landmark: PlaceLandmark, wohin: boolean): string[] {
  const { g, noun, dat } = PLACE_LANDMARKS[landmark];
  const article = CASE_TABLE[wohin ? 'akk' : 'dat'][g][0];
  const shown = !wohin && dat !== undefined ? dat : noun;
  const long = `${prep} ${article}`;
  const short = CONTRACTIONS[long];
  const spoken = SPOKEN[long];
  const heads = [...(short === undefined ? [] : [short]), long, ...(spoken === undefined ? [] : [spoken])];
  return [...heads.map((head) => `${head} ${shown}`), ...heads];
}

/** The other case of the same place, and the other prepositions in both cases, with what is wrong about them. */
function placeTraps(prep: TwoWayPrep, landmark: PlaceLandmark, wohin: boolean): ItemTrap[] {
  const traps = new Map<string, string>();
  const asked = TWO_WAY_PREPS[prep];
  for (const form of placeForms(prep, landmark, !wohin)) {
    traps.set(form, wohin ? 'Це Dativ (Wo?), а на малюнку стрілка: рух.' : 'Це Akkusativ (Wohin?), але стрілки немає: усе вже на місці.');
  }
  for (const other of Object.keys(TWO_WAY_PREPS) as TwoWayPrep[]) {
    if (other === prep) continue;
    for (const direction of [true, false]) {
      for (const form of placeForms(other, landmark, direction)) {
        traps.set(form, `${other} — «${TWO_WAY_PREPS[other]}», а на малюнку ${prep} — «${asked}».`);
      }
    }
  }
  return [...traps].map(([text, why]) => ({ text, why }));
}

function placeItem(i: number, side: 0 | 1): PlaceItem {
  const row = PLACE_SCENES[i]!;
  const wohin = side === 1;
  const { de, verb, uk } = wohin ? row.move : row.stay;
  gapOk(de, `place ${i}`);
  const { g, noun } = PLACE_LANDMARKS[row.landmark];
  const [answer, ...alternatives] = placeForms(row.prep, row.landmark, wohin) as [string, ...string[]];
  return {
    id: `wp-p-${serial(i)}-${side}`, exercise: 'place', verb: row.prep, p: side, formKey: `${row.prep}:${side}`,
    why: wohin ? `«${verb}» — рух кудись: Wohin → Akkusativ: ${answer}.` : `«${verb}» — місце, руху немає: Wo → Dativ: ${answer}.`,
    answer, alternatives, check: 'sentence', traps: placeTraps(row.prep, row.landmark, wohin),
    de, noun: `${CASE_TABLE.nom[g][0]} ${noun}`, uk, alt: uk, svg: placeSvg(row.mover, row.prep, row.landmark, wohin),
  };
}

/** The tiles of a «Збери речення» sentence with its wrong tiles, shuffled (seeded by the id). */
function shuffledTiles(id: string, sentence: string, wrong: readonly string[]): string[] {
  const out = [...tokensOf(sentence), ...wrong];
  const rng = seededRng(id);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function buildTwoWayItems(): GrammarItem[] {
  const items: GrammarItem[] = [];

  PLACE_SCENES.forEach((_, i) => items.push(placeItem(i, 0), placeItem(i, 1)));

  TWO_WAY_PAIRS.forEach((row, i) => {
    if (row.lines[0].wohin === row.lines[1].wohin) throw new Error(`wp pair ${i}: the two lines must differ in Wo/Wohin`);
    row.lines.forEach((line, l) => {
      gapOk(line.de, `wp pair ${i}`);
      const p = line.wohin ? 1 : 0;
      const item: ContrastItem = {
        id: `wp-q-${serial(i)}-${l}`, exercise: 'contrast', verb: row.prep, p, formKey: `${row.prep}:${p}`, why: line.why,
        answer: line.answer, alternatives: [...line.also], check: 'sentence', traps: trapsOf(line.traps),
        group: `wp-q-${serial(i)}`, cue: row.noun, de: line.de, uk: line.uk, label: line.wohin ? 'Wohin?' : 'Wo?',
      };
      items.push(item);
    });
  });

  TWO_WAY_VERBS.forEach((row, i) => {
    if (row.de.split('___').length !== 3) throw new Error(`wp verb ${i}: '${row.de}' needs exactly two ___`);
    const p = row.wohin ? 1 : 0;
    const item: ContextItem = {
      id: `wp-c-${serial(i)}`, exercise: 'context', verb: row.prep, p, formKey: `${row.prep}:${p}`, why: row.why,
      answer: row.answer, alternatives: [...row.also], check: 'sentence', traps: trapsOf(row.traps), uk: row.uk, de: row.de, accept: [],
    };
    items.push(item);
  });

  TWO_WAY_ORDER.forEach((row, i) => {
    const id = `wp-o-${serial(i)}`;
    const words = tokensOf(row.sentence);
    const traps = row.distractors.map((d): ItemTrap => {
      if (!words.includes(d.replaces)) throw new Error(`${id}: «${d.replaces}» is not a word of the sentence`);
      return { text: words.map((w) => (w === d.replaces ? d.tile : w)).join(' '), why: d.why };
    });
    const p = row.wohin ? 1 : 0;
    const item: WordOrderItem = {
      id, exercise: 'word-order', verb: row.prep, p, formKey: `${row.prep}:${p}`, why: row.why, answer: row.sentence, alternatives: [...row.also],
      check: 'sentence', traps, tiles: shuffledTiles(id, row.sentence, row.distractors.map((d) => d.tile)), uk: row.uk,
    };
    items.push(item);
  });

  TWO_WAY_FIX.forEach((row, i) => items.push(fixItem('wp', row, i)));

  TWO_WAY_MIX.forEach((row, i) => {
    gapOk(row.de, `wp mix ${i}`);
    const item: SentenceItem = {
      id: `wp-s-${serial(i)}`, exercise: 'sentences', verb: row.prep, p: row.p, formKey: `${row.prep}:${row.p}`, why: row.why,
      answer: row.answer, alternatives: [...row.also], check: 'sentence', traps: trapsOf(row.traps),
      de: `${row.de} (${row.noun})`, uk: row.uk, hint: null,
    };
    items.push(item);
  });

  return items;
}

/** The weak-form label of a preposition in a case: «auf + Akkusativ (Wohin?)», «mit + Dativ». */
export function describeTwoWayForm(prep: string, p: number): { label: string; form: string } {
  const akk = p === 1;
  const question = prep in TWO_WAY_PREPS ? ` (${akk ? 'Wohin?' : 'Wo?'})` : '';
  return { label: `${prep} + ${akk ? 'Akkusativ' : 'Dativ'}${question}`, form: prep };
}
