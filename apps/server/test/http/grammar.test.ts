// /api/modules* over HTTP: auth, validation, the error codes, the contract of every 2xx answer (checked by createTestApp)
// and the isolation between users (the rounds, progress and statistics of one user never reach another one).
import {
  GRAMMAR_TOPICS,
  MODAL_VERBS,
  formOf,
  getGrammarItem,
  listGrammarItems,
  GrammarAnswerResultSchema,
  GrammarPromptSchema,
  GrammarRoundStateSchema,
  GrammarStopResultSchema,
  GrammarTopicDetailSchema,
  GrammarTopicsResponseSchema,
  StatsSchema,
  type ContrastItem,
  type GrammarExerciseKind,
  type GrammarRoundState,
} from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, fail, login, ok, type Login, type Res, type TestApp } from './support';

let t: TestApp;
let alice: Login;
let bob: Login;

beforeEach(async () => {
  t = await createTestApp();
  alice = login(t.h, 7);
  bob = login(t.h, 8);
});
afterEach(() => t.close());

function call(method: 'GET' | 'POST', url: string, payload?: unknown, who: Login = alice): Promise<Res> {
  return t.app.inject({ method, url, headers: who.headers, ...(payload === undefined ? {} : { payload: payload as object }) });
}

async function startRound(exercise: 'sentences' | 'forms' = 'sentences', who: Login = alice, topic = 'modal-verbs'): Promise<GrammarRoundState> {
  return ok(await call('POST', '/api/modules/start', { topic, exercise }, who), GrammarRoundStateSchema);
}

async function state(who: Login = alice): Promise<GrammarRoundState> {
  return ok(await call('GET', '/api/modules/state', undefined, who), GrammarRoundStateSchema);
}

function currentOf(s: GrammarRoundState): string {
  if (s.status !== 'active') throw new Error(`expected an active round, got ${s.status}`);
  return s.current.itemId;
}

/** The expected form of an item, from the content of its own topic (the API never sends it). */
function expectedOf(itemId: string): string {
  const item = getGrammarItem(itemId)!;
  const topic = GRAMMAR_TOPICS.find((t) => t.items.some((i) => i.id === itemId))!;
  return formOf(topic.verbs, item.verb, item.p);
}

