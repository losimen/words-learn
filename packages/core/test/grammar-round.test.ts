// Grammar rounds and weak forms (packages/core/src/grammar/round.ts, weak.ts): pure logic with a seeded rng.
import { describe, expect, it } from 'vitest';
import {
  GRAMMAR_ROUND_SIZE, GRAMMAR_TOPICS, applyRoundAnswer, buildRound, computeWeakForms, getGrammarItem, isRoundFinished, itemHistory, listGrammarItems,
  roundCounters, roundWrongFormKeys, type FormAttempt, type GrammarRound, type ItemAttempt,
} from '../src/index';

const topic = GRAMMAR_TOPICS[0]!;
const seeded = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x80000000;
};
const fixed = (x: number) => () => x;
const none = new Set<string>();

function build(over: Partial<Parameters<typeof buildRound>[0]> = {}): GrammarRound {
  return buildRound({ topic, exercise: 'forms', mode: 'continue', weakFormKeys: [], seenItemIds: none, recentTableVerbs: [], rng: seeded(7), ...over });
}

describe('buildRound', () => {
  it('builds 20 distinct items of an exercise', () => {
    const round = build({ exercise: 'sentences' });
    expect(round.queue).toHaveLength(GRAMMAR_ROUND_SIZE);
    expect(new Set(round.queue).size).toBe(GRAMMAR_ROUND_SIZE);
    expect(round.total).toBe(GRAMMAR_ROUND_SIZE);
    for (const id of round.queue) expect(getGrammarItem(id)!.exercise).toBe('sentences');
  });

  it('builds a table round of the 7 cells of one verb', () => {
    const round = build({ exercise: 'table' });
    expect(round.queue).toHaveLength(7);
    const verbs = new Set(round.queue.map((id) => getGrammarItem(id)!.verb));
    expect(verbs.size).toBe(1);
    expect(round.queue.map((id) => getGrammarItem(id)!.p)).toStrictEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('a weak table verb is chosen first among the verbs with unseen cells', () => {
    const table = build({ exercise: 'table', weakFormKeys: ['müssen:1'] });
    expect(new Set(table.queue.map((id) => getGrammarItem(id)!.verb))).toStrictEqual(new Set(['müssen']));
  });

  it('prefers unseen items over seen ones', () => {
    const pool = listGrammarItems(topic, 'forms');
    const seen = new Set(pool.slice(0, 29).map((i) => i.id));
    const round = build({ seenItemIds: seen });
    expect(round.queue.every((id) => !seen.has(id))).toBe(true);
  });

  it('weak takes only items of weak forms and is empty when nothing is weak', () => {
    const round = build({ mode: 'weak', weakFormKeys: ['dürfen:4', 'müssen:1'] });
    expect(round.queue.sort()).toStrictEqual(['mv-f-2-1', 'mv-f-4-4'].sort());
    expect(round.mode).toBe('weak');
    expect(build({ mode: 'weak', exercise: 'table', weakFormKeys: [] }).queue).toStrictEqual([]);
    expect(build({ mode: 'weak', exercise: 'table', weakFormKeys: ['müssen:1'] }).queue).toStrictEqual(['mv-t-2-1']);
  });

  it('continue takes every unseen item when there are fewer than a round, and nothing seen', () => {
    const pool = listGrammarItems(topic, 'forms');
    const seen = new Set(pool.slice(0, 42).map((i) => i.id));
    const round = build({ seenItemIds: seen });
    expect(round.queue).toHaveLength(pool.length - 42);
    expect(round.total).toBe(7);
    expect(round.queue.every((id) => !seen.has(id))).toBe(true);
  });

  it('continue takes at most a round of the unseen items', () => {
    const pool = listGrammarItems(topic, 'forms');
    const seen = new Set(pool.slice(0, 5).map((i) => i.id));
    const round = build({ seenItemIds: seen });
    expect(round.queue).toHaveLength(GRAMMAR_ROUND_SIZE);
    expect(round.queue.every((id) => !seen.has(id))).toBe(true);
  });

  it('continue with every item seen takes the least recently answered items first', () => {
    const pool = listGrammarItems(topic, 'forms');
    const seen = new Set(pool.map((i) => i.id));
    // item k was last asked at time k: the 20 oldest are the first 20 of the pool
    const lastAskedAt = new Map(pool.map((i, k) => [i.id, k + 1] as const));
    const round = build({ seenItemIds: seen, lastAskedAt });
    expect([...round.queue].sort()).toStrictEqual(pool.slice(0, GRAMMAR_ROUND_SIZE).map((i) => i.id).sort());
  });

  it('mistakes takes the items of this exercise whose last answer was wrong, at most a round', () => {
    const pool = listGrammarItems(topic, 'forms');
    const wrongItemIds = new Set([pool[0]!.id, pool[3]!.id, getGrammarItem('mv-s-000')!.id]);
    const round = build({ mode: 'mistakes', seenItemIds: new Set(pool.map((i) => i.id)), wrongItemIds });
    expect([...round.queue].sort()).toStrictEqual([pool[0]!.id, pool[3]!.id].sort());
    expect(round.mode).toBe('mistakes');
    const many = new Set(pool.map((i) => i.id));
    expect(build({ mode: 'mistakes', wrongItemIds: many }).queue).toHaveLength(GRAMMAR_ROUND_SIZE);
    expect(build({ mode: 'mistakes', wrongItemIds: none }).queue).toStrictEqual([]);
  });

  it('mistakes of the table is the wrong cells of one verb, the verb with most of them first', () => {
    const cells = listGrammarItems(topic, 'table');
    const cellOf = (verb: string, p: number) => cells.find((c) => c.verb === verb && c.p === p)!.id;
    const wrongItemIds = new Set([cellOf('müssen', 1), cellOf('müssen', 4), cellOf('können', 0)]);
    const round = build({ mode: 'mistakes', exercise: 'table', wrongItemIds, seenItemIds: new Set(cells.map((c) => c.id)) });
    expect(round.queue.sort()).toStrictEqual([cellOf('müssen', 1), cellOf('müssen', 4)].sort());
    expect(build({ mode: 'mistakes', exercise: 'table', wrongItemIds: none }).queue).toStrictEqual([]);
  });
});

describe('applyRoundAnswer: re-queue and first-attempt rules', () => {
  const start = (): GrammarRound => build({ exercise: 'forms' });

  it('a correct answer removes the current item and counts once', () => {
    const r0 = start();
    const id = r0.queue[0]!;
    const result = applyRoundAnswer(r0, id, true, fixed(0));
    expect(result.ok && result.firstAttempt).toBe(true);
    if (!result.ok) throw new Error('not ok');
    expect(result.round.queue).toHaveLength(19);
    expect(result.round.queue).not.toContain(id);
    expect(roundCounters(result.round)).toStrictEqual({ total: 20, answered: 1, correct: 1, wrong: 0 });
  });

  it('a wrong answer re-queues the item 3..5 positions later (rng decides)', () => {
    const r0 = start();
    const id = r0.queue[0]!;
    const lo = applyRoundAnswer(r0, id, false, fixed(0));
    const hi = applyRoundAnswer(r0, id, false, fixed(0.999));
    if (!lo.ok || !hi.ok) throw new Error('not ok');
    expect(lo.round.queue.indexOf(id)).toBe(3);
    expect(hi.round.queue.indexOf(id)).toBe(5);
    expect(lo.round.queue).toHaveLength(20);
    expect(lo.round.requeues[id]).toBe(1);
    expect(roundCounters(lo.round)).toStrictEqual({ total: 20, answered: 1, correct: 0, wrong: 1 });
  });

  it('a missed table cell goes after the whole row, so the row can be sent in order', () => {
    const round = build({ exercise: 'table', rng: fixed(0) });
    const [first, ...others] = round.queue;
    const res = applyRoundAnswer(round, first!, false, () => 0);
    expect(res.ok && res.round.queue).toEqual([...others, first]);
  });

  it('a re-queue near the end is placed at the end', () => {
    const short: GrammarRound = { ...build({ exercise: 'table' }), queue: ['a', 'b'] };
    const result = applyRoundAnswer({ ...short, firstResults: {}, queue: ['x', 'a', 'b'] }, 'x', false, fixed(0));
    if (!result.ok) throw new Error('not ok');
    expect(result.round.queue).toStrictEqual(['a', 'b', 'x']);
  });

  it('allows at most two re-queues per item, and retries do not count again', () => {
    let round = start();
    const id = round.queue[0]!;
    const first = applyRoundAnswer(round, id, false, fixed(0));
    if (!first.ok) throw new Error('not ok');
    round = first.round;
    // the 2nd and the 3rd wrong answers: the 2nd re-queues, the 3rd drops the item
    for (let i = 0; i < 2; i++) {
      while (round.queue[0] !== id) round = { ...round, queue: [...round.queue.slice(1), round.queue[0]!] };
      const step = applyRoundAnswer(round, id, false, fixed(0));
      if (!step.ok) throw new Error('not ok');
      expect(step.firstAttempt).toBe(false);
      round = step.round;
    }
    expect(round.queue).not.toContain(id);
    expect(round.requeues[id]).toBe(2);
    expect(round.firstResults[id]).toBe(false);
  });

  it('only the current item can be answered', () => {
    const r0 = start();
    expect(applyRoundAnswer(r0, r0.queue[1]!, true, fixed(0))).toStrictEqual({ ok: false });
  });

  it('the round is finished when the queue is empty and the counters then cover every item', () => {
    let round = build({ exercise: 'table' });
    while (!isRoundFinished(round)) {
      const step = applyRoundAnswer(round, round.queue[0]!, round.queue.length % 2 === 0, fixed(0.5));
      if (!step.ok) throw new Error('not ok');
      round = step.round;
    }
    expect(roundCounters(round).answered).toBe(7);
    // table cells have distinct form keys, so the wrong form keys are exactly the wrong first answers
    const keys = roundWrongFormKeys(round, new Map(topic.items.map((i) => [i.id, i])));
    expect(keys).toHaveLength(roundCounters(round).wrong);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('computeWeakForms', () => {
  const a = (formKey: string, wrong: boolean, askedAt: number): FormAttempt => ({ formKey, wrong, askedAt });

  it('one attempt is never weak', () => {
    expect(computeWeakForms([a('dürfen:4', true, 1)])).toStrictEqual([]);
  });

  it('two wrong attempts in a row are weak with the last one wrong', () => {
    const [w] = computeWeakForms([a('dürfen:4', true, 1), a('dürfen:4', true, 2)]);
    expect(w).toMatchObject({ formKey: 'dürfen:4', verb: 'dürfen', p: 4, attempts: 2, wrong: 2, windowSize: 2, lastWrong: true });
  });

  it('a wrong share below 1/3 of the window is not weak, but a wrong last attempt is', () => {
    const ten = (lastWrong: boolean, wrongCount: number): FormAttempt[] =>
      Array.from({ length: 10 }, (_, i) => a('müssen:1', i < wrongCount || (i === 9 && lastWrong), i));
    expect(computeWeakForms(ten(false, 3))).toStrictEqual([]);
    expect(computeWeakForms(ten(false, 4))).toHaveLength(1);
    expect(computeWeakForms(ten(true, 0))).toHaveLength(1);
  });

  it('looks only at the last 10 attempts', () => {
    const attempts = [...Array.from({ length: 5 }, (_, i) => a('sollen:0', true, i)), ...Array.from({ length: 10 }, (_, i) => a('sollen:0', false, 10 + i))];
    expect(computeWeakForms(attempts)).toStrictEqual([]);
  });

  it('sorts the weakest first, by the wrong share and then the key', () => {
    const attempts = [
      a('dürfen:4', true, 1), a('dürfen:4', true, 2),
      a('müssen:1', true, 1), a('müssen:1', false, 2), a('müssen:1', true, 3),
      a('mögen:0', true, 1), a('mögen:0', true, 2),
    ];
    const keys = computeWeakForms(attempts).map((w) => w.formKey);
    expect(keys).toStrictEqual(['dürfen:4', 'mögen:0', 'müssen:1']);
  });

  it('sorts attempts by time before counting', () => {
    const [w] = computeWeakForms([a('dürfen:4', false, 3), a('dürfen:4', true, 1), a('dürfen:4', true, 2)]);
    expect(w!.lastWrong).toBe(false);
    expect(w!.wrong).toBe(2);
  });
});

/** The table verb of a round (all of its cells share it). */
function verbOf(round: GrammarRound): string {
  return getGrammarItem(round.queue[0]!)!.verb;
}

/**
 * Plays a table round like the server does: each first attempt goes through applyRoundAnswer; `wrong` decides the first
 * attempt, the re-asks of a missed cell are right. Returns the first attempts in answer order.
 */
function playTable(round: GrammarRound, wrong: (itemId: string) => boolean, rng: () => number): { round: GrammarRound; firsts: { id: string; correct: boolean }[] } {
  const firsts: { id: string; correct: boolean }[] = [];
  let r = round;
  for (let guard = 0; guard < 100 && !isRoundFinished(r); guard++) {
    const id = r.queue[0]!;
    const firstAttempt = !(id in r.firstResults);
    const correct = firstAttempt ? !wrong(id) : true;
    if (firstAttempt) firsts.push({ id, correct });
    const step = applyRoundAnswer(r, id, correct, rng);
    if (!step.ok) throw new Error('not ok');
    r = step.round;
  }
  return { round: r, firsts };
}

/**
 * Many table rounds in a row, the way the server feeds buildRound: seen items, weak forms and recent table verbs come
 * from the answers so far. The wrong cells of round r are the pronouns with p % 3 === r % 3 (mixed wrong answers).
 */
function runTableRounds(t: (typeof GRAMMAR_TOPICS)[number], count: number, rngSeed: number, history: readonly FormAttempt[] = []) {
  const rng = seeded(rngSeed);
  const attempts: FormAttempt[] = [...history];
  const seen = new Set<string>();
  const recent: string[] = [];
  const verbs: string[] = [];
  let clock = history.length;
  for (let r = 0; r < count; r++) {
    const weak = computeWeakForms(attempts).map((w) => w.formKey);
    const round = buildRound({
      topic: t, exercise: 'table', mode: 'continue', weakFormKeys: weak, seenItemIds: seen, recentTableVerbs: recent, rng,
    });
    if (round.queue.length === 0) {
      verbs.push('');
      continue;
    }
    const verb = verbOf(round);
    verbs.push(verb);
    const played = playTable(round, (id) => getGrammarItem(id)!.p % 3 === r % 3, rng);
    for (const { id, correct } of played.firsts) {
      const item = getGrammarItem(id)!;
      attempts.push({ formKey: item.formKey, wrong: !correct, askedAt: clock++ });
      seen.add(id);
    }
    if (recent[recent.length - 1] !== verb) recent.push(verb);
  }
  return { verbs, attempts, seen };
}

describe('buildRound: table verb selection (no lock on one verb)', () => {
  const modal = GRAMMAR_TOPICS[0]!;
  const haben = GRAMMAR_TOPICS[1]!;
  const modalVerbs = [...new Set(listGrammarItems(modal, 'table').map((c) => c.verb))];
  const cellOf = (verb: string, p: number) => listGrammarItems(modal, 'table').find((c) => c.verb === verb && c.p === p)!.id;

  it('a weak können form does not give können again when it was the previous table round', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const round = build({ exercise: 'table', weakFormKeys: ['können:1'], recentTableVerbs: ['können'], rng: seeded(seed) });
      expect(verbOf(round)).not.toBe('können');
    }
  });

  it('a weak können form with every cell of können seen still does not repeat können', () => {
    const seen = new Set(listGrammarItems(modal, 'table').filter((c) => c.verb === 'können').map((c) => c.id));
    for (let seed = 1; seed <= 20; seed++) {
      const round = build({ exercise: 'table', weakFormKeys: ['können:1'], seenItemIds: seen, recentTableVerbs: ['können'], rng: seeded(seed) });
      expect(verbOf(round)).not.toBe('können');
    }
  });

  it('after können with a wrong cell the next round is another verb', () => {
    const first = build({ exercise: 'table', weakFormKeys: ['können:1'], recentTableVerbs: [], rng: seeded(3) });
    expect(verbOf(first)).toBe('können');
    const played = playTable(first, (id) => getGrammarItem(id)!.p === 1, seeded(9));
    expect(played.round.queue).toHaveLength(0);
    const next = build({ exercise: 'table', weakFormKeys: ['können:1'], seenItemIds: new Set(played.firsts.map((f) => f.id)), recentTableVerbs: [verbOf(first)] });
    expect(verbOf(next)).not.toBe(verbOf(first));
  });

  // the user once typed können:1 wrong twice: the form is weak for the whole progression
  const weakKonnen: FormAttempt[] = [
    { formKey: 'können:1', wrong: true, askedAt: 1 },
    { formKey: 'können:1', wrong: true, askedAt: 2 },
  ];

  it('progression covers all 7 verbs in 7 consecutive rounds with mixed wrong answers, with weak können', () => {
    const { verbs, attempts } = runTableRounds(modal, 7, 11, weakKonnen);
    expect(new Set(verbs).size).toBe(7);
    expect(verbs.slice().sort()).toStrictEqual(modalVerbs.slice().sort());
    // können:1 is still weak at the end of the progression: the verb choice did not depend on it being cleared
    expect(computeWeakForms(attempts).map((w) => w.formKey)).toContain('können:1');
  });

  it('progression keeps covering all verbs across several seeds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { verbs } = runTableRounds(modal, 7, seed * 101, weakKonnen);
      expect(new Set(verbs).size, `seed ${seed}`).toBe(7);
    }
  });

  it('no two consecutive table rounds share a verb, also after every cell is seen (14 rounds)', () => {
    const { verbs, seen } = runTableRounds(modal, 14, 5);
    expect(seen.size).toBe(49);
    for (let i = 1; i < verbs.length; i++) expect(verbs[i], `round ${i}`).not.toBe(verbs[i - 1]);
  });

  it('haben-sein has two verbs and the table alternates between them', () => {
    const habenVerbs = [...new Set(listGrammarItems(haben, 'table').map((c) => c.verb))];
    expect(habenVerbs.sort()).toStrictEqual(['haben', 'sein']);
    const { verbs } = runTableRounds(haben, 6, 21);
    for (let i = 1; i < verbs.length; i++) expect(verbs[i]).not.toBe(verbs[i - 1]);
    expect(new Set(verbs.slice(0, 2)).size).toBe(2);
  });

  it('haben-sein alternates with a weak form of each verb and with the previous verb recorded', () => {
    let previous = 'haben';
    for (let seed = 1; seed <= 10; seed++) {
      const round = build({ topic: haben, exercise: 'table', weakFormKeys: ['haben:1', 'sein:2'], recentTableVerbs: [previous], rng: seeded(seed) });
      expect(verbOf(round)).not.toBe(previous);
      previous = verbOf(round);
    }
  });

  it('weak rotates: the weakest verb that is not the previous round', () => {
    // weakest first: können:1 is the weakest, müssen:2 next; the previous round was können
    const round = build({ exercise: 'table', mode: 'weak', weakFormKeys: ['können:1', 'müssen:2'], recentTableVerbs: ['können'] });
    expect(round.queue).toStrictEqual([cellOf('müssen', 2)]);
  });

  it('weak takes the weakest verb when the previous round was another verb', () => {
    const round = build({ exercise: 'table', mode: 'weak', weakFormKeys: ['können:1', 'müssen:2'], recentTableVerbs: ['müssen'] });
    expect(round.queue).toStrictEqual([cellOf('können', 1)]);
  });

  it('weak stays on the only verb with weak forms, and is empty when there is none', () => {
    expect(build({ exercise: 'table', mode: 'weak', weakFormKeys: ['müssen:1'], recentTableVerbs: ['müssen'] }).queue).toStrictEqual([cellOf('müssen', 1)]);
    expect(build({ exercise: 'table', mode: 'weak', weakFormKeys: [], recentTableVerbs: ['müssen'] }).queue).toStrictEqual([]);
  });

  it('weak lists only the weak cells of the verb', () => {
    const round = build({ exercise: 'table', mode: 'weak', weakFormKeys: ['müssen:1', 'müssen:4'], recentTableVerbs: [] });
    expect(round.queue.sort()).toStrictEqual([cellOf('müssen', 1), cellOf('müssen', 4)].sort());
  });
});

describe('itemHistory', () => {
  const at = (itemId: string, wrong: boolean, askedAt: number): ItemAttempt => ({ itemId, wrong, askedAt });

  it('the last answer decides: wrong until a later right answer', () => {
    const h = itemHistory([at('a', true, 1), at('b', true, 2), at('a', false, 3), at('b', true, 4)]);
    expect([...h.wrongItemIds]).toStrictEqual(['b']);
    expect(h.lastAskedAt.get('a')).toBe(3);
    expect(h.lastAskedAt.get('b')).toBe(4);
  });

  it('reads the attempts in time order, whatever their input order', () => {
    const h = itemHistory([at('a', false, 3), at('a', true, 1)]);
    expect(h.wrongItemIds.has('a')).toBe(false);
  });
});
