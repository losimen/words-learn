// Modules 9 and 10 («Відмінки», «Wo чи Wohin?»). The content is checked against the table of the cases: a row whose
// article, verb or preposition disagrees with it fails here, whatever its text says.
import { describe, expect, it } from 'vitest';
import { checkItem } from '../src/grammar/check-item';
import { CASE_TABLE, articleOf, articleTraps } from '../src/grammar/cases/items';
import { CASE_DOUBLES, CASE_FIX, CASE_SENTENCES, CASE_TRIOS, CASE_WORDS } from '../src/grammar/content/cases';
import { TWO_WAY_FIX, TWO_WAY_MIX, TWO_WAY_ORDER, TWO_WAY_PAIRS, TWO_WAY_VERBS, TWO_WAY_WORDS } from '../src/grammar/content/two-way';
import { PLACE_SCENES } from '../src/grammar/content/two-way-scenes';
import { GRAMMAR_ROUND_SIZE } from '../src/grammar/constants';
import { applyRoundAnswer, buildRound } from '../src/grammar/round';
import { getGrammarItem, getGrammarTopic, listGrammarItems } from '../src/grammar/topics';
import { PLACE_LANDMARKS, TWO_WAY_PREPS, describeTwoWayForm, placeForms } from '../src/grammar/two-way/items';
import { placeSvg } from '../src/grammar/two-way/scene';
import type { Determiner, GermanCase, GermanGender, GrammarItem, TwoWayPrep } from '../src/grammar/types';

const cases = getGrammarTopic('cases')!;
const twoWay = getGrammarTopic('two-way')!;
const GENDERS: readonly GermanGender[] = ['m', 'f', 'n', 'pl'];
const CASES: readonly GermanCase[] = ['nom', 'akk', 'dat'];
const DETERMINERS: readonly Determiner[] = [0, 1, 2, 3];
const PREPS = Object.keys(TWO_WAY_PREPS) as TwoWayPrep[];
const AKK_ONLY = ['durch', 'für', 'gegen', 'ohne', 'um'];
const DAT_ONLY = ['aus', 'von', 'bei', 'mit', 'nach', 'seit', 'zu', 'außer', 'gegenüber'];
/** Masculine nouns that change in every case but the Nominativ: not this module's subject, so the rows avoid them. */
const WEAK_NOUNS = /\b(Jung|Student|Kolleg|Mensch|Herr|Nachbar|Polizist|Kund|Name|Präsident|Patient|Bär|Affe|Löwe|Hase|Journalist|Tourist|Junge|Automat)/u;
const LATIN = /[A-Za-z]/u;
const article = { der: 'm', die: 'f', das: 'n' } as const;

/** The gender of 'der Tisch', 'die Lampe', 'die Stühle'; the plural nouns of the rows are listed. */
function genderOf(noun: string): GermanGender {
  const [word, ...rest] = noun.split(' ');
  if (rest.join(' ').match(/^(Stühle|Bücher|Kinder|Eltern|Regeln|Fenster|Schuhe|Bilder|Blumen|Tische|Großeltern|Freunde|Betten|Häuser|Sachen|Taschen|Kissen|Stifte|Lampen|Berge|USA|Niederlande)$/u) && word === 'die') return 'pl';
  return article[word as keyof typeof article];
}

/** The right forms of a gap after a two-way preposition: the article, or the preposition with it. */
function twoWayGap(prep: string, noun: string, wohin: boolean, de: string): string[] {
  const form = articleOf(wohin ? 'akk' : 'dat', genderOf(noun), 0);
  if (de.includes(`${prep} ___`) || de.toLowerCase().includes(`${prep} ___`)) return [form];
  const long = `${prep} ${form}`;
  const short = { 'in dem': 'im', 'in das': 'ins', 'an dem': 'am', 'an das': 'ans', 'auf das': 'aufs' }[long];
  return short === undefined ? [long] : [short, long];
}

