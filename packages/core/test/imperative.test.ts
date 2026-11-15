// «Імператив»: the content rules of the verb table, the answers and traps built from frames, the check of a command,
// the word-order tiles, the notes and the scene drawings.
import { describe, expect, it } from 'vitest';
import { checkItem } from '../src/grammar/check-item';
import {
  IMPERATIVE_NOTES, IMPERATIVE_SCENES, IMPERATIVE_STATEMENTS, IMPERATIVE_VERBS, IMPERATIVE_WORD_ORDER,
} from '../src/grammar/content/imperative';
import { answersOf, expandFrame, imperativeTraps, type TrapContext } from '../src/grammar/imperative/frames';
import { buildImperativeItems, noteParts } from '../src/grammar/imperative/items';
import { ADDRESSEE_META, sceneAlt, sceneSvg } from '../src/grammar/imperative/scene';
import { normalizeItemAnswer } from '../src/grammar/normalize';
import { getGrammarTopic } from '../src/grammar/topics';
import type { GrammarItem, ImperativeAddressee, ImperativeVerbRow, SceneObject } from '../src/grammar/types';

const topic = getGrammarTopic('imperative')!;

/** Verb rows of the tests (independent of the content file). */
const ROWS: Record<string, ImperativeVerbRow> = {
  nehmen: {
    inf: 'nehmen', uk: 'брати', forms: ['nimm', 'nehmt', 'nehmen Sie'], duAlt: [], prefix: null, presentDu: 'nimmst',
    formUk: ['візьми', 'візьміть', 'візьміть'], cue: { frame: '{V} das Wasser!', uk: 'візьми воду' },
    traps: [{ p: 0, form: 'nehm', why: 'e→i лишається: du nimmst → Nimm!' }], why: 'e→i лишається.',
  },
  malen: {
    inf: 'malen', uk: 'малювати', forms: ['mal', 'malt', 'malen Sie'], duAlt: ['male'], prefix: null, presentDu: 'malst',
    formUk: ['намалюй', 'намалюйте', 'намалюйте'], cue: { frame: '{V} das Bild!', uk: 'намалюй' }, traps: [], why: 'Основа.',
  },
  arbeiten: {
    inf: 'arbeiten', uk: 'працювати', forms: ['arbeite', 'arbeitet', 'arbeiten Sie'], duAlt: [], prefix: null, presentDu: 'arbeitest',
    formUk: ['працюй', 'працюйте', 'працюйте'], cue: { frame: '{V} leise!', uk: 'працюй тихо' },
    traps: [{ p: 0, form: 'arbeit', why: 'Після -t потрібне -e: Arbeite!' }], why: '-e після -t.',
  },
  laufen: {
    inf: 'laufen', uk: 'бігти', forms: ['lauf', 'lauft', 'laufen Sie'], duAlt: ['laufe'], prefix: null, presentDu: 'läufst',
    formUk: ['біжи', 'біжіть', 'біжіть'], cue: { frame: '{V} schnell!', uk: 'біжи швидко' },
    traps: [{ p: 0, form: 'läuf', why: 'Умлаута в наказі немає: du läufst, але Lauf!' }], why: 'Без умлауту.',
  },
  aufraeumen: {
    inf: 'aufräumen', uk: 'прибирати', forms: ['räum', 'räumt', 'räumen Sie'], duAlt: ['räume'], prefix: 'auf', presentDu: 'räumst',
    formUk: ['прибери', 'приберіть', 'приберіть'], cue: { frame: '{V} das Zimmer auf!', uk: 'прибери кімнату' }, traps: [], why: 'Префікс у кінець.',
  },
  sein: {
    inf: 'sein', uk: 'бути', forms: ['sei', 'seid', 'seien Sie'], duAlt: [], prefix: null, presentDu: 'bist',
    formUk: ['будь', 'будьте', 'будьте'], cue: { frame: '{V} ruhig!', uk: 'будь спокійний' },
    traps: [{ p: 2, form: 'sind Sie', why: 'Ввічливо: Seien Sie! — не Sind Sie' }], why: 'sein: Sei! Seid! Seien Sie!',
  },
  fernsehen: {
    inf: 'fernsehen', uk: 'дивитися телевізор', forms: ['sieh', 'seht', 'sehen Sie'], duAlt: [], prefix: 'fern', presentDu: 'siehst',
    formUk: ['дивись', 'дивіться', 'дивіться'], cue: { frame: '{V} nicht so lange fern!', uk: 'не дивись довго' }, traps: [], why: 'e→ie, префікс у кінець.',
  },
};

