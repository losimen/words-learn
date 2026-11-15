// GrammarService on modules 3 (separable verbs, a paradigm) and 4 (emotions, a lexicon with pictures): the topic page
// without a reference table, the prompts of the new exercise, the strict answers with the prefix, the weak word.
import { getGrammarItem } from '@words/core';
import type { GrammarRoundState, Surface } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Harness } from '../helpers/harness';
import { createHarness, seedUser } from '../helpers/harness';
import { expectAppError } from './support';

const ALICE = 7;
const SEP = 'separable-verbs';
const EMO = 'emotions';

type Active = Extract<GrammarRoundState, { status: 'active' }>;

function activeOf(state: GrammarRoundState): Active {
  if (state.status !== 'active') throw new Error(`expected an active round, got ${state.status}`);
  return state;
}

/** A spelling of the expected answer that the strict check must take: every space becomes « ... ». */
const gapped = (answer: string): string => answer.split(' ').join(' ... ');

describe('grammar service: modules 3 and 4', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
    seedUser(h, ALICE);
  });
  afterEach(() => h.close());

  it('the separable-verbs page has its reference table and the forms exercise; emotions has neither', () => {
    const sep = h.services.grammar.topic(ALICE, SEP);
    expect(sep.exercises.map((e) => e.kind)).toEqual(['sentences', 'context', 'table', 'forms']);
    expect(sep.reference!.verbs).toHaveLength(20);
    expect(sep.weakExercise).toBe('forms');

    const emo = h.services.grammar.topic(ALICE, EMO);
    expect(emo.exercises.map((e) => [e.kind, e.total])).toEqual([
      ['sentences', 62],
      ['pictures', 9],
    ]);
    expect(emo.reference).toBeNull();
    expect(emo.weakExercise).toBe('sentences');
    expect(emo.words.total).toBe(13);
  });

  it('a table round on emotions is not_found: the topic has no table exercise', () => {
    expectAppError(() => h.services.grammar.start(ALICE, 'web', { topic: EMO, exercise: 'table' }), 'not_found');
  });

  it('a sentence of separable-verbs has its infinitive in the prompt and two gaps', () => {
    const state = activeOf(h.services.grammar.start(ALICE, 'web', { topic: SEP, exercise: 'sentences' }));
    const item = getGrammarItem(state.current.itemId)!;
    expect(state.current).toMatchObject({ exercise: 'sentences', infinitive: item.verb });
    expect(state.current.exercise === 'sentences' && state.current.de.split('___')).toHaveLength(3);
  });

  it('the two-part answer is right in any spelling, and the answer of the prefix is judged as its mistake', () => {
    const state = activeOf(h.services.grammar.start(ALICE, 'web', { topic: SEP, exercise: 'sentences' }));
    const item = getGrammarItem(state.current.itemId)!;
    const right = h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: gapped(item.answer) });
    expect(right).toMatchObject({ verdict: 'correct', expected: item.answer, otherFormHint: null });
  });

  it('a prefix mistake gets the prefix hint with the form, and the expected answer is the table form', () => {
    const state = activeOf(h.services.grammar.start(ALICE, 'web', { topic: SEP, exercise: 'sentences' }));
    const item = getGrammarItem(state.current.itemId)!;
    const finite = item.answer.split(' ')[0]!;
    const prefix = item.answer.split(' ')[1]!;
    const result = h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: finite });
    expect(result.verdict).toBe('wrong');
    expect(result.otherFormHint).toBe(`Префікс ${prefix} іде в кінець речення: ${item.answer}.`);
    expect(result.expected).toBe(item.answer);
  });

  it('a picture round: the prompt has the drawing, the emoji, the Ukrainian alt and no infinitive; the answer is the word', () => {
    const state = activeOf(h.services.grammar.start(ALICE, 'web', { topic: EMO, exercise: 'pictures' }));
    const current = state.current;
    expect(current.exercise).toBe('pictures');
    if (current.exercise !== 'pictures') return;
    expect(current.svg.startsWith('<svg')).toBe(true);
    expect(current.emoji.length).toBeGreaterThan(0);
    expect(current.alt.length).toBeGreaterThan(0);
    expect(current.uk.length).toBeGreaterThan(0);
    expect(current).not.toHaveProperty('verb');
    const item = getGrammarItem(current.itemId)!;
    expect(h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: item.answer })).toMatchObject({ verdict: 'correct', expected: item.answer });
  });

  it('a sentence of emotions has no infinitive in the prompt (the word would be the answer)', () => {
    const state = activeOf(h.services.grammar.start(ALICE, 'web', { topic: EMO, exercise: 'sentences' }));
    expect(state.current).toMatchObject({ exercise: 'sentences', infinitive: null });
  });

  it('the weak word of a lexicon topic is the bare word, with no pronoun', () => {
    const first = activeOf(h.services.grammar.start(ALICE, 'web', { topic: EMO, exercise: 'pictures' }));
    const item = getGrammarItem(first.current.itemId)!;
    h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: 'zzzz' });
    h.services.grammar.stop(ALICE, 'web');
    const again = activeOf(h.services.grammar.start(ALICE, 'web', { topic: EMO, exercise: 'pictures', mode: 'mistakes' }));
    expect(again.current.itemId).toBe(item.id);
    h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: 'zzzz' });

    const detail = h.services.grammar.topic(ALICE, EMO);
    expect(detail.weak).toHaveLength(1);
    expect(detail.weak[0]).toMatchObject({ verb: item.verb, p: 0, pronoun: '', label: item.verb, form: item.verb });
  });

  it.each<Surface>(['web', 'bot'])('the %s surface answers the two modules alike (the rounds are the surface\'s own)', (surface) => {
    const state = activeOf(h.services.grammar.start(ALICE, surface, { topic: EMO, exercise: 'sentences' }));
    const item = getGrammarItem(state.current.itemId)!;
    expect(h.services.grammar.answer(ALICE, surface, { itemId: item.id, answer: item.answer })).toMatchObject({ verdict: 'correct' });
  });
});
