import {
  AcceptResultSchema,
  AnswerResultSchema,
  StatsSchema,
  StopResultSchema,
  TRAINING_IDLE_MS,
  TrainingStateSchema,
  type AnswerResult,
  type CardDto,
  type Surface,
  type TrainingState,
} from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seedCards, TEST_NOW } from '../helpers/harness';
import { createTestApp, fail, login, ok, questionOf, rightAnswer, type Login, type Res, type TestApp } from './support';

let t: TestApp;
let user: Login;
let cards: CardDto[];

beforeEach(async () => {
  t = await createTestApp();
  user = login(t.h);
  cards = seedCards(t.h, user.userId, ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім']);
});
afterEach(() => t.close());

function call(method: 'GET' | 'POST', url: string, payload?: unknown, who: Login = user): Promise<Res> {
  return t.app.inject({ method, url, headers: who.headers, ...(payload === undefined ? {} : { payload: payload as object }) });
}

async function start(): Promise<TrainingState> {
  return ok(await call('POST', '/api/training/start'), TrainingStateSchema);
}

async function getState(): Promise<TrainingState> {
  return ok(await call('GET', '/api/training'), TrainingStateSchema);
}

async function answer(questionId: string, text: string): Promise<AnswerResult> {
  return ok(await call('POST', '/api/training/answer', { questionId, answer: text }), AnswerResultSchema);
}

describe('training loop', () => {
  it('start -> correct -> wrong -> reveal -> stop', async () => {
    const idle = await getState();
    expect(idle).toEqual({ status: 'idle', counts: { total: 3, due: 0, fresh: 6 } });

    const first = questionOf(await start());
    expect(first).toMatchObject({ tier: 'new', askedAt: TEST_NOW, practiceStarted: false });
    expect(await getState()).toMatchObject({ status: 'asking', question: first });

    const correct = await answer(first.id, rightAnswer(cards, first));
    expect(correct.replayed).toBe(false);
    expect(correct.outcome).toMatchObject({
      questionId: first.id,
      cardId: first.cardId,
      direction: first.direction,
      prompt: first.prompt,
      expected: rightAnswer(cards, first),
      answer: rightAnswer(cards, first),
      verdict: 'correct',
      revealed: false,
      reason: null,
      dictionaryForm: null,
      confusedWith: null,
      boxBefore: 0,
      boxAfter: 1,
    });
    const second = questionOf(correct.state);
    expect(second.id).not.toBe(first.id);
    expect(correct.state).toMatchObject({ session: { answered: 1, correct: 1, almost: 0, wrong: 0, startedAt: TEST_NOW } });

    const wrong = await answer(second.id, 'qqqq');
    expect(wrong.outcome).toMatchObject({ questionId: second.id, verdict: 'wrong', revealed: false, answer: 'qqqq', boxAfter: 0 });
    expect(wrong.replayed).toBe(false);
    const third = questionOf(wrong.state);

    const revealed = ok(await call('POST', '/api/training/reveal', { questionId: third.id }), AnswerResultSchema);
    expect(revealed.outcome).toMatchObject({ questionId: third.id, verdict: 'wrong', revealed: true, answer: null, expected: rightAnswer(cards, third) });
    expect(revealed.replayed).toBe(false);
    expect(revealed.state).toMatchObject({ status: 'asking', session: { answered: 3, correct: 1, almost: 0, wrong: 2 } });

    const stopped = ok(await call('POST', '/api/training/stop'), StopResultSchema);
    expect(stopped).toMatchObject({
      stopped: true,
      summary: { answered: 3, correct: 1, almost: 0, wrong: 2, startedAt: TEST_NOW },
      state: { status: 'idle' },
    });
    expect((await getState()).status).toBe('idle');

    const again = ok(await call('POST', '/api/training/stop'), StopResultSchema);
    expect(again).toMatchObject({ stopped: false, summary: null, state: { status: 'idle' } });
  });

  it('GET /api/training never starts a session; start is idempotent', async () => {
    expect((await getState()).status).toBe('idle');
    expect((await getState()).status).toBe('idle');

    const first = questionOf(await start());
    const second = questionOf(await start());

    expect(second).toEqual(first);
  });

  it('start without cards is idle with zero counts', async () => {
    const empty = login(t.h, 8);
    const state = ok(await call('POST', '/api/training/start', undefined, empty), TrainingStateSchema);
    expect(state).toEqual({ status: 'idle', counts: { total: 0, due: 0, fresh: 0 } });
  });

  it('returns exactly what the service returns', async () => {
    const state = await start();
    expect(state).toEqual(t.h.services.training.getState(user.userId, 'web'));
  });

  it('accepts an answer typed without a German keyboard', async () => {
    const [card] = seedCards(t.h, user.userId, ['schön --- гарний']) as [CardDto];
    t.h.services.settings.setMode(user.userId, 'native_to_foreign');
    // The newest batch is asked first, so this is the first question; the loop only guards against another order.
    let question = questionOf(await start());
    for (let i = 0; i < 10 && question.cardId !== card.id; i++) {
      question = questionOf((await answer(question.id, rightAnswer([...cards, card], question))).state);
    }
    expect(question.cardId).toBe(card.id);

    const result = await answer(question.id, 'schoen');

    expect(result.outcome).toMatchObject({ verdict: 'correct', expected: 'schön', answer: 'schoen', answerLang: 'de' });
  });
});

describe('exactly once', () => {
  it('the same answer request sent twice: the second is 200 with replayed: true, the same outcome, and one counted answer', async () => {
    const question = questionOf(await start());
    const request = { questionId: question.id, answer: rightAnswer(cards, question) };

    const first = ok(await call('POST', '/api/training/answer', request), AnswerResultSchema);
    const second = ok(await call('POST', '/api/training/answer', request), AnswerResultSchema);

    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.outcome).toEqual(first.outcome);
    expect(second.state).toEqual(first.state);

    const stats = ok(await call('GET', '/api/stats'), StatsSchema);
    expect(stats.today).toMatchObject({ answers: 1, correct: 1, wrong: 0 });
    expect(stats.allTime).toMatchObject({ answers: 1, correct: 1 });
    expect(questionOf(await getState()).id).toBe(questionOf(first.state).id);
  });

  it('a replay with another text, and a reveal of the answered question, return the recorded outcome', async () => {
    const question = questionOf(await start());
    const first = await answer(question.id, rightAnswer(cards, question));

    const otherText = await answer(question.id, 'qqqq');
    const reveal = ok(await call('POST', '/api/training/reveal', { questionId: question.id }), AnswerResultSchema);

    expect(otherText).toEqual({ ...first, replayed: true });
    expect(reveal).toEqual({ ...first, replayed: true });
    expect(ok(await call('GET', '/api/stats'), StatsSchema).allTime).toMatchObject({ answers: 1, correct: 1, wrong: 0 });
  });

  it('an answer for a revealed question is a replay of the reveal', async () => {
    const question = questionOf(await start());
    const revealed = ok(await call('POST', '/api/training/reveal', { questionId: question.id }), AnswerResultSchema);

    const late = await answer(question.id, rightAnswer(cards, question));

    expect(late).toEqual({ ...revealed, replayed: true });
    expect(late.outcome).toMatchObject({ verdict: 'wrong', revealed: true });
  });
});