describe('grammar modules over HTTP', () => {
  it('every endpoint needs a session: 401 without a bearer token', async () => {
    const plain = { headers: {} };
    const requests: Array<['GET' | 'POST', string]> = [
      ['GET', '/api/modules'],
      ['GET', '/api/modules/modal-verbs'],
      ['GET', '/api/modules/state'],
      ['POST', '/api/modules/start'],
      ['POST', '/api/modules/answer'],
      ['POST', '/api/modules/reveal'],
      ['POST', '/api/modules/stop'],
    ];
    for (const [method, url] of requests) {
      const res = await t.app.inject({ method, url, ...plain, payload: {} });
      fail(res, 401, 'unauthorized');
    }
  });

  it('GET /api/modules lists the module with its progress and no weak forms', async () => {
    const body = ok(await call('GET', '/api/modules'), GrammarTopicsResponseSchema);
    expect(body.topics[0]).toMatchObject({ id: 'modal-verbs', number: 1, weak: [] });
    expect(body.topics[0]!.progress.answered).toBe(0);
  });

  it('GET /api/modules/:topic is the topic page; an unknown topic is 404', async () => {
    const detail = ok(await call('GET', '/api/modules/modal-verbs'), GrammarTopicDetailSchema);
    expect(detail.exercises.map((e) => e.kind)).toEqual(['sentences', 'context', 'table', 'forms']);
    fail(await call('GET', '/api/modules/nope'), 404, 'not_found');
  });

  it('starts a round, answers it right and wrong, reveals, and stops with a summary', async () => {
    const started = await startRound();
    expect(started).toMatchObject({ status: 'active', exercise: 'sentences', progress: { total: 20, answered: 0 } });
    const first = currentOf(started);

    const right = ok(await call('POST', '/api/modules/answer', { itemId: first, answer: expectedOf(first) }), GrammarAnswerResultSchema);
    expect(right).toMatchObject({ itemId: first, verdict: 'correct', revealed: false, expected: expectedOf(first) });

    const second = currentOf(right.state);
    const wrong = ok(await call('POST', '/api/modules/answer', { itemId: second, answer: 'zzzz' }), GrammarAnswerResultSchema);
    expect(wrong.verdict).toBe('wrong');
    expect(activeCounters(wrong.state)).toEqual({ total: 20, answered: 2, correct: 1, wrong: 1 });

    const third = currentOf(wrong.state);
    const revealed = ok(await call('POST', '/api/modules/reveal', { itemId: third }), GrammarAnswerResultSchema);
    expect(revealed).toMatchObject({ verdict: 'wrong', revealed: true });

    const stopped = ok(await call('POST', '/api/modules/stop'), GrammarStopResultSchema);
    expect(stopped).toMatchObject({ stopped: true, summary: { answered: 3, correct: 1, wrong: 2 }, state: { status: 'idle' } });
    expect(ok(await call('POST', '/api/modules/stop'), GrammarStopResultSchema)).toEqual({
      stopped: false,
      summary: null,
      state: { status: 'idle' },
    });
  });

  it('the form exercise carries the other-form hint on a wrong answer', async () => {
    const started = await startRound('forms');
    const itemId = currentOf(started);
    const item = getGrammarItem(itemId)!;
    const other = [0, 1, 2, 3, 4, 5, 6].find((q) => q !== item.p && formOf(MODAL_VERBS, item.verb, q) !== formOf(MODAL_VERBS, item.verb, item.p))!;
    const result = ok(await call('POST', '/api/modules/answer', { itemId, answer: formOf(MODAL_VERBS, item.verb, other) }), GrammarAnswerResultSchema);
    expect(result.otherFormHint).toMatch(/^Це форма для /);
  });

  it('the stats show the grammar totals after answers, and the words allTime stays at zero', async () => {
    const first = currentOf(await startRound());
    ok(await call('POST', '/api/modules/answer', { itemId: first, answer: expectedOf(first) }), GrammarAnswerResultSchema);
    const stats = ok(await call('GET', '/api/stats'), StatsSchema);
    expect(stats.grammar).toEqual({ answers: 1, accuracy: 100 });
    expect(stats.allTime.answers).toBe(0);
    expect(stats.today.answers).toBe(1);
  });

  describe('validation and errors', () => {
    it('a bad body is 400 validation', async () => {
      fail(await call('POST', '/api/modules/start', { topic: 'modal-verbs', exercise: 'bogus' }), 400, 'validation');
      fail(await call('POST', '/api/modules/start', { exercise: 'sentences' }), 400, 'validation');
      fail(await call('POST', '/api/modules/answer', { itemId: 'mv-s-000' }), 400, 'validation');
      fail(await call('POST', '/api/modules/reveal', {}), 400, 'validation');
    });

    it('an unknown topic to start is 404', async () => {
      fail(await call('POST', '/api/modules/start', { topic: 'nope', exercise: 'sentences' }), 404, 'not_found');
    });

    it('an answer without a round is 409 no_session; an answer to another item is 409 stale_question', async () => {
      fail(await call('POST', '/api/modules/answer', { itemId: 'mv-s-000', answer: 'x' }), 409, 'no_session');
      const started = await startRound();
      const other = currentOf(started) === 'mv-s-001' ? 'mv-s-002' : 'mv-s-001';
      fail(await call('POST', '/api/modules/answer', { itemId: other, answer: 'x' }), 409, 'stale_question');
    });

    it('the weak-only round without weak forms answers idle', async () => {
      const body = ok(await call('POST', '/api/modules/start', { topic: 'modal-verbs', exercise: 'forms', mode: 'weak' }), GrammarRoundStateSchema);
      expect(body).toEqual({ status: 'idle' });
    });
  });

  describe('isolation between users', () => {
    it('Bob sees none of Alice\'s progress, round or statistics', async () => {
      const first = currentOf(await startRound());
      ok(await call('POST', '/api/modules/answer', { itemId: first, answer: expectedOf(first) }), GrammarAnswerResultSchema);
      ok(await call('POST', '/api/modules/reveal', { itemId: currentOf(await state()) }), GrammarAnswerResultSchema);

      expect(await state(bob)).toEqual({ status: 'idle' });
      const topics = ok(await call('GET', '/api/modules', undefined, bob), GrammarTopicsResponseSchema);
      expect(topics.topics[0]).toMatchObject({ progress: { answered: 0 }, weak: [] });
      const detail = ok(await call('GET', '/api/modules/modal-verbs', undefined, bob), GrammarTopicDetailSchema);
      expect(detail.exercises.every((e) => e.answered === 0)).toBe(true);
      expect(detail.weak).toEqual([]);
      const bobStats = ok(await call('GET', '/api/stats', undefined, bob), StatsSchema);
      expect(bobStats.today.answers).toBe(0);
      expect(bobStats).not.toHaveProperty('grammar');
    });

    it('Bob cannot answer, reveal or stop Alice\'s round: her item is refused and her round stays as it was', async () => {
      const before = await startRound();
      const itemId = currentOf(before);
      await startRound('forms', bob); // Bob's own round has other items

      fail(await call('POST', '/api/modules/answer', { itemId, answer: expectedOf(itemId) }, bob), 409, 'stale_question');
      fail(await call('POST', '/api/modules/reveal', { itemId }, bob), 409, 'stale_question');
      expect(ok(await call('POST', '/api/modules/stop', undefined, bob), GrammarStopResultSchema).stopped).toBe(true);

      expect(await state()).toEqual(before);
      expect(currentOf(await state())).toBe(itemId);
    });

    it('Bob without a round gets no_session for Alice\'s item, and Alice\'s answer is still hers', async () => {
      const itemId = currentOf(await startRound());
      fail(await call('POST', '/api/modules/answer', { itemId, answer: expectedOf(itemId) }, bob), 409, 'no_session');
      const aliceStats = ok(await call('GET', '/api/stats'), StatsSchema);
      expect(aliceStats.today.answers).toBe(0);
      expect(currentOf(await state())).toBe(itemId);
    });
  });
});

