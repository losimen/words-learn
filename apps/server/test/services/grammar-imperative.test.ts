// GrammarService on module 6 («Імператив»): the scene round and its person hint, the rounds of whole cards (three
// forms, notes) and the cells and parts their prompts show.
import { getGrammarItem } from '@words/core';
import type { GrammarRoundState } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Harness } from '../helpers/harness';
import { createHarness, seedUser } from '../helpers/harness';

const ALICE = 7;
const IMP = 'imperative';

type Active = Extract<GrammarRoundState, { status: 'active' }>;

function activeOf(state: GrammarRoundState): Active {
  if (state.status !== 'active') throw new Error(`expected an active round, got ${state.status}`);
  return state;
}

describe('grammar service: module 6 (imperative)', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
    seedUser(h, ALICE);
  });
  afterEach(() => h.close());

  it('the page: five exercises, no reference table, no variants, weak forms drilled in «Три форми»', () => {
    const page = h.services.grammar.topic(ALICE, IMP);
    expect(page.exercises.map((e) => e.kind)).toEqual(['scene', 'transform', 'three-forms', 'note', 'word-order']);
    expect(page).toMatchObject({ reference: null, variants: [], variant: null, weakExercise: 'three-forms' });
  });

  it('a scene: the drawing, the addressee and the hint; another person\'s form is named', () => {
    const round = activeOf(h.services.grammar.start(ALICE, 'web', { topic: IMP, exercise: 'scene' }));
    if (round.current.exercise !== 'scene') throw new Error('expected a scene prompt');
    expect(round.current.svg).toMatch(/^<svg /);
    expect(round.current.hint).toMatch(/^\S+ · (du|ihr|Sie)$/);
    const item = getGrammarItem(round.current.itemId)!;
    const other = item.traps!.find((t) => t.otherForm?.kind === 'person')!;
    const result = h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: other.text });
    expect(result).toMatchObject({ verdict: 'wrong', expected: item.answer, otherFormHint: other.why, detail: null });
    const attempt = h.db.prepare('SELECT exercise, form_key FROM grammar_attempts').get();
    expect(attempt).toEqual({ exercise: 'scene', form_key: `${item.verb}:${item.p}` });
  });

  it('three forms: the round is whole cards; a cell shows its answer only once it is done', () => {
    const round = activeOf(h.services.grammar.start(ALICE, 'web', { topic: IMP, exercise: 'three-forms' }));
    expect(round.progress.total % 3).toBe(0);
    if (round.current.exercise !== 'three-forms') throw new Error('expected a three-forms prompt');
    expect(round.current.cells.map((c) => [c.pronoun, c.done, c.answer])).toEqual([['du', false, null], ['ihr', false, null], ['Sie', false, null]]);
    expect(round.current.cells[0]!.itemId).toBe(round.current.itemId);
    const first = getGrammarItem(round.current.itemId)!;

    const answered = h.services.grammar.answer(ALICE, 'web', { itemId: first.id, answer: first.answer });
    const next = activeOf(answered.state);
    if (next.current.exercise !== 'three-forms') throw new Error('expected a three-forms prompt');
    expect(next.current.cells.map((c) => [c.done, c.answer])).toEqual([[true, first.answer], [false, null], [false, null]]);
    expect(next.current.itemId).toBe(next.current.cells[1]!.itemId);
    expect(next.current.pronoun).toBe('ihr');

    // a wrong cell goes to the end of the round and is not done
    const second = getGrammarItem(next.current.itemId)!;
    const wrong = activeOf(h.services.grammar.answer(ALICE, 'web', { itemId: second.id, answer: 'zzz' }).state);
    if (wrong.current.exercise !== 'three-forms') throw new Error('expected a three-forms prompt');
    expect(wrong.current.cells[1]).toMatchObject({ done: false, answer: null });
  });

  it('a weak round of the module works in «Три форми»', () => {
    // «Не знаю» on every cell of whole rounds until a form has two wrong first attempts (every cell comes back once all are seen)
    for (let i = 0; i < 12 && h.services.grammar.topic(ALICE, IMP).weak.length === 0; i++) {
      let state: GrammarRoundState = h.services.grammar.start(ALICE, 'web', { topic: IMP, exercise: 'three-forms' });
      while (state.status === 'active') state = h.services.grammar.reveal(ALICE, 'web', { itemId: state.current.itemId }).state;
    }
    const page = h.services.grammar.topic(ALICE, IMP);
    expect(page.weak.length).toBeGreaterThan(0);
    expect(page.weak[0]!.label).toMatch(/ · (du|ihr|Sie)$/);
    const weak = activeOf(h.services.grammar.start(ALICE, 'web', { topic: IMP, exercise: 'three-forms', mode: 'weak' }));
    expect(new Set(page.weak.map((w) => w.formKey)).has(getGrammarItem(weak.current.itemId)!.formKey)).toBe(true);
  });

  it('a note: the parts in order, the current gap lit, the gaps of the round pending, done gaps filled', () => {
    const round = activeOf(h.services.grammar.start(ALICE, 'web', { topic: IMP, exercise: 'note' }));
    if (round.current.exercise !== 'note') throw new Error('expected a note prompt');
    const prompt = round.current;
    expect(prompt.greeting.length).toBeGreaterThan(0);
    const gaps = prompt.parts.filter((p) => p.kind === 'gap');
    expect(gaps.length).toBeGreaterThan(0);
    const current = gaps.filter((g) => g.kind === 'gap' && g.state === 'current');
    expect(current.length).toBeGreaterThanOrEqual(1);
    for (const g of current) if (g.kind === 'gap') expect(g.itemId).toBe(prompt.itemId);
    for (const g of gaps) if (g.kind === 'gap' && g.state !== 'done') expect(g.text).toBeNull();

    const item = getGrammarItem(prompt.itemId)!;
    const next = h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: item.answer });
    expect(next.verdict).toBe('correct');
    if (next.state.status === 'active' && next.state.current.exercise === 'note') {
      const filled = next.state.current.parts.filter((p) => p.kind === 'gap' && p.itemId === item.id);
      for (const g of filled) if (g.kind === 'gap') expect(g).toMatchObject({ state: 'done' });
      expect(filled.map((g) => (g.kind === 'gap' ? g.text : '')).join(' ')).toBe(item.answer);
    }
  });

  it('word order: the tiles in the prompt; a typed order is checked as a sentence', () => {
    const round = activeOf(h.services.grammar.start(ALICE, 'web', { topic: IMP, exercise: 'word-order' }));
    if (round.current.exercise !== 'word-order') throw new Error('expected a word-order prompt');
    const item = getGrammarItem(round.current.itemId)!;
    expect([...round.current.tiles].sort()).toEqual(item.answer.replace(/!$/, '').replace(/,/g, '').split(' ').sort());
    const result = h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: item.answer.replace(/!$/, '').toLowerCase() });
    expect(result.verdict).toBe('correct');
  });
});