describe('stale_question and no_session', () => {
  it('an id that is neither current nor the last answered -> 409 stale_question, state unchanged', async () => {
    const first = questionOf(await start());
    const afterFirst = await answer(first.id, rightAnswer(cards, first));
    const second = questionOf(afterFirst.state);
    await answer(second.id, 'qqqq');
    const before = { state: await getState(), stats: ok(await call('GET', '/api/stats'), StatsSchema) };

    // `first` is now two questions old; an invented id is equally stale.
    for (const questionId of [first.id, 'q999999999']) {
      const error = fail(await call('POST', '/api/training/answer', { questionId, answer: 'x' }), 409, 'stale_question');
      expect(error.details).toBeUndefined();
      fail(await call('POST', '/api/training/reveal', { questionId }), 409, 'stale_question');
    }

    expect({ state: await getState(), stats: ok(await call('GET', '/api/stats'), StatsSchema) }).toEqual(before);
  });

  it('after stop + start the old id is stale', async () => {
    const old = questionOf(await start());
    ok(await call('POST', '/api/training/stop'), StopResultSchema);
    const fresh = questionOf(await start());

    expect(fresh.id).not.toBe(old.id);
    fail(await call('POST', '/api/training/answer', { questionId: old.id, answer: 'x' }), 409, 'stale_question');
  });

  it('without a session -> 409 no_session with details.expired false', async () => {
    const forAnswer = fail(await call('POST', '/api/training/answer', { questionId: 'q000000001', answer: 'x' }), 409, 'no_session');
    expect(forAnswer.details).toEqual({ expired: false });

    const forReveal = fail(await call('POST', '/api/training/reveal', { questionId: 'q000000001' }), 409, 'no_session');
    expect(forReveal.details).toEqual({ expired: false });
  });

  it('exactly 4 hours after the question was asked the session is still active', async () => {
    const question = questionOf(await start());
    t.h.clock.advance(TRAINING_IDLE_MS);

    const result = await answer(question.id, rightAnswer(cards, question));

    expect(result.outcome.verdict).toBe('correct');
  });

  it('after the harness clock advanced 4 h: answer -> 409 no_session with details.expired true, nothing recorded', async () => {
    const question = questionOf(await start());
    t.h.clock.advance(TRAINING_IDLE_MS + 1);

    const error = fail(await call('POST', '/api/training/answer', { questionId: question.id, answer: rightAnswer(cards, question) }), 409, 'no_session');

    expect(error.details).toEqual({ expired: true });
    expect(ok(await call('GET', '/api/stats'), StatsSchema).allTime.answers).toBe(0);
    expect((await getState()).status).toBe('idle');
  });

  it('after the harness clock advanced 4 h: reveal -> 409 no_session with details.expired true', async () => {
    const question = questionOf(await start());
    t.h.clock.advance(TRAINING_IDLE_MS + 1);

    const error = fail(await call('POST', '/api/training/reveal', { questionId: question.id }), 409, 'no_session');

    expect(error.details).toEqual({ expired: true });
  });

  it('a session that ended by itself starts afresh', async () => {
    const question = questionOf(await start());
    await answer(question.id, rightAnswer(cards, question));
    t.h.clock.advance(TRAINING_IDLE_MS + 1);

    expect((await getState()).status).toBe('idle');
    const fresh = await start();

    expect(fresh).toMatchObject({ status: 'asking', session: { answered: 0, startedAt: TEST_NOW + TRAINING_IDLE_MS + 1 } });
  });

  it('the asked card was deleted -> 409 stale_question, then a fresh question', async () => {
    const question = questionOf(await start());
    t.h.services.cards.remove(user.userId, question.cardId);

    fail(await call('POST', '/api/training/answer', { questionId: question.id, answer: 'x' }), 409, 'stale_question');

    const next = questionOf(await getState());
    expect(next.id).not.toBe(question.id);
    expect(next.cardId).not.toBe(question.cardId);
  });
});