/** A command item of the tests, built like the transform/scene items of the topic. */
function command(row: ImperativeVerbRow, p: number, frame: string, ctx: TrapContext = {}, also: readonly string[] = []): GrammarItem {
  const answers = answersOf(row, p, [frame], also);
  return {
    id: 'im-t-test', exercise: 'transform', verb: row.inf, p, formKey: `${row.inf}:${p}`, why: row.why, answer: answers[0]!,
    alternatives: answers.slice(1), check: 'sentence', traps: imperativeTraps(row, p, [frame], also, ctx), statement: ctx.statement ?? '', particle: null,
  };
}
const check = (item: GrammarItem, typed: string) => checkItem(item, typed, topic);

describe('the verb table (content rules)', () => {
  const byInf = new Map(IMPERATIVE_VERBS.map((v) => [v.inf, v] as const));
  const E_TO_I = ['sehen', 'nehmen', 'geben', 'essen', 'lesen', 'sprechen', 'fernsehen'];
  const A_TO_AE = ['fahren', 'laufen', 'schlafen'];

  it('e→i verbs keep the vowel change and take no -e', () => {
    for (const inf of E_TO_I.filter((v) => byInf.has(v))) {
      const row = byInf.get(inf)!;
      expect(row.duAlt, inf).toEqual([]);
      expect(row.forms[0], inf).toMatch(/i/);
      expect(row.forms[0].endsWith('e'), inf).toBe(false);
    }
  });

  it('a→ä verbs have no umlaut in the command; -t/-d stems end in -e', () => {
    for (const inf of A_TO_AE.filter((v) => byInf.has(v))) expect(byInf.get(inf)!.forms[0], inf).not.toMatch(/[äöü]/);
    for (const row of IMPERATIVE_VERBS.filter((v) => /[^n][td]en$/u.test(v.inf) && v.prefix === null)) {
      expect(row.forms[0].endsWith('e'), row.inf).toBe(true);
    }
  });

  it('sein is Sei! · Seid! · Seien Sie!', () => {
    const sein = byInf.get('sein');
    if (sein !== undefined) expect(sein.forms).toEqual(['sei', 'seid', 'seien Sie']);
  });

  it('every row: three forms, the Sie form ends with «Sie», separable verbs have their prefix at the end of the frames', () => {
    for (const row of IMPERATIVE_VERBS) {
      expect(row.forms[2], row.inf).toMatch(/ Sie$/);
      expect(row.formUk).toHaveLength(3);
      expect([...row.why].length, row.inf).toBeLessThanOrEqual(90);
      if (row.prefix !== null) {
        expect(row.inf.startsWith(row.prefix), row.inf).toBe(true);
        expect(row.cue.frame.endsWith(` ${row.prefix}!`), row.inf).toBe(true);
      }
    }
    const frames = [
      ...IMPERATIVE_SCENES.map((s) => [s.verb, s.frame] as const),
      ...IMPERATIVE_STATEMENTS.map((s) => [s.verb, s.frame] as const),
      ...IMPERATIVE_WORD_ORDER.map((s) => [s.verb, s.frame] as const),
    ];
    for (const [verb, frame] of frames) {
      const row = byInf.get(verb);
      expect(row, verb).toBeDefined();
      if (row!.prefix !== null) expect(frame.endsWith(` ${row!.prefix}!`), frame).toBe(true);
    }
  });

  it('every verb of a note is in the table; a scene person fits its addressee', () => {
    for (const note of IMPERATIVE_NOTES) {
      for (const match of note.body.matchAll(/\[([^\]/]+)\]/gu)) expect(byInf.has(match[1]!), match[1]).toBe(true);
    }
    for (const scene of IMPERATIVE_SCENES) expect(ADDRESSEE_META[scene.addressee].p, scene.frame).toBe(scene.p);
  });
});

