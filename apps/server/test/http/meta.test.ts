import { ConfigResponseSchema, HealthResponseSchema, MeResponseSchema } from '@words/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, fail, fakeBot, login, noContent, ok, type Res, type TestApp } from './support';

let t: TestApp;
afterEach(() => t.close());

/** Method, path and whether a bearer token is required: the table of 7.3 (the webhook included). */
const ENDPOINTS: Array<[method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string]> = [
  ['GET', '/api/health'],
  ['GET', '/api/config'],
  ['POST', '/api/auth/telegram'],
  ['POST', '/api/auth/link'],
  ['POST', '/api/auth/dev'],
  ['POST', '/api/auth/logout'],
  ['GET', '/api/me'],
  ['PATCH', '/api/settings'],
  ['GET', '/api/cards'],
  ['POST', '/api/cards'],
  ['GET', '/api/cards/last-add'],
  ['POST', '/api/cards/undo'],
  ['GET', '/api/cards/:id'],
  ['PATCH', '/api/cards/:id'],
  ['DELETE', '/api/cards/:id'],
  ['GET', '/api/training'],
  ['POST', '/api/training/start'],
  ['POST', '/api/training/answer'],
  ['POST', '/api/training/reveal'],
  ['POST', '/api/training/stop'],
  ['GET', '/api/stats'],
  ['POST', '/api/tg/webhook'],
  ['POST', '/api/auth/logout-all'],
];

function expectSecurityHeaders(res: Res): void {
  expect(res.headers['x-content-type-options']).toBe('nosniff');
  expect(res.headers['referrer-policy']).toBe('no-referrer');
  expect(res.headers['x-frame-options']).toBeUndefined();
}

describe('route table', () => {
  it.each(ENDPOINTS)('%s %s is registered', async (method, url) => {
    t = await createTestApp({ config: { devAuth: true } });
    expect(t.app.hasRoute({ method, url })).toBe(true);
  });

  it('registers 23 endpoints, as many as the table of 7.3 has rows', () => {
    expect(ENDPOINTS).toHaveLength(23);
    expect(new Set(ENDPOINTS.map(([method, url]) => `${method} ${url}`)).size).toBe(23);
  });
});

describe('GET /api/health', () => {
  it('answers 200 { ok: true }', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'GET', url: '/api/health' });
    expect(ok(res, HealthResponseSchema)).toEqual({ ok: true });
  });

  it('is a liveness check only: it answers without touching the database', async () => {
    t = await createTestApp();
    t.h.db.close();
    const res = await t.app.inject({ method: 'GET', url: '/api/health' });
    expect(ok(res, HealthResponseSchema)).toEqual({ ok: true });
  });

  it('answers HEAD as well', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'HEAD', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('');
  });
});

describe('GET /api/config', () => {
  it('reflects devAuth off and the bot username', async () => {
    t = await createTestApp({ bot: fakeBot() });
    const res = await t.app.inject({ method: 'GET', url: '/api/config' });
    expect(ok(res, ConfigResponseSchema)).toEqual({ botUsername: 'words_test_bot', devAuth: false });
  });

  it('reflects devAuth on', async () => {
    t = await createTestApp({ config: { devAuth: true }, bot: fakeBot({ username: () => 'another_bot' }) });
    const res = await t.app.inject({ method: 'GET', url: '/api/config' });
    expect(ok(res, ConfigResponseSchema)).toEqual({ botUsername: 'another_bot', devAuth: true });
  });

  it('has no bot username when the bot is disabled', async () => {
    t = await createTestApp({ bot: null });
    const res = await t.app.inject({ method: 'GET', url: '/api/config' });
    expect(ok(res, ConfigResponseSchema)).toEqual({ botUsername: null, devAuth: false });
  });

  it('asks the runtime on every request: null until getMe has succeeded, then the name', async () => {
    let name: string | null = null;
    t = await createTestApp({ bot: fakeBot({ username: () => name }) });
    expect(ok(await t.app.inject({ method: 'GET', url: '/api/config' }), ConfigResponseSchema).botUsername).toBeNull();
    name = 'words_test_bot';
    expect(ok(await t.app.inject({ method: 'GET', url: '/api/config' }), ConfigResponseSchema).botUsername).toBe('words_test_bot');
  });

  it('needs no token', async () => {
    t = await createTestApp();
    expect((await t.app.inject({ method: 'GET', url: '/api/config' })).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
  });
});

describe('not found', () => {
  it('answers an unknown /api path with the JSON 404', async () => {
    t = await createTestApp();
    const error = fail(await t.app.inject({ method: 'GET', url: '/api/x' }), 404, 'not_found');
    expect(error.message).toBe('Route GET /api/x not found');
    expect(error.details).toBeUndefined();
  });

  it.each([
    ['PUT', '/api/cards'],
    ['DELETE', '/api/cards'],
    ['GET', '/api/training/start'],
    ['POST', '/api/health'],
    ['GET', '/api/auth/logout'],
    ['GET', '/api/tg/webhook'],
    ['OPTIONS', '/api/cards'],
  ] as const)('answers an unknown method with the JSON 404: %s %s', async (method, url) => {
    t = await createTestApp();
    fail(await t.app.inject({ method, url, headers: login(t.h).headers }), 404, 'not_found');
  });

  it('does not put the query into the message', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'GET', url: '/api/x?token=secret' });
    expect(fail(res, 404, 'not_found').message).toBe('Route GET /api/x not found');
    expect(res.body).not.toContain('secret');
  });

  it('is JSON for every path when no web build is served', async () => {
    t = await createTestApp();
    for (const url of ['/', '/web', '/web/', '/web/words', '/web/login', '/words', '/api', '/web/robots.txt', '/web/assets/app.js']) {
      fail(await t.app.inject({ method: 'GET', url }), 404, 'not_found');
    }
  });
});

