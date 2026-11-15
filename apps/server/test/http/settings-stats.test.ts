import {
  AnswerResultSchema,
  CardPageSchema,
  MeResponseSchema,
  SettingsResponseSchema,
  StatsSchema,
  TrainingStateSchema,
  type CardDto,
} from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seedCards } from '../helpers/harness';
import { createTestApp, fail, login, ok, questionOf, rightAnswer, type Login, type Res, type TestApp } from './support';

let t: TestApp;
let user: Login;

beforeEach(async () => {
  t = await createTestApp();
  user = login(t.h);
});
afterEach(() => t.close());

function call(method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown, who: Login = user): Promise<Res> {
  return t.app.inject({ method, url, headers: who.headers, ...(payload === undefined ? {} : { payload: payload as object }) });
}

describe('PATCH /api/settings', () => {
  it('changes the mode; /api/me reflects it', async () => {
    expect(ok(await call('GET', '/api/me'), MeResponseSchema).settings).toEqual({ mode: 'random' });

    const body = ok(await call('PATCH', '/api/settings', { mode: 'native_to_foreign' }), SettingsResponseSchema);

    expect(body).toEqual({ settings: { mode: 'native_to_foreign' } });
    expect(ok(await call('GET', '/api/me'), MeResponseSchema).settings).toEqual({ mode: 'native_to_foreign' });
    expect(t.h.services.settings.get(user.userId)).toEqual({ mode: 'native_to_foreign' });
  });

  it.each(['random', 'foreign_to_native', 'native_to_foreign'] as const)('accepts the mode %s', async (mode) => {
    expect(ok(await call('PATCH', '/api/settings', { mode }), SettingsResponseSchema)).toEqual({ settings: { mode } });
  });

  it('the stages of /api/cards follow the mode', async () => {
    const cards: CardDto[] = seedCards(t.h, user.userId, ['der Hund --- собака']);
    ok(await call('PATCH', '/api/settings', { mode: 'foreign_to_native' }), SettingsResponseSchema);
    const question = questionOf(ok(await call('POST', '/api/training/start'), TrainingStateSchema));
    expect(question.direction).toBe('foreign_to_native');
    ok(await call('POST', '/api/training/answer', { questionId: question.id, answer: rightAnswer(cards, question) }), AnswerResultSchema);

    // Asked in the direction of the mode: the card is being learned.
    expect(ok(await call('GET', '/api/cards'), CardPageSchema).items.map((card) => card.stage)).toEqual(['learning']);

    // The other direction was never asked: under that mode the same card is new.
    ok(await call('PATCH', '/api/settings', { mode: 'native_to_foreign' }), SettingsResponseSchema);
    expect(ok(await call('GET', '/api/cards'), CardPageSchema).items.map((card) => card.stage)).toEqual(['new']);

    ok(await call('PATCH', '/api/settings', { mode: 'random' }), SettingsResponseSchema);
    expect(ok(await call('GET', '/api/cards'), CardPageSchema).items.map((card) => card.stage)).toEqual(['learning']);
  });

  it.each([
    ['an invalid mode', { mode: 'both' }],
    ['an empty object', {}],
    ['a non-string mode', { mode: 1 }],
    ['no body', undefined],
  ])('answers 400 validation for %s', async (_name, payload) => {
    const error = fail(await call('PATCH', '/api/settings', payload), 400, 'validation');
    expect(error.details).toEqual([{ path: expect.any(String), message: expect.any(String) }]);
    expect(t.h.services.settings.get(user.userId)).toEqual({ mode: 'random' });
  });

  it('ignores unknown body keys', async () => {
    const body = ok(await call('PATCH', '/api/settings', { mode: 'foreign_to_native', userId: 8, theme: 'dark' }), SettingsResponseSchema);
    expect(body).toEqual({ settings: { mode: 'foreign_to_native' } });
  });

  it('changes the mode of the session user only', async () => {
    const other = login(t.h, 8);

    ok(await call('PATCH', '/api/settings', { mode: 'native_to_foreign' }, other), SettingsResponseSchema);

    expect(t.h.services.settings.get(user.userId)).toEqual({ mode: 'random' });
    expect(t.h.services.settings.get(other.userId)).toEqual({ mode: 'native_to_foreign' });
  });
});

describe('GET /api/stats', () => {
  it('is all zeros for a user without cards', async () => {
    const stats = ok(await call('GET', '/api/stats'), StatsSchema);

    expect(stats).toEqual(t.h.services.stats.get(user.userId));
    expect(stats).toMatchObject({ totalCards: 0, due: 0, fresh: 0, streakDays: 0, accuracy: null });
    expect(stats.week).toHaveLength(7);
  });

  it('equals services.stats.get after a few answers', async () => {
    const cards = seedCards(t.h, user.userId, ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім']);
    let question = questionOf(ok(await call('POST', '/api/training/start'), TrainingStateSchema));
    for (const text of [rightAnswer(cards, question), 'qqqq']) {
      const result = ok(await call('POST', '/api/training/answer', { questionId: question.id, answer: text }), AnswerResultSchema);
      question = questionOf(result.state);
    }
    ok(await call('POST', '/api/training/reveal', { questionId: question.id }), AnswerResultSchema);

    const stats = ok(await call('GET', '/api/stats'), StatsSchema);

    expect(stats).toEqual(t.h.services.stats.get(user.userId));
    expect(stats.totalCards).toBe(3);
    expect(stats.today).toMatchObject({ answers: 3, correct: 1, almost: 0, wrong: 2 });
    expect(stats.allTime).toEqual({ answers: 3, correct: 1, almost: 0, wrong: 2 });
    expect(stats.accuracy).toBe(33);
    expect(stats.streakDays).toBe(1);
    const state = ok(await call('GET', '/api/training'), TrainingStateSchema);
    expect({ due: stats.due, fresh: stats.fresh }).toEqual({ due: state.counts.due, fresh: state.counts.fresh });
  });

  it('shows the numbers of the session user only', async () => {
    const cards = seedCards(t.h, user.userId, ['der Hund --- собака']);
    const question = questionOf(ok(await call('POST', '/api/training/start'), TrainingStateSchema));
    ok(await call('POST', '/api/training/answer', { questionId: question.id, answer: rightAnswer(cards, question) }), AnswerResultSchema);
    const other = login(t.h, 8);

    const stats = ok(await call('GET', '/api/stats', undefined, other), StatsSchema);

    expect(stats.totalCards).toBe(0);
    expect(stats.allTime.answers).toBe(0);
  });
});