describe('continue and mistakes over HTTP', () => {
  const FORMS = listGrammarItems(GRAMMAR_TOPICS[0]!, 'forms');

  /** One first attempt of an item, as the web wrote it (the rounds of the test are later than these). */
  function seed(itemId: string, wrong: boolean, order: number): void {
    const item = getGrammarItem(itemId)!;
    t.h.db
      .prepare(
        `INSERT INTO grammar_attempts (user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at)
         VALUES (?, 'web', 'modal-verbs', ?, ?, ?, ?, 0, ?)`,
      )
      .run(alice.userId, item.exercise, itemId, item.formKey, wrong ? 'wrong' : 'correct', t.h.clock.now() - 1_000_000 + order);
  }

  async function exerciseOf(kind: 'forms' | 'sentences') {
    const detail = ok(await call('GET', '/api/modules/modal-verbs'), GrammarTopicDetailSchema);
    return detail.exercises.find((e) => e.kind === kind)!;
  }

  it('42 of 49 forms answered: «Зробити вправу» is a round of the 7 unseen; after it the page shows 49 of 49, done', async () => {
    FORMS.slice(0, 42).forEach((item, i) => seed(item.id, false, i));
    expect(await exerciseOf('forms')).toMatchObject({ answered: 42, total: 49, done: false, mistakes: 0 });

    const started = ok(await call('POST', '/api/modules/start', { topic: 'modal-verbs', exercise: 'forms', mode: 'continue' }), GrammarRoundStateSchema);
    expect(started).toMatchObject({ status: 'active', mode: 'continue', progress: { total: 7, answered: 0 } });

    let current: GrammarRoundState = started;
    while (current.status === 'active') {
      const id = current.current.itemId;
      const answer = expectedOf(id);
      current = ok(await call('POST', '/api/modules/answer', { itemId: id, answer }), GrammarAnswerResultSchema).state;
    }
    expect(current.status).toBe('finished');
    expect(await exerciseOf('forms')).toMatchObject({ answered: 49, total: 49, done: true });
  });

  it('«Продовжити» reads the open round; starting again replaces it and keeps the answers', async () => {
    const started = await startRound('forms');
    const answered = ok(await call('POST', '/api/modules/answer', { itemId: currentOf(started), answer: expectedOf(currentOf(started)) }), GrammarAnswerResultSchema);
    expect(await state()).toEqual(answered.state);

    const again = ok(await call('POST', '/api/modules/start', { topic: 'modal-verbs', exercise: 'forms', mode: 'continue' }), GrammarRoundStateSchema);
    expect(again).toMatchObject({ status: 'active', progress: { answered: 0, total: 20 } });
    expect((await exerciseOf('forms')).answered).toBe(1);
  });

  it('«Повторити помилки (N)»: the count is the wrong items of the exercise; the mistakes round asks only them', async () => {
    seed(FORMS[0]!.id, true, 0);
    seed(FORMS[1]!.id, true, 1);
    seed('mv-s-000', true, 2);
    expect(await exerciseOf('forms')).toMatchObject({ mistakes: 2 });

    const started = ok(await call('POST', '/api/modules/start', { topic: 'modal-verbs', exercise: 'forms', mode: 'mistakes' }), GrammarRoundStateSchema);
    expect(started).toMatchObject({ status: 'active', mode: 'mistakes', progress: { total: 2 } });
    const first = ok(await call('POST', '/api/modules/answer', { itemId: currentOf(started), answer: expectedOf(currentOf(started)) }), GrammarAnswerResultSchema);
    expect(first.formTranslation).toMatch(/ — /);
    expect(await exerciseOf('forms')).toMatchObject({ mistakes: 1 });
  });

  it('a mistakes round with nothing wrong answers idle', async () => {
    const body = ok(await call('POST', '/api/modules/start', { topic: 'modal-verbs', exercise: 'forms', mode: 'mistakes' }), GrammarRoundStateSchema);
    expect(body).toEqual({ status: 'idle' });
  });
});