describe('answers and traps of a command', () => {
  it('«Nimm das Wasser!» to a boy: the command, in any case, without the «!»', () => {
    const item = command(ROWS.nehmen!, 0, '{V} das Wasser!');
    expect(item.answer).toBe('Nimm das Wasser!');
    expect(check(item, 'Nimm das Wasser!')).toEqual({ verdict: 'correct', transliterated: false });
    expect(check(item, 'nimm das wasser')).toEqual({ verdict: 'correct', transliterated: false });
  });

  it('another person, the -st, the pronoun, a row trap: each with its own why', () => {
    const item = command(ROWS.nehmen!, 0, '{V} das Wasser!');
    expect(check(item, 'Nehmt das Wasser!')).toMatchObject({ verdict: 'wrong', otherForm: { kind: 'person', p: [1] } });
    expect(check(item, 'Nehmt das Wasser!').trapWhy).toMatch(/^Це форма для ihr .*Тут du: Nimm das Wasser!$/);
    expect(check(item, 'Nimmst das Wasser').trapWhy).toBe('-st відпадає: du nimmst → Nimm!');
    expect(check(item, 'Nimm du das Wasser').trapWhy).toBe('У наказі du немає: Nimm das Wasser!');
    expect(check(item, 'Nehm das Wasser').trapWhy).toBe('e→i лишається: du nimmst → Nimm!');
    expect(check(item, 'Nimm Wasser').verdict).toBe('wrong');
  });

  it('the optional -e of a regular verb is right; a missing -e after -t and an umlaut are targeted', () => {
    const mal = command(ROWS.malen!, 0, '{V} das Bild!');
    expect(check(mal, 'Mal das Bild!').verdict).toBe('correct');
    expect(check(mal, 'Male das Bild!').verdict).toBe('correct');
    expect(check(command(ROWS.arbeiten!, 0, '{V} leise!'), 'Arbeit leise!')).toMatchObject({ verdict: 'wrong', trapWhy: 'Після -t потрібне -e: Arbeite!' });
    expect(check(command(ROWS.laufen!, 0, '{V} schnell!'), 'Läuf schnell!')).toMatchObject({
      verdict: 'wrong', trapWhy: 'Умлаута в наказі немає: du läufst, але Lauf!',
    });
  });

  it('the separable prefix goes to the end', () => {
    const item = command(ROWS.aufraeumen!, 1, '{V} euer Zimmer auf!');
    expect(check(item, 'Räumt euer Zimmer auf!').verdict).toBe('correct');
    expect(check(item, 'Aufräumt euer Zimmer!')).toMatchObject({
      verdict: 'wrong', otherForm: { kind: 'prefix', prefix: 'auf' }, trapWhy: 'Префікс auf іде в кінець: Räumt euer Zimmer auf!',
    });
    const ordered = command(ROWS.aufraeumen!, 1, '{V} euer Zimmer auf!', { wordOrder: true });
    expect(check(ordered, 'Räumt auf euer Zimmer!')).toMatchObject({ verdict: 'wrong', otherForm: { kind: 'prefix', prefix: 'auf' } });
    expect(check(item, 'Räumt ihr euer Zimmer auf!').trapWhy).toBe('У наказі ihr немає: Räumt euer Zimmer auf!');
  });

  it('bitte may move to the start or the end', () => {
    const item = command(ROWS.nehmen!, 2, '{V} bitte das Wasser!');
    for (const typed of ['Nehmen Sie bitte das Wasser!', 'Nehmen Sie das Wasser, bitte', 'Bitte nehmen Sie das Wasser', 'bitte nehmen sie das wasser!']) {
      expect(check(item, typed).verdict, typed).toBe('correct');
    }
  });

  it('Sie is required and comes after the verb; sein has its own polite form', () => {
    const item = command(ROWS.fernsehen!, 2, '{V} nicht so lange fern!');
    expect(check(item, 'Sehen Sie nicht so lange fern!').verdict).toBe('correct');
    expect(check(item, 'Sehen nicht so lange fern!').trapWhy).toBe("Sie обов'язкове: Sehen Sie nicht so lange fern!");
    expect(check(item, 'Sie sehen nicht so lange fern!').trapWhy).toBe('Спершу дієслово, потім Sie: Sehen Sie nicht so lange fern!');
    expect(check(command(ROWS.sein!, 2, '{V} ruhig!'), 'Sind Sie ruhig!')).toMatchObject({ verdict: 'wrong', trapWhy: 'Ввічливо: Seien Sie! — не Sind Sie' });
  });

  it('a transform that types the statement back is told it is still a statement', () => {
    const item = command(ROWS.nehmen!, 0, '{V} das Wasser!', { statement: 'Du nimmst das Wasser.' });
    expect(check(item, 'Du nimmst das Wasser.')).toMatchObject({ verdict: 'wrong', trapWhy: 'Це ще розповідь. Наказ: Nimm das Wasser!' });
  });

  it('no trap equals an accepted answer, in every item of the topic', () => {
    for (const item of topic.items) {
      const accepted = new Set([item.answer, ...item.alternatives].map((a) => normalizeItemAnswer('sentence', a)));
      for (const trap of item.traps ?? []) expect(accepted.has(normalizeItemAnswer('sentence', trap.text)), `${item.id}: ${trap.text}`).toBe(false);
      for (const answer of [item.answer, ...item.alternatives]) expect(check(item, answer).verdict, `${item.id}: ${answer}`).toBe('correct');
    }
  });

  it('expands a frame with a capital first letter', () => {
    expect(expandFrame('{V} mal!', 'sieh')).toBe('Sieh mal!');
    expect(() => expandFrame('{V} {V}!', 'x')).toThrow();
  });
});

