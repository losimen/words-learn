import { MeResponseSchema } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seedCards } from '../helpers/harness';
import { bearer, createTestApp, DAY, fail, login, ok, type TestApp } from './support';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(() => t.close());

/** Every bearer route of the table of 7.3 (rows 6–21 and 23), with a body that would be valid for it. */
const PROTECTED: Array<[method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: Record<string, unknown>]> = [
  ['POST', '/api/auth/logout'],
  ['GET', '/api/me'],
  ['PATCH', '/api/settings', { mode: 'foreign_to_native' }],
  ['GET', '/api/cards'],
  ['POST', '/api/cards', { text: 'die Katze --- кішка' }],
  ['GET', '/api/cards/last-add'],
  ['POST', '/api/cards/undo', { batchId: 1 }],
  ['GET', '/api/cards/1'],
  ['PATCH', '/api/cards/1', { foreign: 'der Kater' }],
  ['DELETE', '/api/cards/1'],
  ['GET', '/api/training'],
  ['POST', '/api/training/start'],
  ['POST', '/api/training/answer', { questionId: 'q000000001', answer: 'x' }],
  ['POST', '/api/training/reveal', { questionId: 'q000000001' }],
  ['POST', '/api/training/stop'],
  ['GET', '/api/stats'],
  ['POST', '/api/auth/logout-all'],
];

/** A snapshot of everything a request could have changed. */
function stateOf(app: TestApp, userId: number): unknown {
  const { cards, settings, training, stats } = app.h.services;
  return {
    cards: cards.list(userId),
    lastAdd: cards.getLastAdd(userId),
    settings: settings.get(userId),
    training: training.getState(userId, 'web'),
    stats: stats.get(userId),
    sessions: app.h.db.prepare('SELECT count(*) AS n FROM auth_sessions').get(),
  };
}

describe('auth guard', () => {
  it('covers the 17 bearer routes of 7.3', () => {
    expect(PROTECTED).toHaveLength(17);
  });

  it.each(PROTECTED)('%s %s without a header -> 401 unauthorized, and nothing happens', async (method, url, payload) => {
    const user = login(t.h);
    seedCards(t.h, user.userId, ['der Hund --- собака']);
    const before = stateOf(t, user.userId);

    const res = await t.app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });

    fail(res, 401, 'unauthorized');
    expect(stateOf(t, user.userId)).toEqual(before);
  });

  it.each(PROTECTED)('%s %s with an unknown token -> 401 unauthorized', async (method, url, payload) => {
    const res = await t.app.inject({ method, url, headers: bearer('unknown-token-0000000000000000000000000000'), ...(payload === undefined ? {} : { payload }) });
    fail(res, 401, 'unauthorized');
  });

  it.each(PROTECTED)('%s %s with a valid token passes the guard', async (method, url, payload) => {
    const user = login(t.h);
    const res = await t.app.inject({ method, url, headers: user.headers, ...(payload === undefined ? {} : { payload }) });
    expect(res.statusCode).not.toBe(401);
  });

  it('accepts exactly `Bearer <token>`', async () => {
    const { token } = login(t.h);
    const malformed = [
      token,
      `bearer ${token}`,
      `BEARER ${token}`,
      `Bearer  ${token}`,
      `Bearer ${token} `,
      ` Bearer ${token}`,
      `Bearer ${token} extra`,
      `Bearer ${token}!`,
      `Basic ${token}`,
      `Token ${token}`,
      'Bearer',
      'Bearer ',
      '',
    ];
    for (const authorization of malformed) {
      fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: { authorization } }), 401, 'unauthorized');
    }
    ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: { authorization: `Bearer ${token}` } }), MeResponseSchema);
  });

  it('rejects tokens shorter than 20 or longer than 200 characters without asking the service', async () => {
    const asked: string[] = [];
    await t.close();
    t = await createTestApp({
      services: (services) => ({
        ...services,
        auth: {
          ...services.auth,
          authenticate(token) {
            asked.push(token);
            return services.auth.authenticate(token);
          },
        },
      }),
    });

    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer('a'.repeat(19)) }), 401, 'unauthorized');
    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer('a'.repeat(201)) }), 401, 'unauthorized');
    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer(`${'a'.repeat(30)}.b`) }), 401, 'unauthorized');
    expect(asked).toEqual([]);

    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer('a'.repeat(20)) }), 401, 'unauthorized');
    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer('a'.repeat(200)) }), 401, 'unauthorized');
    expect(asked).toEqual(['a'.repeat(20), 'a'.repeat(200)]);
  });

  it('rejects an expired token', async () => {
    const user = login(t.h);
    ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: user.headers }), MeResponseSchema);

    t.h.clock.advance(30 * DAY + 1);

    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: user.headers }), 401, 'unauthorized');
  });

  it('keeps a session alive while it is used (the expiry slides on the server)', async () => {
    const user = login(t.h);
    for (let day = 0; day < 40; day++) {
      t.h.clock.advance(DAY);
      ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: user.headers }), MeResponseSchema);
    }
  });

  it('never accepts a user id from the client: the session decides whose data is read', async () => {
    const alice = login(t.h, 7);
    const bob = login(t.h, 8);
    seedCards(t.h, alice.userId, ['der Hund --- собака']);

    const res = await t.app.inject({
      method: 'GET',
      url: `/api/me?userId=${alice.userId}&user_id=${alice.userId}`,
      headers: { ...bob.headers, 'x-user-id': String(alice.userId) },
    });

    expect(ok(res, MeResponseSchema).user.id).toBe(bob.userId);
  });

  it('answers 401 before it looks at the body of the request', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/api/cards', payload: { nonsense: true } });
    fail(res, 401, 'unauthorized');
  });
});