describe('module 2 (haben-sein) over HTTP', () => {
  const HS = 'haben-sein';

  it('GET /api/modules lists the modules in order, with their numbers', async () => {
    const body = ok(await call('GET', '/api/modules'), GrammarTopicsResponseSchema);
    expect(body.topics.map((t) => [t.id, t.number, t.title])).toEqual([
      ['modal-verbs', 1, 'Модальні дієслова'],
      ['haben-sein', 2, 'haben і sein'],
      ['separable-verbs', 3, 'Відокремлювані дієслова'],
      ['emotions', 4, 'Емоції та стани'],
      ['clock', 5, 'Години'],
      ['imperative', 6, 'Імператив'],
      ['prepositions', 7, 'Прийменники'],
      ['comparison', 8, 'Порівняння'],
      ['cases', 9, 'Відмінки'],
      ['two-way', 10, 'Wo чи Wohin?'],
    ]);
  });

  it('GET /api/modules/haben-sein is its topic page: its exercises and the table of haben and sein', async () => {
    const detail = ok(await call('GET', `/api/modules/${HS}`), GrammarTopicDetailSchema);
    expect(detail).toMatchObject({ id: HS, number: 2, subtitle: 'Haben · sein', weak: [], words: { total: 35, added: 0, learned: 0 } });
    expect(detail.exercises.map((e) => [e.kind, e.total])).toEqual([['sentences', 84], ['context', 40], ['table', 14], ['forms', 14]]);
    expect(detail.exercises.find((e) => e.kind === 'forms')!.description).toBe('Швидко: du + haben → hast');
    expect(detail.reference!.verbs.map((v) => [v.verb, v.forms[1]])).toEqual([['haben', 'hast'], ['sein', 'bist']]);
    expect(detail.wordGroupLabels).toEqual({ verbs: 'Дієслова', phrases: 'Вирази', words: 'Слова' });
  });

  it.each(['sentences', 'context', 'table', 'forms'] as const)('a %s round over HTTP: right answers to the summary, every item of module 2', async (exercise) => {
    const started = ok(await call('POST', '/api/modules/start', { topic: HS, exercise }), GrammarRoundStateSchema);
    expect(started).toMatchObject({ status: 'active', topic: HS, exercise });
    const total = activeCounters(started) as { total: number };
    let s: GrammarRoundState = started;
    let answers = 0;
    while (s.status === 'active' && answers < 200) {
      const itemId = currentOf(s);
      expect(itemId.startsWith('hs-')).toBe(true);
      const result = ok(await call('POST', '/api/modules/answer', { itemId, answer: expectedOf(itemId) }), GrammarAnswerResultSchema);
      expect(result.verdict).toBe('correct');
      s = result.state;
      answers += 1;
    }
    expect(s).toMatchObject({ status: 'finished', summary: { topic: HS, exercise, total: total.total, correct: total.total, wrong: 0 } });
  });

  it('the other-form hint names the other verb of module 2: «Це форма дієслова sein. Для du — hast.»', async () => {
    const started = await startRound('forms', alice, HS);
    const itemId = currentOf(started);
    const item = getGrammarItem(itemId)!;
    const topic = GRAMMAR_TOPICS[1]!;
    const other = topic.verbs.find((v) => v.inf !== item.verb)!;
    const res = ok(await call('POST', '/api/modules/answer', { itemId, answer: other.forms[item.p]! }), GrammarAnswerResultSchema);
    expect(res.verdict).toBe('wrong');
    expect(res.otherFormHint).toBe(`Це форма дієслова ${other.inf}. Для ${topic.pronounLabels[item.p]} — ${formOf(topic.verbs, item.verb, item.p)}.`);
  });

  it('a round of module 2 leaves module 1 untouched: its progress and weak forms stay at zero', async () => {
    await startRound('forms', alice, HS);
    const modal = ok(await call('GET', '/api/modules'), GrammarTopicsResponseSchema).topics[0]!;
    expect(modal).toMatchObject({ id: 'modal-verbs', weak: [] });
    expect(modal.progress.answered).toBe(0);
  });
});