function accepted(item: GrammarItem): void {
  for (const answer of [item.answer, ...item.alternatives]) {
    expect(checkItem(item, answer, item.id.startsWith('cs-') ? cases : twoWay).verdict, `${item.id}: ${answer}`).toBe('correct');
  }
}

describe('registry', () => {
  it('has the two modules with their exercises', () => {
    expect(cases).toMatchObject({ number: 9, title: 'Відмінки', paradigm: false, reference: false, weakExercise: 'three-forms' });
    expect(cases.exercises.map((e) => e.kind)).toEqual(['three-forms', 'contrast', 'sentences', 'context', 'transform']);
    expect(twoWay).toMatchObject({ number: 10, title: 'Wo чи Wohin?', paradigm: false, reference: false, weakExercise: 'sentences' });
    expect(twoWay.exercises.map((e) => e.kind)).toEqual(['place', 'contrast', 'context', 'word-order', 'transform', 'sentences']);
  });

  it('every exercise has a title, a description and a bot emoji', () => {
    for (const e of [...cases.exercises, ...twoWay.exercises]) {
      expect(e.title, e.kind).not.toBe('');
      expect(e.description, e.kind).not.toBe('');
      expect(e.emoji, e.kind).toBeDefined();
    }
  });
});

describe('the table of the cases', () => {
  it('is the table of the learner', () => {
    expect(CASE_TABLE).toEqual({
      nom: { m: ['der', 'ein', 'kein', 'mein'], f: ['die', 'eine', 'keine', 'meine'], n: ['das', 'ein', 'kein', 'mein'], pl: ['die', null, 'keine', 'meine'] },
      akk: { m: ['den', 'einen', 'keinen', 'meinen'], f: ['die', 'eine', 'keine', 'meine'], n: ['das', 'ein', 'kein', 'mein'], pl: ['die', null, 'keine', 'meine'] },
      dat: { m: ['dem', 'einem', 'keinem', 'meinem'], f: ['der', 'einer', 'keiner', 'meiner'], n: ['dem', 'einem', 'keinem', 'meinem'], pl: ['den', null, 'keinen', 'meinen'] },
    });
    expect(() => articleOf('nom', 'pl', 1)).toThrow();
  });

  it('asks every cell, a card per case and gender, the plural without «ein»', () => {
    const cells = listGrammarItems(cases, 'three-forms');
    expect(cells).toHaveLength(12 * 4 - 3);
    expect(new Set(cells.map((c) => c.group)).size).toBe(12);
    expect(getGrammarItem('cs-f-dat-f-3')).toMatchObject({ answer: 'meiner', formKey: 'dat-f:3', cue: 'Dativ · die Lampe' });
    expect(cases.describeForm('dat-f', 3)).toEqual({ pronoun: '', label: 'Dativ жін. · mein/meine', form: 'meiner' });
  });

  it('a wrong cell says which cell it is, a wrong determiner says the case was right', () => {
    const item = getGrammarItem('cs-f-dat-m-0')!;
    expect(checkItem(item, 'dem', cases).verdict).toBe('correct');
    expect(checkItem(item, 'den', cases)).toMatchObject({ verdict: 'wrong', trapWhy: 'den — це Akkusativ чол., Dativ мн.; тут Dativ чол.: dem.' });
    expect(checkItem(item, 'einem', cases)).toMatchObject({ verdict: 'wrong', trapWhy: 'Відмінок правильний, але підказка каже der: dem.' });
    for (const c of CASES) for (const g of GENDERS) for (const d of DETERMINERS) {
      if (CASE_TABLE[c][g][d] === null) continue;
      expect(articleTraps(c, g, d).map((t) => t.text)).not.toContain(CASE_TABLE[c][g][d]);
    }
  });
});