describe('the items of the topic', () => {
  it('ids are positional and unique; three-forms cells are grouped by verb, notes by note', () => {
    const items = buildImperativeItems();
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    for (const item of items) expect(item.id).toMatch(/^im-(s-\d{3}|t-\d{3}|f-\d+-[0-2]|n-\d{3}-\d+|o-\d{3})$/);
    expect(items.filter((i) => i.exercise === 'three-forms')).toHaveLength(IMPERATIVE_VERBS.length * 3);
    for (const item of items) expect(item.formKey).toBe(`${item.verb}:${item.p}`);
    expect(items.find((i) => i.id === 'im-f-0-1')).toMatchObject({ group: 'v0', p: 1 });
    expect(buildImperativeItems()).toStrictEqual(items);
  });

  it('word-order tiles are the words of the answer, never in an accepted order', () => {
    for (const item of topic.items) {
      if (item.exercise !== 'word-order') continue;
      const words = item.answer.replace(/[!.?]+$/u, '').replace(/,/gu, '').split(' ');
      expect([...item.tiles].sort(), item.id).toEqual([...words].sort());
      const accepted = new Set([item.answer, ...item.alternatives].map((a) => normalizeItemAnswer('sentence', a)));
      expect(accepted.has(normalizeItemAnswer('sentence', item.tiles.join(' '))), item.id).toBe(false);
    }
  });

  it('a note: one item per verb gap; a separable verb is one item typed «form … prefix»', () => {
    IMPERATIVE_NOTES.forEach((note, ni) => {
      const parts = noteParts(ni);
      const gapIds = [...new Set(parts.flatMap((p) => (p.kind === 'gap' ? [p.itemId] : [])))];
      const items = topic.items.filter((i) => i.exercise === 'note' && i.group === `n${ni}`);
      expect(items.map((i) => i.id), `note ${ni}`).toEqual(gapIds);
      for (const item of items) {
        if (item.exercise !== 'note') continue;
        expect(item.p).toBe(note.p);
        const [form, prefix] = item.answer.split(' ');
        const row = IMPERATIVE_VERBS.find((v) => v.inf === item.infinitive)!;
        if (row.prefix !== null && note.p !== 2) {
          expect(prefix).toBe(row.prefix);
          expect(check(item, `${form} … ${prefix}`).verdict).toBe('correct');
          expect(check(item, `${row.prefix}${form}`)).toMatchObject({ verdict: 'wrong', otherForm: { kind: 'prefix', prefix: row.prefix } });
        }
      }
      // the texts and the done gaps read back as the whole note
      expect(parts.some((p) => p.kind === 'text')).toBe(true);
    });
  });

  it('a stub note with a separable pair: «räumt auf» and «räumt … auf» are right', () => {
    const pair = topic.items.find((i) => i.exercise === 'note' && i.answer === 'räumt auf');
    if (pair === undefined) return;
    expect(check(pair, 'räumt auf').verdict).toBe('correct');
    expect(check(pair, 'räumt … auf').verdict).toBe('correct');
    expect(check(pair, 'räumt ... auf').verdict).toBe('correct');
  });
});

