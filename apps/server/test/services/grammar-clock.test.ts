// GrammarService on module 5 («Години»): the variant (режим) per user and topic, rounds of one variant, the soft
// reject that writes nothing, the pattern form keys and the weak forms of a variant, the time detail of a verdict.
import { getGrammarItem } from '@words/core';
import type { GrammarAnswerResult, GrammarRoundState } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Harness } from '../helpers/harness';
import { createHarness, seedUser } from '../helpers/harness';
import { expectAppError, rowCount } from './support';

const ALICE = 7;
const BOB = 8;
const CLOCK = 'clock';

type Active = Extract<GrammarRoundState, { status: 'active' }>;

function activeOf(state: GrammarRoundState): Active {
  if (state.status !== 'active') throw new Error(`expected an active round, got ${state.status}`);
  return state;
}

/** The expected answer of the current item (from the content). */
const rightOf = (state: GrammarRoundState): string => getGrammarItem(activeOf(state).current.itemId)!.answer;

describe('grammar service: module 5 (clock)', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
    seedUser(h, ALICE);
    seedUser(h, BOB);
  });
  afterEach(() => h.close());

  /** Answers every item of the round with `answer(state)` and returns the last result. */
  function playRound(surface: 'web' | 'bot', answer: (state: Active) => string): GrammarAnswerResult {
    let state: GrammarRoundState = h.services.grammar.state(ALICE, surface);
    let last: GrammarAnswerResult | null = null;
    while (state.status === 'active') {
      last = h.services.grammar.answer(ALICE, surface, { itemId: state.current.itemId, answer: answer(state) });
      state = last.state;
    }
    if (last === null) throw new Error('the round had no items');
    return last;
  }

  it('the default variant is the first one (informal); the page lists both and counts the informal items', () => {
    const page = h.services.grammar.topic(ALICE, CLOCK);
    expect(page.variants.map((v) => v.id)).toEqual(['informal', 'official']);
    expect(page.variant).toBe('informal');
    expect(page.reference).toBeNull();
    expect(page.weakExercise).toBe('clock-face');
    expect(page.exercises.map((e) => [e.kind, e.total]).slice(0, 3)).toEqual([['clock-face', 48], ['set-clock', 40], ['register', 36]]);
    const card = h.services.grammar.topics(ALICE).topics.find((t) => t.id === CLOCK)!;
    expect(card.variant).toBe('informal');
    expect(card.progress.answered).toBe(0);
    expect(card.progress.total).toBe(page.exercises.reduce((sum, e) => sum + e.total, 0));
    // a module without variants says null
    expect(h.services.grammar.topic(ALICE, 'modal-verbs')).toMatchObject({ variants: [], variant: null });
  });

  it('setVariant persists per user, for both surfaces; the totals follow the variant', () => {
    const page = h.services.grammar.setVariant(ALICE, CLOCK, 'official');
    expect(page.variant).toBe('official');
    expect(page.exercises.find((e) => e.kind === 'set-clock')!.total).toBe(48);
    expect(h.services.grammar.topic(ALICE, CLOCK).variant).toBe('official');
    expect(h.services.grammar.topic(BOB, CLOCK).variant).toBe('informal');
    // the bot surface reads the same setting
    const round = activeOf(h.services.grammar.start(ALICE, 'bot', { topic: CLOCK, exercise: 'clock-face' }));
    expect(round.variant).toBe('official');
    expect(round.current.itemId).toMatch(/-o$/);
    expect(rowCount(h, 'grammar_settings')).toBe(1);
    h.services.grammar.setVariant(ALICE, CLOCK, 'informal');
    expect(rowCount(h, 'grammar_settings')).toBe(1);
  });

  it('refuses an unknown variant, an unknown topic and a topic without variants', () => {
    expectAppError(() => h.services.grammar.setVariant(ALICE, CLOCK, 'loud'), 'validation');
    expectAppError(() => h.services.grammar.setVariant(ALICE, 'nope', 'official'), 'not_found');
    expectAppError(() => h.services.grammar.setVariant(ALICE, 'emotions', 'official'), 'validation');
    expect(rowCount(h, 'grammar_settings')).toBe(0);
  });

  it('a round keeps the variant it started with; a switch changes the next round only', () => {
    const started = activeOf(h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'clock-face' }));
    expect(started.variant).toBe('informal');
    h.services.grammar.setVariant(ALICE, CLOCK, 'official');
    const still = activeOf(h.services.grammar.state(ALICE, 'web'));
    expect(still.variant).toBe('informal');
    expect(still.current.itemId).toBe(started.current.itemId);
    const answered = h.services.grammar.answer(ALICE, 'web', { itemId: started.current.itemId, answer: rightOf(started) });
    expect(activeOf(answered.state).current.itemId).toMatch(/-i$/);
    const next = activeOf(h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'clock-face' }));
    expect(next.variant).toBe('official');
    expect(next.current.itemId).toMatch(/-o$/);
  });

  it('a retry writes nothing: no attempt, no daily statistics, the same current item, no expected answer', () => {
    const started = activeOf(h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'clock-face' }));
    const result = h.services.grammar.answer(ALICE, 'web', { itemId: started.current.itemId, answer: '11 Uhr 30' });
    expect(result).toMatchObject({
      verdict: 'retry', expected: '', why: 'Напиши словами — цифри тут не рахуються.', revealed: false, detail: null, note: null, otherFormHint: null,
    });
    expect(JSON.stringify(result)).not.toContain(rightOf(started));
    expect(rowCount(h, 'grammar_attempts')).toBe(0);
    expect(rowCount(h, 'daily_stats')).toBe(0);
    expect(activeOf(result.state)).toEqual(started);
    expect(activeOf(h.services.grammar.state(ALICE, 'web'))).toEqual(started);
    // the item is still the current one: the next answer is judged
    const judged = h.services.grammar.answer(ALICE, 'web', { itemId: started.current.itemId, answer: rightOf(started) });
    expect(judged.verdict).toBe('correct');
    expect(rowCount(h, 'grammar_attempts')).toBe(1);
  });

  it('records the first attempts with the pattern form keys; the verdict carries both phrasings of the time', () => {
    const started = activeOf(h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'clock-face' }));
    const item = getGrammarItem(started.current.itemId)!;
    const wrong = h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: 'zzz' });
    expect(wrong.verdict).toBe('wrong');
    expect(wrong.expected).toBe(item.answer);
    expect(wrong.detail!.time).toMatchObject({ variant: 'informal', official: expect.stringContaining('Uhr'), typed: null });
    expect(wrong.detail!.time!.informal).toBe(item.answer);
    const attempt = h.db.prepare('SELECT exercise, form_key, verdict FROM grammar_attempts').get();
    expect(attempt).toEqual({ exercise: 'clock-face', form_key: item.formKey, verdict: 'wrong' });
    expect(item.formKey).toMatch(/^i:[a-z-]+:0$/);
  });

  it('a trap names the mistake in the hint line', () => {
    h.services.grammar.setVariant(ALICE, CLOCK, 'official');
    let state: GrammarRoundState = h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'clock-face' });
    // find an item with a trap and type it
    const item = getGrammarItem(activeOf(state).current.itemId)!;
    const trap = item.traps!.find((t) => t.accept !== true)!;
    const result = h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: trap.text });
    expect(result).toMatchObject({ verdict: 'wrong', otherFormHint: trap.why });
    state = result.state;
    expect(state.status).toBe('active');
  });

  it('weak forms are those of the current variant; «Повторити слабкі» drills them in «Годинник»', () => {
    h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'clock-face' });
    playRound('web', () => 'zzz');
    h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'clock-face' });
    playRound('web', () => 'zzz');
    const informal = h.services.grammar.topic(ALICE, CLOCK);
    expect(informal.weak.length).toBeGreaterThan(0);
    for (const w of informal.weak) {
      expect(w.verb).toMatch(/^i:/);
      expect(w.pronoun).toBe('');
      expect(w.label).not.toContain(':');
    }
    const weak = activeOf(h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'clock-face', mode: 'weak' }));
    const weakKeys = new Set(informal.weak.map((w) => w.formKey));
    expect(weakKeys.has(getGrammarItem(weak.current.itemId)!.formKey)).toBe(true);
    h.services.grammar.stop(ALICE, 'web');
    // the official variant has none of these
    expect(h.services.grammar.setVariant(ALICE, CLOCK, 'official').weak).toEqual([]);
    expect(h.services.grammar.topics(ALICE).topics.find((t) => t.id === CLOCK)!.weak).toEqual([]);
    expect(h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'clock-face', mode: 'weak' }).status).toBe('idle');
  });

  it('set-clock: the answer is typed in digits; the verdict carries the learner\'s time for the ghost hands', () => {
    const started = activeOf(h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'set-clock' }));
    expect(started.current).toMatchObject({ exercise: 'set-clock', answerLang: 'time' });
    expect(started.current).not.toHaveProperty('h');
    const item = getGrammarItem(started.current.itemId)!;
    if (item.exercise !== 'set-clock') throw new Error('expected a set-clock item');
    const typedH = (item.h + 3) % 12;
    const result = h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: `${typedH}:00` });
    expect(result.verdict).toBe('wrong');
    expect(result.detail!.time).toMatchObject({ h: item.h, m: item.m, typed: { h: typedH, m: 0 } });
    expect(result.otherFormHint).toMatch(/^\d{2}:00 — це «/);
    // words instead of digits: a retry
    const next = activeOf(result.state);
    expect(h.services.grammar.answer(ALICE, 'web', { itemId: next.current.itemId, answer: 'halb acht' }).verdict).toBe('retry');
  });

  it('timetable and dialogue prompts carry their document and lines; the verdict their row and decisive line', () => {
    h.services.grammar.setVariant(ALICE, CLOCK, 'official');
    const table = activeOf(h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'timetable' }));
    if (table.current.exercise !== 'timetable') throw new Error('expected a timetable prompt');
    expect(table.current.doc.rows.length).toBeGreaterThan(0);
    expect(table.current.gap).toContain('___');
    const item = getGrammarItem(table.current.itemId)!;
    const tableResult = h.services.grammar.answer(ALICE, 'web', { itemId: item.id, answer: item.answer });
    expect(tableResult).toMatchObject({ verdict: 'correct', detail: { row: item.exercise === 'timetable' ? item.row : -1, decisive: null } });

    const dialogue = activeOf(h.services.grammar.start(ALICE, 'web', { topic: CLOCK, exercise: 'dialogue' }));
    if (dialogue.current.exercise !== 'dialogue') throw new Error('expected a dialogue prompt');
    const d = getGrammarItem(dialogue.current.itemId)!;
    if (d.exercise !== 'dialogue') throw new Error('expected a dialogue item');
    const result = h.services.grammar.reveal(ALICE, 'web', { itemId: d.id });
    expect(result.detail).toMatchObject({ decisive: d.decisive, distractors: [...d.distractors], row: null });
  });
});