describe('content of «Відмінки»', () => {
  it('sentences: every case and gender often, every determiner, no weak noun, plain Dativ plural', () => {
    expect(CASE_SENTENCES.length).toBeGreaterThanOrEqual(60);
    for (const c of CASES) for (const g of GENDERS) {
      expect(CASE_SENTENCES.filter((r) => r.c === c && r.g === g).length, `${c} ${g}`).toBeGreaterThanOrEqual(3);
    }
    for (const c of CASES) for (const d of DETERMINERS) expect(CASE_SENTENCES.some((r) => r.c === c && r.d === d), `${c} ${d}`).toBe(true);
    for (const r of CASE_SENTENCES) {
      expect(r.de, r.de).not.toMatch(WEAK_NOUNS);
      expect(r.de.split('___'), r.de).toHaveLength(2);
      expect(r.g === 'pl' && r.d === 1, r.de).toBe(false);
      expect(r.why.length, r.de).toBeLessThanOrEqual(90);
      expect(r.uk, r.de).not.toMatch(LATIN);
      // the noun of the cue stands right after the gap (or its Dativ plural does)
      expect(r.de.includes(r.noun) || (r.c === 'dat' && r.g === 'pl'), r.de).toBe(true);
    }
    expect(new Set(CASE_SENTENCES.map((r) => r.de)).size).toBe(CASE_SENTENCES.length);
  });

  it('three roles: every gender with every determiner, no weak noun', () => {
    for (const g of GENDERS) for (const d of DETERMINERS) {
      if (g === 'pl' && d === 1) continue;
      expect(CASE_TRIOS.some((r) => r.g === g && r.d === d), `${g} ${d}`).toBe(true);
    }
    expect(CASE_TRIOS.length).toBeGreaterThanOrEqual(20);
    for (const r of CASE_TRIOS) {
      for (const c of CASES) {
        const line = r[c];
        expect(line.de, line.de).not.toMatch(WEAK_NOUNS);
        expect(line.de.split('___'), line.de).toHaveLength(2);
        expect(line.why.length, line.de).toBeLessThanOrEqual(90);
        expect(line.uk, line.de).not.toMatch(LATIN);
      }
      if (r.g === 'pl' && !/[ns]$/u.test(r.noun)) expect(r.dat.de, r.dat.de).toContain(`${r.noun}n`);
    }
  });

  it('a card keeps its lines together, and its lines start in different cases', () => {
    const round = buildRound({ topic: cases, exercise: 'contrast', mode: 'continue', weakFormKeys: [], seenItemIds: new Set(), recentTableVerbs: [], rng: () => 0.5 });
    const groups = round.queue.map((id) => getGrammarItem(id)!.group);
    expect(round.queue.length).toBeLessThanOrEqual(GRAMMAR_ROUND_SIZE);
    expect(new Set(groups).size).toBe(Math.ceil(groups.length / 3));
    const first = listGrammarItems(cases, 'contrast').filter((_, i) => i % 3 === 0).map((i) => i.id.slice(-3));
    expect(new Set(first).size).toBe(3);
  });

  it('two gaps: two cases, cues for both, no weak noun', () => {
    expect(CASE_DOUBLES.length).toBeGreaterThanOrEqual(20);
    for (const r of CASE_DOUBLES) {
      expect(r.de.split('___'), r.de).toHaveLength(3);
      expect(r.first.c, r.de).not.toBe(r.second.c);
      expect(r.de, r.de).not.toMatch(WEAK_NOUNS);
      expect(r.why.length, r.de).toBeLessThanOrEqual(90);
      expect(r.uk, r.de).not.toMatch(LATIN);
    }
    expect(listGrammarItems(cases, 'context')[0]).toMatchObject({ answer: 'dem einen', de: 'Ich gebe ___ Kind ___ Ball. (das Kind · ein Ball)' });
  });

  it('fixes: one mistake, and the sentence is right by the table', () => {
    expect(CASE_FIX.length).toBeGreaterThanOrEqual(20);
    for (const r of CASE_FIX) {
      const [c, g] = r.key.split('-') as [GermanCase, GermanGender];
      const right = r.right.toLowerCase().split(/\W+/u);
      expect(right, r.right).toContain(articleOf(c, g, r.p as Determiner));
      expect(r.wrong, r.wrong).not.toBe(r.right);
      expect(r.why.length, r.wrong).toBeLessThanOrEqual(90);
      const a = r.wrong.split(' ');
      const b = r.right.split(' ');
      expect(a.length, r.wrong).toBe(b.length);
      expect(a.filter((w, i) => w !== b[i]).length, r.wrong).toBeLessThanOrEqual(2);
    }
  });

  it('the items accept their own answers, the module has words', () => {
    cases.items.forEach(accepted);
    expect(CASE_WORDS.length).toBeGreaterThanOrEqual(14);
    expect(new Set(CASE_WORDS.map((w) => w.id)).size).toBe(CASE_WORDS.length);
    for (const w of CASE_WORDS) expect(w.id).toMatch(/^cs-w-\d{3}$/u);
  });
});