describe('response headers', () => {
  it('sends Cache-Control: no-store on every /api response, whatever its status', async () => {
    t = await createTestApp();
    const user = login(t.h);
    const responses = [
      await t.app.inject({ method: 'GET', url: '/api/health' }),
      await t.app.inject({ method: 'GET', url: '/api/config' }),
      await t.app.inject({ method: 'GET', url: '/api/cards', headers: user.headers }),
      await t.app.inject({ method: 'GET', url: '/api/cards?limit=0', headers: user.headers }),
      await t.app.inject({ method: 'GET', url: '/api/cards/999', headers: user.headers }),
      await t.app.inject({ method: 'GET', url: '/api/me' }),
      await t.app.inject({ method: 'GET', url: '/api/nope' }),
      await t.app.inject({ method: 'POST', url: '/api/auth/logout', headers: user.headers }),
    ];
    expect(responses.map((res) => res.statusCode)).toEqual([200, 200, 200, 400, 404, 401, 404, 204]);
    for (const res of responses) expect(res.headers['cache-control']).toBe('no-store');
  });

  it('an API route reached through a percent-encoded spelling of its path is still an API response: guarded and no-store', async () => {
    t = await createTestApp();
    const user = login(t.h);

    // The router decodes the path before it matches: these requests are answered by /api/health and /api/me.
    const health = await t.app.inject({ method: 'GET', url: '/%61pi/health' });
    const anonymous = await t.app.inject({ method: 'GET', url: '/%61pi/me' });
    const me = await t.app.inject({ method: 'GET', url: '/ap%69/me?x=1', headers: user.headers });

    expect(ok(health, HealthResponseSchema)).toEqual({ ok: true });
    fail(anonymous, 401, 'unauthorized');
    expect(ok(me, MeResponseSchema).user.id).toBe(user.userId);
    for (const res of [health, anonymous, me]) expect(res.headers['cache-control']).toBe('no-store');
  });

  it('sends no Cache-Control: no-store outside /api/', async () => {
    t = await createTestApp({ bot: fakeBot() });

    const responses = [
      await t.app.inject({ method: 'GET', url: '/nope' }),
      await t.app.inject({ method: 'GET', url: '/api' }),
      await t.app.inject({ method: 'GET', url: '/apix/health' }),
      await t.app.inject({ method: 'GET', url: '/web/words' }),
      await t.app.inject({ method: 'POST', url: '/tg/webhook', headers: { 'x-telegram-bot-api-secret-token': 'test-secret' }, payload: { update_id: 1 } }),
    ];

    expect(responses.map((res) => res.statusCode)).toEqual([404, 404, 404, 404, 404]);
    for (const res of responses) expect(res.headers['cache-control']).toBeUndefined();
  });

  it('sends the two security headers on every response, also on /api/health, and never X-Frame-Options', async () => {
    t = await createTestApp({ bot: fakeBot() });
    const user = login(t.h);
    const responses = [
      await t.app.inject({ method: 'GET', url: '/api/health' }),
      await t.app.inject({ method: 'GET', url: '/api/me', headers: user.headers }),
      await t.app.inject({ method: 'GET', url: '/api/me' }),
      await t.app.inject({ method: 'GET', url: '/api/nope' }),
      await t.app.inject({ method: 'GET', url: '/nope' }),
      await t.app.inject({ method: 'POST', url: '/api/cards', headers: user.headers, payload: {} }),
      await t.app.inject({ method: 'POST', url: '/api/auth/logout', headers: user.headers }),
      await t.app.inject({ method: 'POST', url: '/api/tg/webhook', payload: { update_id: 1 } }),
      await t.app.inject({ method: 'POST', url: '/api/tg/webhook', headers: { 'x-telegram-bot-api-secret-token': 'test-secret' }, payload: { update_id: 1 } }),
    ];
    expect(responses.map((res) => res.statusCode)).toEqual([200, 200, 401, 404, 404, 400, 204, 401, 200]);
    for (const res of responses) expectSecurityHeaders(res);
  });

  it('sends no Content-Security-Policy with JSON', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'GET', url: '/api/health' });
    expect(res.headers['content-security-policy']).toBeUndefined();
  });

  it('sets no cookie and no CORS header', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'GET', url: '/api/health', headers: { origin: 'https://evil.example' } });
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(Object.keys(res.headers).filter((name) => name.startsWith('access-control-'))).toEqual([]);
  });
});

describe('malformed URL', () => {
  it('is a 400 validation error in the usual format, with the usual headers', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'GET', url: '/api/cards/%zz' });
    fail(res, 400, 'validation');
    expectSecurityHeaders(res);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('overlong path parameter', () => {
  it("is Fastify's 414 with the code validation, in the usual format and with the usual headers", async () => {
    t = await createTestApp();
    const user = login(t.h);

    const atLimit = await t.app.inject({ method: 'GET', url: `/api/cards/${'1'.repeat(100)}`, headers: user.headers });
    const overLimit = await t.app.inject({ method: 'GET', url: `/api/cards/${'1'.repeat(101)}`, headers: user.headers });

    // 100 characters reach the route and fail its schema; one more is refused by the router itself.
    fail(atLimit, 400, 'validation');
    fail(overLimit, 414, 'validation');
    expectSecurityHeaders(overLimit);
    expect(overLimit.headers['cache-control']).toBe('no-store');
  });
});

describe('204 responses', () => {
  it('have no body and no content type', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'POST', url: '/api/auth/logout', headers: login(t.h).headers });
    noContent(res);
    expect(res.headers['content-type']).toBeUndefined();
  });
});