describe('request format', () => {
  it('POST without a body and without a content type works', async () => {
    const started = await t.app.inject({ method: 'POST', url: '/api/training/start', headers: user.headers });
    expect(started.raw.req.headers['content-type']).toBeUndefined();
    expect(ok(started, TrainingStateSchema).status).toBe('asking');

    const stopped = await t.app.inject({ method: 'POST', url: '/api/training/stop', headers: user.headers });
    expect(stopped.raw.req.headers['content-type']).toBeUndefined();
    expect(ok(stopped, StopResultSchema).stopped).toBe(true);
  });

  it('a Content-Type header without a body is a 400: Fastify rejects an empty JSON body', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/training/start',
      headers: { ...user.headers, 'content-type': 'application/json' },
    });

    fail(res, 400, 'validation');
    expect((await getState()).status).toBe('idle');
  });

  it.each([
    ['no body', undefined],
    ['an empty object', {}],
    ['no questionId', { answer: 'x' }],
    ['no answer', { questionId: 'q000000001' }],
    ['an empty questionId', { questionId: '', answer: 'x' }],
    ['a questionId of 33 characters', { questionId: 'q'.repeat(33), answer: 'x' }],
    ['an answer of 4097 characters', { questionId: 'q000000001', answer: 'x'.repeat(4097) }],
    ['a non-string answer', { questionId: 'q000000001', answer: 5 }],
  ])('answer with %s is 400 validation', async (_name, payload) => {
    await start();
    fail(await call('POST', '/api/training/answer', payload), 400, 'validation');
  });

  it.each([
    ['no body', undefined],
    ['an empty object', {}],
    ['an empty questionId', { questionId: '' }],
    ['a questionId of 33 characters', { questionId: 'q'.repeat(33) }],
  ])('reveal with %s is 400 validation', async (_name, payload) => {
    await start();
    fail(await call('POST', '/api/training/reveal', payload), 400, 'validation');
  });

  it('names the offending field in the details', async () => {
    const error = fail(await call('POST', '/api/training/answer', { questionId: 'q000000001' }), 400, 'validation');
    expect(error.details).toEqual([{ path: 'answer', message: expect.any(String) }]);
  });

  it('accepts an empty answer, an answer of 4096 characters, and ignores unknown keys', async () => {
    const first = questionOf(await start());
    const empty = ok(await call('POST', '/api/training/answer', { questionId: first.id, answer: '', userId: 99, surface: 'bot' }), AnswerResultSchema);
    expect(empty.outcome).toMatchObject({ verdict: 'wrong', answer: '' });

    const second = questionOf(empty.state);
    const long = await answer(second.id, 'x'.repeat(4096));
    expect(long.outcome.verdict).toBe('wrong');
  });
});