describe('the drawings of «Картинка»', () => {
  it('draws every scene as a safe image, with an arrow only on the direction', () => {
    for (const s of PLACE_SCENES) {
      const stay = placeSvg(s.mover, s.prep, s.landmark, false);
      const move = placeSvg(s.mover, s.prep, s.landmark, true);
      for (const svg of [stay, move]) {
        expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 240 160"/u);
        expect(svg).not.toMatch(/<text|<script|href|<image|on[a-z]+=/iu);
        expect(svg.length).toBeLessThan(9000);
      }
      expect(stay, `${s.mover} ${s.prep} ${s.landmark}`).not.toBe(move);
      expect(stay).not.toContain('data-arrow');
      expect(move).toContain('data-arrow');
    }
  });

  it('every preposition is a different drawing of the same landmark', () => {
    const table = (['auf', 'unter', 'neben', 'vor', 'hinter', 'über'] as const).map((p) => placeSvg('ball', p, 'table', false));
    expect(new Set(table).size).toBe(table.length);
  });
});

describe('«Картинка»', () => {
  it('has a place and a direction for every scene, and every preposition in both', () => {
    const items = listGrammarItems(twoWay, 'place');
    expect(items).toHaveLength(PLACE_SCENES.length * 2);
    for (const p of PREPS) expect(new Set(items.filter((i) => i.verb === p).map((i) => i.p)), p).toEqual(new Set([0, 1]));
  });

  it('builds the chunk from the landmark: contractions, plural Dativ, the short form', () => {
    expect(placeForms('auf', 'table', true)).toEqual(['auf den Tisch', 'auf den']);
    expect(placeForms('auf', 'table', false)).toEqual(['auf dem Tisch', 'auf dem']);
    expect(placeForms('in', 'shelf', true)).toEqual(['ins Regal', 'in das Regal', 'ins', 'in das']);
    expect(placeForms('in', 'shelf', false)).toEqual(['im Regal', 'in dem Regal', 'im', 'in dem']);
    expect(placeForms('an', 'wall', false)).toEqual(['an der Wand', 'an der']);
    expect(placeForms('zwischen', 'chairs', true)).toEqual(['zwischen die Stühle', 'zwischen die']);
    expect(placeForms('zwischen', 'chairs', false)).toEqual(['zwischen den Stühlen', 'zwischen den']);
    expect(placeForms('unter', 'bed', true)).toEqual(['unter das Bett', 'unters Bett', 'unter das', 'unters']);
  });

  it('the wrong case and the wrong preposition each say what is wrong', () => {
    const move = getGrammarItem('wp-p-000-1')!;
    expect(move).toMatchObject({ answer: 'auf den Tisch', de: 'Die Katze springt ___.', noun: 'der Tisch' });
    expect(checkItem(move, 'auf den Tisch', twoWay).verdict).toBe('correct');
    expect(checkItem(move, 'auf den', twoWay).verdict).toBe('correct');
    expect(checkItem(move, 'auf dem Tisch', twoWay)).toMatchObject({ verdict: 'wrong', trapWhy: 'Це Dativ (Wo?), а на малюнку стрілка: рух.' });
    expect(checkItem(move, 'unter den Tisch', twoWay)).toMatchObject({ verdict: 'wrong', trapWhy: 'unter — «під», а на малюнку auf — «на (горизонтальному)».' });
    expect(checkItem(getGrammarItem('wp-p-000-0')!, 'auf den Tisch', twoWay)).toMatchObject({ verdict: 'wrong', trapWhy: 'Це Akkusativ (Wohin?), але стрілки немає: усе вже на місці.' });
  });

  it('uses every landmark and a noun the table knows', () => {
    expect(new Set(PLACE_SCENES.map((s) => s.landmark))).toEqual(new Set(Object.keys(PLACE_LANDMARKS)));
  });
});