describe('modules 9 and 10 over HTTP: every item of every exercise', () => {
  const answerAll = async (topicId: string, kind: GrammarExerciseKind): Promise<void> => {
    const items = listGrammarItems(GRAMMAR_TOPICS.find((topic) => topic.id === topicId)!, kind);
    const answered = new Set<string>();
    while (answered.size < items.length) {
      // every state goes through the schemas of the API, so a prompt that does not fit them fails here
      let state = ok(await call('POST', '/api/modules/start', { topic: topicId, exercise: kind }), GrammarRoundStateSchema);
      while (state.status === 'active') {
        const { itemId } = state.current;
        expect(GrammarPromptSchema.parse(state.current)).toEqual(state.current);
        const result = ok(await call('POST', '/api/modules/answer', { itemId, answer: getGrammarItem(itemId)!.answer }), GrammarAnswerResultSchema);
        expect(result.verdict, itemId).toBe('correct');
        answered.add(itemId);
        state = result.state;
      }
    }
    const detail = ok(await call('GET', `/api/modules/${topicId}`), GrammarTopicDetailSchema);
    expect(detail.exercises.find((exercise) => exercise.kind === kind)).toMatchObject({ total: items.length, answered: items.length, done: true, mistakes: 0 });
  };

  for (const topicId of ['cases', 'two-way']) {
    for (const { kind } of GRAMMAR_TOPICS.find((topic) => topic.id === topicId)!.exercises) {
      it(`${topicId} / ${kind}: can be answered to the end`, () => answerAll(topicId, kind));
    }
  }
});

describe('module 10 (two-way) over HTTP: the card of contrasting lines and the drawing of a place', () => {
  const TW = 'two-way';

  it('a contrast round: the card as lines, the first one current and unanswered; answered, it is done with its answer and question', async () => {
    const started = ok(await call('POST', '/api/modules/start', { topic: TW, exercise: 'contrast' }), GrammarRoundStateSchema);
    if (started.status !== 'active' || started.current.exercise !== 'contrast') throw new Error('expected a contrast round');
    const first = started.current;
    const item = getGrammarItem(first.itemId)!;
    const cells = GRAMMAR_TOPICS.find((t) => t.id === TW)!.items.filter((i): i is ContrastItem => i.exercise === 'contrast' && i.group === item.group);
    expect(cells.length).toBeGreaterThanOrEqual(2);
    expect(first.lines.map((line) => line.itemId)).toEqual(cells.map((cell) => cell.id));
    expect(first.lines[0]).toMatchObject({ itemId: first.itemId, state: 'current', answer: null, label: null });
    expect(first.lines.slice(1).every((line) => line.state === 'pending' && line.answer === null && line.label === null)).toBe(true);
    expect(GrammarPromptSchema.parse(first)).toEqual(first);

    const answer = ok(await call('POST', '/api/modules/answer', { itemId: first.itemId, answer: item.answer }), GrammarAnswerResultSchema);
    expect(answer).toMatchObject({ itemId: first.itemId, verdict: 'correct' });
    if (answer.state.status !== 'active' || answer.state.current.exercise !== 'contrast') throw new Error('expected the next line of the card');
    const next = answer.state.current;
    expect(next.itemId).toBe(cells[1]!.id);
    expect(next.lines[0]).toMatchObject({ itemId: first.itemId, state: 'done', answer: item.answer, label: cells[0]!.label });
    expect(next.lines[1]).toMatchObject({ itemId: next.itemId, state: 'current', answer: null, label: null });
  });

  it('a place round: the drawing, the sentence with its gap and the landmark; the expected answer is never sent', async () => {
    const started = ok(await call('POST', '/api/modules/start', { topic: TW, exercise: 'place' }), GrammarRoundStateSchema);
    if (started.status !== 'active' || started.current.exercise !== 'place') throw new Error('expected a place round');
    const { current } = started;
    expect(current.svg).toMatch(/^<svg /);
    expect(current.de).toContain('___');
    expect(current.noun).not.toBe('');
    expect(JSON.stringify(current)).not.toContain(getGrammarItem(current.itemId)!.answer);
  });
});

function activeCounters(s: GrammarRoundState): unknown {
  return s.status === 'active' ? s.progress : null;
}