describe('the scenes', () => {
  const ADDRESSEES = Object.keys(ADDRESSEE_META) as ImperativeAddressee[];
  const OBJECTS: SceneObject[] = ['water', 'phone', 'room', 'cat', 'book', 'door', 'bread', 'tv', 'window', 'bike', 'chair', 'food', 'none'];

  it('every drawing is one safe <svg> under 16000 characters', () => {
    for (const a of ADDRESSEES) {
      for (const o of OBJECTS) {
        const svg = sceneSvg(a, o);
        expect(svg.match(/<svg/g), `${a} ${o}`).toHaveLength(1);
        expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 240 160"/);
        expect(svg).not.toMatch(/<script|<text|href|<image|<foreignObject/i);
        expect(svg.length, `${a} ${o}`).toBeLessThanOrEqual(16000);
        expect(svg.match(/<[a-z]+/g)!.length).toBe(svg.match(/\/>|<\/[a-z]+>/g)!.length);
      }
    }
  });

  it('the person of each addressee, and a Ukrainian alt text', () => {
    expect(ADDRESSEES.filter((a) => ADDRESSEE_META[a].p === 0)).toEqual(['boy', 'girl', 'friend']);
    expect(ADDRESSEES.filter((a) => ADDRESSEE_META[a].p === 1)).toEqual(['kids', 'friends']);
    expect(ADDRESSEES.filter((a) => ADDRESSEE_META[a].p === 2)).toEqual(['woman', 'man', 'doctor', 'teacher']);
    expect(sceneAlt('boy', 'water')).toBe('Хлопчик і склянка води — до кого звертаються?');
    for (const a of ADDRESSEES) expect(sceneAlt(a, 'none')).not.toMatch(/[a-zA-Z]/);
  });

  it('a scene item carries no German of its answer in the drawing or the alt', () => {
    for (const item of topic.items) {
      if (item.exercise !== 'scene') continue;
      const words = [item.answer, ...item.alternatives].flatMap((a) => a.toLowerCase().replace(/[!,.]/g, '').split(' ')).filter((w) => w.length >= 4);
      for (const word of words) {
        expect(item.svg.toLowerCase().includes(word), `${item.id}: ${word}`).toBe(false);
        expect(item.alt.toLowerCase().includes(word), `${item.id}: ${word}`).toBe(false);
      }
      expect([...item.why].length).toBeLessThanOrEqual(120);
    }
  });
});

describe('review fixes: natural answers and person-specific feedback', () => {
  const items = new Map(topic.items.map((i) => [i.id, i] as const));
  const byId = (id: string): GrammarItem => {
    const found = items.get(id);
    if (found === undefined) throw new Error(`no item ${id}`);
    return found;
  };

  it('«bitte» from the middle of the sentence may move to the start or the end', () => {
    for (const id of ['im-s-005', 'im-t-030', 'im-o-024']) {
      for (const typed of ['Bitte geben Sie mir das Handy!', 'Geben Sie mir das Handy, bitte!', 'Geben Sie mir bitte das Handy!']) {
        expect(check(byId(id), typed).verdict, `${id}: ${typed}`).toBe('correct');
      }
    }
  });

  it('a scene accepts the literal translation of its Ukrainian; a transform the words of its statement', () => {
    const scene = (verb: string, p: number) => topic.items.find((i) => i.exercise === 'scene' && i.verb === verb && i.p === p)!;
    expect(check(scene('sprechen', 2), 'Sprechen Sie lauter!').verdict).toBe('correct');
    expect(check(scene('aufpassen', 2), 'Passen Sie auf!').verdict).toBe('correct');
    expect(check(scene('kaufen', 0), 'Kauf Brot!').verdict).toBe('correct');
    expect(check(scene('geben', 1), 'Gebt mir den Bleistift!').verdict).toBe('correct');
    const transform = (statement: string) => topic.items.find((i) => i.exercise === 'transform' && i.statement === statement)!;
    expect(check(transform('Du bist zu laut.'), 'Sei nicht zu laut!').verdict).toBe('correct');
    expect(check(transform('Du passt immer gut auf.'), 'Pass immer gut auf!').verdict).toBe('correct');
    expect(check(transform('Ihr seht zu lange fern.'), 'Seht nicht zu lange fern!').verdict).toBe('correct');
  });

  it('sein: «Bist» gets the sein trap, not the -st rule; füttern: Füttere! is the standard form', () => {
    const sein = command(IMPERATIVE_VERBS.find((v) => v.inf === 'sein')!, 0, '{V} ruhig!');
    expect(check(sein, 'Bist ruhig!').trapWhy).toBe('Наказ від sein: Sei!');
    const fuettern = IMPERATIVE_VERBS.find((v) => v.inf === 'füttern')!;
    expect(fuettern.forms[0]).toBe('füttere');
    const item = command(fuettern, 0, '{V} die Katze!');
    for (const typed of ['Füttere die Katze!', 'Fütter die Katze!', 'Füttre die Katze!']) expect(check(item, typed).verdict, typed).toBe('correct');
  });

  it('the «Чому» of a verb names the form of every person', () => {
    for (const row of IMPERATIVE_VERBS.filter((v) => v.prefix === null)) {
      for (const form of row.forms) {
        const shown = form[0]!.toUpperCase() + form.slice(1);
        expect(row.why.includes(shown), `${row.inf}: ${shown}`).toBe(true);
      }
    }
  });

  it('a note goes on in lower case after the greeting (unless it starts with a gap, Ihr/Sie or a noun)', () => {
    for (const note of IMPERATIVE_NOTES) {
      if (note.body.startsWith('[') || /^(Ihr|Sie) /u.test(note.body)) continue;
      expect(note.body[0], note.body).toBe(note.body[0]!.toLowerCase());
    }
  });
});