describe('surface and ownership', () => {
  it('every training route calls the service with the surface web', async () => {
    const surfaces: Array<[string, Surface]> = [];
    await t.close();
    t = await createTestApp({
      services: (services) => ({
        ...services,
        training: {
          getState: (userId, surface) => (surfaces.push(['getState', surface]), services.training.getState(userId, surface)),
          start: (userId, surface) => (surfaces.push(['start', surface]), services.training.start(userId, surface)),
          answer: (userId, surface, input) => (surfaces.push(['answer', surface]), services.training.answer(userId, surface, input)),
          reveal: (userId, surface, input) => (surfaces.push(['reveal', surface]), services.training.reveal(userId, surface, input)),
          accept: (userId, surface, input) => (surfaces.push(['accept', surface]), services.training.accept(userId, surface, input)),
          stop: (userId, surface) => (surfaces.push(['stop', surface]), services.training.stop(userId, surface)),
        },
      }),
    });
    user = login(t.h);
    cards = seedCards(t.h, user.userId, ['der Hund --- собака', 'die Katze --- кішка']);

    await getState();
    const first = questionOf(await start());
    const second = questionOf((await answer(first.id, 'x')).state);
    ok(await call('POST', '/api/training/accept', { questionId: first.id }), AcceptResultSchema);
    ok(await call('POST', '/api/training/reveal', { questionId: second.id }), AnswerResultSchema);
    ok(await call('POST', '/api/training/stop'), StopResultSchema);

    expect(surfaces).toEqual([
      ['getState', 'web'],
      ['start', 'web'],
      ['answer', 'web'],
      ['accept', 'web'],
      ['reveal', 'web'],
      ['stop', 'web'],
    ]);
  });

  it('the web session is independent of the chat session', async () => {
    const inChat = questionOf(t.h.services.training.start(user.userId, 'bot'));

    expect((await getState()).status).toBe('idle');
    fail(await call('POST', '/api/training/answer', { questionId: inChat.id, answer: 'x' }), 409, 'no_session');

    const onWeb = questionOf(await start());
    expect(onWeb.id).not.toBe(inChat.id);
    ok(await call('POST', '/api/training/stop'), StopResultSchema);
    expect(t.h.services.training.getState(user.userId, 'bot')).toMatchObject({ status: 'asking', question: { id: inChat.id } });
  });

  it('IDOR: another user cannot answer or stop my session', async () => {
    const mine = questionOf(await start());
    const bob = login(t.h, 8);
    seedCards(t.h, bob.userId, ['der Baum --- дерево']);

    fail(await call('POST', '/api/training/answer', { questionId: mine.id, answer: rightAnswer(cards, mine) }, bob), 409, 'no_session');
    fail(await call('POST', '/api/training/reveal', { questionId: mine.id }, bob), 409, 'no_session');
    expect(ok(await call('POST', '/api/training/stop', undefined, bob), StopResultSchema).stopped).toBe(false);

    ok(await call('POST', '/api/training/start', undefined, bob), TrainingStateSchema);
    fail(await call('POST', '/api/training/answer', { questionId: mine.id, answer: 'x' }, bob), 409, 'stale_question');

    expect(await getState()).toMatchObject({ status: 'asking', question: mine, session: { answered: 0 } });
    expect(ok(await call('GET', '/api/stats'), StatsSchema).allTime.answers).toBe(0);
  });
});

describe('restart', () => {
  it('the state survives a new buildApp on the same harness', async () => {
    const first = questionOf(await start());
    const afterFirst = await answer(first.id, rightAnswer(cards, first));
    const current = questionOf(afterFirst.state);
    await t.app.close();

    const restarted = await createTestApp({ harness: t.h });
    t = restarted;

    const state = await getState();
    expect(state).toEqual(afterFirst.state);

    // The answer that was sent before the restart is still on record, and the current question can be answered.
    expect(await answer(first.id, 'anything')).toEqual({ ...afterFirst, replayed: true });
    const next = await answer(current.id, rightAnswer(cards, current));
    expect(next).toMatchObject({ replayed: false, outcome: { verdict: 'correct' }, state: { session: { answered: 2, correct: 2 } } });
  });
});