describe('content of «Wo чи Wohin?»', () => {
  it('pairs: the same noun, the gap fits the table, every preposition several times', () => {
    expect(TWO_WAY_PAIRS.length).toBeGreaterThanOrEqual(30);
    for (const p of PREPS) expect(TWO_WAY_PAIRS.filter((r) => r.prep === p).length, p).toBeGreaterThanOrEqual(p === 'in' || p === 'auf' || p === 'an' ? 4 : 2);
    for (const r of TWO_WAY_PAIRS) {
      for (const line of r.lines) {
        expect(line.de.split('___'), line.de).toHaveLength(2);
        expect(twoWayGap(r.prep, r.noun, line.wohin, line.de), line.de).toContain(line.answer);
        expect(line.why.length, line.de).toBeLessThanOrEqual(90);
        expect(line.uk, line.de).not.toMatch(LATIN);
        expect(line.traps.length, line.de).toBeGreaterThanOrEqual(1);
        for (const t of line.traps) expect(t.text, line.de).not.toBe(line.answer);
      }
    }
    // the place comes first as often as the direction: the position of a line says nothing
    const firstWohin = TWO_WAY_PAIRS.filter((r) => r.lines[0].wohin).length;
    expect(Math.abs(firstWohin * 2 - TWO_WAY_PAIRS.length)).toBeLessThanOrEqual(4);
  });

  it('verbs: the direction verbs go with Akkusativ, the place verbs with Dativ, all of them in several persons', () => {
    const DIRECTION = ['legen', 'stellen', 'setzen'];
    const PLACE = ['liegen', 'stehen', 'sitzen'];
    const BOTH = ['hängen', 'stecken'];
    expect(TWO_WAY_VERBS.length).toBeGreaterThanOrEqual(36);
    for (const v of [...DIRECTION, ...PLACE]) expect(TWO_WAY_VERBS.filter((r) => r.verb === v).length, v).toBeGreaterThanOrEqual(4);
    for (const v of BOTH) {
      expect(TWO_WAY_VERBS.filter((r) => r.verb === v && r.wohin).length, v).toBeGreaterThanOrEqual(3);
      expect(TWO_WAY_VERBS.filter((r) => r.verb === v && !r.wohin).length, v).toBeGreaterThanOrEqual(3);
    }
    const stems: Record<string, RegExp> = {
      legen: /^leg/u, liegen: /^lieg/u, stellen: /^stell/u, stehen: /^steh/u, setzen: /^setz/u, sitzen: /^sitz/u, hängen: /^häng/u, stecken: /^steck/u,
    };
    for (const r of TWO_WAY_VERBS) {
      expect(r.de.split('___'), r.de).toHaveLength(3);
      if (DIRECTION.includes(r.verb)) expect(r.wohin, r.de).toBe(true);
      if (PLACE.includes(r.verb)) expect(r.wohin, r.de).toBe(false);
      expect(r.answer.toLowerCase(), r.de).toMatch(stems[r.verb]!);
      expect(r.uk, r.de).not.toMatch(LATIN);
      expect(r.why.length, r.de).toBeLessThanOrEqual(90);
      expect(r.traps.length, r.de).toBeGreaterThanOrEqual(2);
    }
  });

  it('tiles: the answer can be built, a wrong tile fails with its why', () => {
    expect(TWO_WAY_ORDER.length).toBeGreaterThanOrEqual(20);
    for (const item of listGrammarItems(twoWay, 'word-order')) {
      if (item.exercise !== 'word-order') throw new Error('kind');
      const row = TWO_WAY_ORDER[Number(item.id.slice(-3))]!;
      expect(row.distractors.length, item.id).toBeGreaterThanOrEqual(1);
      expect(row.uk, item.id).not.toMatch(LATIN);
      expect(item.tiles.length).toBe(row.sentence.replace(/[.!?]$/u, '').split(' ').length + row.distractors.length);
      for (const t of item.traps ?? []) expect(checkItem(item, t.text, twoWay)).toMatchObject({ verdict: 'wrong', trapWhy: t.why });
    }
  });

  it('fixes: one mistake, a known preposition', () => {
    expect(TWO_WAY_FIX.length).toBeGreaterThanOrEqual(24);
    for (const r of TWO_WAY_FIX) {
      expect(PREPS as string[], r.wrong).toContain(r.key);
      expect([0, 1], r.wrong).toContain(r.p);
      const a = r.wrong.split(' ');
      const b = r.right.split(' ');
      expect(a.filter((w, i) => w !== b[i]).length, r.wrong).toBeLessThanOrEqual(2);
      expect(r.why.length, r.wrong).toBeLessThanOrEqual(90);
      expect(r.uk, r.wrong).not.toMatch(LATIN);
    }
  });

  it('no weak noun anywhere, and every row is filed under the preposition its sentence uses', () => {
    const short: Record<string, string> = { im: 'in', ins: 'in', am: 'an', ans: 'an', aufs: 'auf' };
    const uses = (text: string, prep: string): boolean => text.toLowerCase().split(/[\s.,!?]+/u).some((w) => w === prep || short[w] === prep);
    for (const r of TWO_WAY_PAIRS) {
      for (const line of r.lines) {
        expect(line.de, line.de).not.toMatch(WEAK_NOUNS);
        expect(uses(`${line.de} ${line.answer}`, r.prep), line.de).toBe(true);
      }
    }
    for (const r of TWO_WAY_VERBS) {
      expect(r.de, r.de).not.toMatch(WEAK_NOUNS);
      expect(uses(`${r.de} ${r.answer}`, r.prep), r.de).toBe(true);
    }
    for (const r of TWO_WAY_ORDER) {
      expect(r.sentence, r.sentence).not.toMatch(WEAK_NOUNS);
      expect(uses(r.sentence, r.prep), r.sentence).toBe(true);
    }
    for (const r of TWO_WAY_FIX) {
      expect(r.right, r.right).not.toMatch(WEAK_NOUNS);
      expect(uses(r.right, r.key), r.right).toBe(true);
    }
    for (const r of TWO_WAY_MIX) expect(r.de, r.de).not.toMatch(WEAK_NOUNS);
  });

  it('the notes of the learner are corrected, not copied', () => {
    const texts = TWO_WAY_FIX.map((r) => r.wrong);
    expect(texts.some((t) => /auf der Wand/u.test(t))).toBe(true);
    expect(TWO_WAY_PAIRS.some((r) => r.noun === 'die Wand' && r.prep === 'an')).toBe(true);
    expect(TWO_WAY_PAIRS.some((r) => r.noun === 'das Regal')).toBe(true);
    for (const r of TWO_WAY_MIX) expect(r.de, r.de).not.toContain('Stühlen sind');
  });

  it('mix: every preposition of the three groups; the Akkusativ and Dativ ones fit the table', () => {
    expect(TWO_WAY_MIX.length).toBeGreaterThanOrEqual(50);
    for (const p of PREPS) for (const c of [0, 1]) expect(TWO_WAY_MIX.some((r) => r.prep === p && r.p === c), `${p} ${c}`).toBe(true);
    for (const p of AKK_ONLY) expect(TWO_WAY_MIX.some((r) => r.prep === p && r.p === 1), p).toBe(true);
    for (const p of DAT_ONLY) expect(TWO_WAY_MIX.some((r) => r.prep === p && r.p === 0), p).toBe(true);
    for (const r of TWO_WAY_MIX) {
      expect(r.de.split('___'), r.de).toHaveLength(2);
      expect(r.why.length, r.de).toBeLessThanOrEqual(90);
      expect(r.uk, r.de).not.toMatch(LATIN);
      expect(r.traps.length, r.de).toBeGreaterThanOrEqual(1);
      if (AKK_ONLY.includes(r.prep)) expect(r.p, r.de).toBe(1);
      if (DAT_ONLY.includes(r.prep)) expect(r.p, r.de).toBe(0);
      const noun = /^(?:\S+ \+ )?(der|die|das) .+$/u.exec(r.noun);
      if (noun !== null && r.de.toLowerCase().includes(`${r.prep} ___`)) expect(r.answer, r.de).toBe(articleOf(r.p === 1 ? 'akk' : 'dat', genderOf(r.noun.replace(/^\S+ \+ /u, '')), 0));
    }
    expect(describeTwoWayForm('auf', 1).label).toBe('auf + Akkusativ (Wohin?)');
    expect(describeTwoWayForm('mit', 0).label).toBe('mit + Dativ');
  });

  it('every weak form of the module can be repeated in «Мікс»', () => {
    const keys = new Set(listGrammarItems(twoWay, 'sentences').map((i) => i.formKey));
    for (const item of twoWay.items) expect(keys.has(item.formKey), `${item.id} ${item.formKey}`).toBe(true);
  });

  it('every weak form of «Відмінки» can be repeated in «Таблиця»', () => {
    const keys = new Set(listGrammarItems(cases, 'three-forms').map((i) => i.formKey));
    for (const item of cases.items) expect(keys.has(item.formKey), `${item.id} ${item.formKey}`).toBe(true);
  });

  it('the items accept their own answers, a trap is never an accepted answer, the module has words', () => {
    twoWay.items.forEach(accepted);
    for (const item of [...twoWay.items, ...cases.items]) {
      for (const t of item.traps ?? []) expect([item.answer, ...item.alternatives].map((a) => a.toLowerCase()), item.id).not.toContain(t.text.toLowerCase());
    }
    expect(TWO_WAY_WORDS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(TWO_WAY_WORDS.map((w) => w.id)).size).toBe(TWO_WAY_WORDS.length);
    for (const w of TWO_WAY_WORDS) expect(w.id).toMatch(/^wp-w-\d{3}$/u);
  });
});

describe('a round of «Пара»', () => {
  it('asks the two lines of a card in a row and sends a wrong line after the round', () => {
    const round = buildRound({ topic: twoWay, exercise: 'contrast', mode: 'continue', weakFormKeys: [], seenItemIds: new Set(), recentTableVerbs: [], rng: () => 0.5 });
    const [a, b] = round.queue;
    expect(getGrammarItem(a!)!.group).toBe(getGrammarItem(b!)!.group);
    const applied = applyRoundAnswer(round, a!, false, () => 0.5);
    if (!applied.ok) throw new Error('not applied');
    expect(applied.round.queue[0]).toBe(b);
    expect(applied.round.queue.at(-1)).toBe(a);
  });
});
