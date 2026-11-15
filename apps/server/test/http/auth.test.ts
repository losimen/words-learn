import { AuthResultSchema, MeResponseSchema, SESSION_TTL_MS } from '@words/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createHarness, seedCards, signInitData, TEST_NOW } from '../helpers/harness';
import { bearer, createTestApp, DAY, fail, login, noContent, ok, type TestApp } from './support';

let t: TestApp;
afterEach(() => t.close());

const TG_USER = { id: 7, first_name: 'Тест', username: 'tester', language_code: 'uk' };

/** A correctly signed initData of TG_USER, issued "now". */
function initData(overrides: Record<string, string> = {}, botToken?: string): string {
  return signInitData(
    { auth_date: String(TEST_NOW / 1000), query_id: 'AAE', user: JSON.stringify(TG_USER), ...overrides },
    botToken,
  );
}

function sessionKinds(app: TestApp): string[] {
  return app.h.db.prepare<[], { kind: string }>('SELECT kind FROM auth_sessions ORDER BY kind').all().map((row) => row.kind);
}

describe('POST /api/auth/telegram', () => {
  it('exchanges a signed initData for a session whose token works on /api/me', async () => {
    t = await createTestApp();

    const res = await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData() } });

    const result = ok(res, AuthResultSchema);
    expect(result.user).toMatchObject({ id: 7, firstName: 'Тест', username: 'tester', timezone: 'Europe/Kyiv' });
    expect(result.settings).toEqual({ mode: 'random' });
    expect(result.expiresAt).toBe(TEST_NOW + SESSION_TTL_MS.miniapp);
    expect(sessionKinds(t)).toEqual(['miniapp']);

    const me = ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer(result.token) }), MeResponseSchema);
    expect(me).toEqual({ user: result.user, settings: result.settings });
  });

  it('rejects a bad hash with 401 and creates nothing', async () => {
    t = await createTestApp();
    const tampered = initData().replace('AAE', 'AAF');

    fail(await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: tampered } }), 401, 'unauthorized');
    fail(
      await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData({}, '999999:ANOTHER_TOKEN_abcdefghijklmnopqrstuvwxyz') } }),
      401,
      'unauthorized',
    );

    expect(sessionKinds(t)).toEqual([]);
    expect(t.h.db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 0 });
  });

  it('rejects an initData that is older than 24 hours', async () => {
    t = await createTestApp();
    const stale = initData({ auth_date: String(TEST_NOW / 1000 - 24 * 3600 - 1) });
    fail(await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: stale } }), 401, 'unauthorized');
  });

  it('answers 503 unavailable when no bot token is configured', async () => {
    t = await createTestApp({ config: { botToken: null, webhookSecret: null } });
    fail(await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData() } }), 503, 'unavailable');
  });

  it.each([
    ['no body', undefined],
    ['an empty object', {}],
    ['an empty initData', { initData: '' }],
    ['an initData of 8193 characters', { initData: 'x'.repeat(8193) }],
    ['a number', { initData: 5 }],
    ['an empty time zone', { initData: 'x', timezone: '' }],
    ['a time zone of 65 characters', { initData: 'x', timezone: 'x'.repeat(65) }],
  ])('answers 400 validation for %s', async (_name, payload) => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'POST', url: '/api/auth/telegram', ...(payload === undefined ? {} : { payload }) });
    fail(res, 400, 'validation');
  });

  it('stores the time zone the client reports and ignores an invalid one', async () => {
    t = await createTestApp();

    const first = ok(
      await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData(), timezone: 'America/New_York' } }),
      AuthResultSchema,
    );
    expect(first.user.timezone).toBe('America/New_York');

    const second = ok(
      await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData(), timezone: 'Mars/Olympus' } }),
      AuthResultSchema,
    );
    expect(second.user.timezone).toBe('America/New_York');
    expect(t.h.services.users.get(7).timezone).toBe('America/New_York');
  });

  it('ignores unknown body keys', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData(), userId: 99, extra: true } });
    expect(ok(res, AuthResultSchema).user.id).toBe(7);
  });
});

describe('POST /api/auth/link', () => {
  it('exchanges a one-time link token for a browser session', async () => {
    t = await createTestApp();
    const user = login(t.h);
    const link = t.h.services.auth.issueLoginLink(user.userId);

    const result = ok(await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: link.token } }), AuthResultSchema);

    expect(result.user.id).toBe(user.userId);
    expect(result.expiresAt).toBe(TEST_NOW + SESSION_TTL_MS.browser);
    expect(sessionKinds(t)).toEqual(['browser', 'browser']);
    expect(ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer(result.token) }), MeResponseSchema).user.id).toBe(user.userId);
  });

  it('accepts a link only once', async () => {
    t = await createTestApp();
    const link = t.h.services.auth.issueLoginLink(login(t.h).userId);

    ok(await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: link.token } }), AuthResultSchema);

    fail(await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: link.token } }), 401, 'unauthorized');
  });

  it('rejects an unknown and an expired token with 401', async () => {
    t = await createTestApp();
    const link = t.h.services.auth.issueLoginLink(login(t.h).userId);

    fail(await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: 'no-such-token-0000000000000000000000000000' } }), 401, 'unauthorized');

    t.h.clock.advance(10 * 60_000 + 1);
    fail(await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: link.token } }), 401, 'unauthorized');
  });

  it.each([
    ['no body', undefined],
    ['an empty object', {}],
    ['a token of 19 characters', { token: 'x'.repeat(19) }],
    ['a token of 129 characters', { token: 'x'.repeat(129) }],
  ])('answers 400 validation for %s', async (_name, payload) => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'POST', url: '/api/auth/link', ...(payload === undefined ? {} : { payload }) });
    fail(res, 400, 'validation');
  });

  it('stores the time zone the client reports', async () => {
    t = await createTestApp();
    const link = t.h.services.auth.issueLoginLink(login(t.h).userId);

    const result = ok(
      await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: link.token, timezone: 'Europe/Berlin' } }),
      AuthResultSchema,
    );

    expect(result.user.timezone).toBe('Europe/Berlin');
  });

  it('cannot be used with GET: a link can never log anyone in by being fetched', async () => {
    t = await createTestApp();
    const link = t.h.services.auth.issueLoginLink(login(t.h).userId);

    fail(await t.app.inject({ method: 'GET', url: `/api/auth/link?token=${link.token}` }), 404, 'not_found');

    ok(await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: link.token } }), AuthResultSchema);
  });
});

describe('POST /api/auth/dev', () => {
  it('is the generic 404 when DEV_AUTH is off', async () => {
    t = await createTestApp();

    const dev = await t.app.inject({ method: 'POST', url: '/api/auth/dev', payload: {} });
    const unknown = await t.app.inject({ method: 'POST', url: '/api/auth/nope', payload: {} });

    expect(fail(dev, 404, 'not_found').message).toBe('Route POST /api/auth/dev not found');
    expect(fail(unknown, 404, 'not_found').message).toBe('Route POST /api/auth/nope not found');
    expect(sessionKinds(t)).toEqual([]);
  });

  it('logs in as the development user when DEV_AUTH is on (inject sends Host: localhost:80)', async () => {
    t = await createTestApp({ config: { devAuth: true, devUserId: 42 } });

    const result = ok(await t.app.inject({ method: 'POST', url: '/api/auth/dev', payload: {} }), AuthResultSchema);

    expect(result.user).toMatchObject({ id: 42, firstName: 'Dev' });
    expect(sessionKinds(t)).toEqual(['dev']);
    expect(ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer(result.token) }), MeResponseSchema).user.id).toBe(42);
  });

  it.each(['localhost', 'localhost:5173', 'LOCALHOST:3000', '127.0.0.1', '127.0.0.1:3000', '[::1]', '[::1]:3000'])(
    'answers a request for Host: %s',
    async (host) => {
      t = await createTestApp({ config: { devAuth: true } });
      ok(await t.app.inject({ method: 'POST', url: '/api/auth/dev', headers: { host }, payload: {} }), AuthResultSchema);
    },
  );

  it.each([
    'x.trycloudflare.com',
    'x.trycloudflare.com:443',
    'words.example.com',
    'localhost.evil.example',
    '127.0.0.1.evil.example',
    'evil.example:127.0.0.1',
    'localhost:80@evil.example',
    '192.168.1.10:3000',
    '0.0.0.0:3000',
    '[::2]:3000',
    '::1',
  ])('is the generic 404 for Host: %j even when DEV_AUTH is on', async (host) => {
    t = await createTestApp({ config: { devAuth: true } });

    const res = await t.app.inject({ method: 'POST', url: '/api/auth/dev', headers: { host }, payload: {} });

    expect(fail(res, 404, 'not_found').message).toBe('Route POST /api/auth/dev not found');
    expect(sessionKinds(t)).toEqual([]);
    expect(t.h.db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 0 });
  });

  it('judges the Host header itself, not what a proxy claims in X-Forwarded-Host', async () => {
    t = await createTestApp({ config: { devAuth: true, trustProxy: true } });

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/auth/dev',
      headers: { host: 'x.trycloudflare.com', 'x-forwarded-host': 'localhost' },
      payload: {},
    });

    fail(res, 404, 'not_found');
  });

  // A tunnel can be told to rewrite Host (ngrok --host-header=rewrite, cloudflared --http-host-header): the request then
  // names localhost, but whatever forwarded it still says so in these headers.
  it.each([
    ['x-forwarded-for', '203.0.113.7'],
    ['x-forwarded-for', '127.0.0.1'],
    ['x-forwarded-host', 'x.ngrok.app'],
    ['x-forwarded-host', 'localhost'],
    ['x-forwarded-proto', 'https'],
    ['forwarded', 'for=203.0.113.7;host=x.ngrok.app;proto=https'],
    ['x-forwarded-for', ''],
  ])('is the generic 404 for a forwarded request (%s: %j) although its Host names this machine', async (header, value) => {
    for (const trustProxy of [false, true]) {
      t = await createTestApp({ config: { devAuth: true, trustProxy } });

      const res = await t.app.inject({ method: 'POST', url: '/api/auth/dev', headers: { host: 'localhost:3000', [header]: value }, payload: {} });

      expect(fail(res, 404, 'not_found').message).toBe('Route POST /api/auth/dev not found');
      expect(sessionKinds(t)).toEqual([]);
      await t.close();
    }
    t = await createTestApp({ config: { devAuth: true } });
  });

  it('a forwarded request is not counted against the rate limit of the local developer either', async () => {
    t = await createTestApp({ config: { devAuth: true } });

    for (let i = 0; i < 30; i++) {
      const res = await t.app.inject({ method: 'POST', url: '/api/auth/dev', headers: { 'x-forwarded-for': '203.0.113.7' }, payload: {} });
      fail(res, 404, 'not_found');
    }

    ok(await t.app.inject({ method: 'POST', url: '/api/auth/dev', payload: {} }), AuthResultSchema);
  });

  it('does not count foreign hosts against the rate limit of the local developer', async () => {
    t = await createTestApp({ config: { devAuth: true } });

    for (let i = 0; i < 30; i++) {
      fail(await t.app.inject({ method: 'POST', url: '/api/auth/dev', headers: { host: 'x.trycloudflare.com' }, payload: {} }), 404, 'not_found');
    }

    ok(await t.app.inject({ method: 'POST', url: '/api/auth/dev', payload: {} }), AuthResultSchema);
  });

  it('needs a JSON body, because its schema is an object', async () => {
    t = await createTestApp({ config: { devAuth: true } });
    fail(await t.app.inject({ method: 'POST', url: '/api/auth/dev' }), 400, 'validation');
  });

  it('stores the time zone the client reports', async () => {
    t = await createTestApp({ config: { devAuth: true } });
    const result = ok(await t.app.inject({ method: 'POST', url: '/api/auth/dev', payload: { timezone: 'Europe/Berlin' } }), AuthResultSchema);
    expect(result.user.timezone).toBe('Europe/Berlin');
  });

  it('a dev token stops working on an app whose config has devAuth: false', async () => {
    const h = createHarness({ config: { devAuth: true } });
    const first = await createTestApp({ harness: h });
    const { token } = ok(await first.app.inject({ method: 'POST', url: '/api/auth/dev', payload: {} }), AuthResultSchema);
    ok(await first.app.inject({ method: 'GET', url: '/api/me', headers: bearer(token) }), MeResponseSchema);
    await first.app.close();

    // The next run of the server, without the flag, on the same database.
    h.config.devAuth = false;
    t = await createTestApp({ harness: h });

    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer(token) }), 401, 'unauthorized');
    fail(await t.app.inject({ method: 'POST', url: '/api/auth/dev', payload: {} }), 404, 'not_found');
    expect(sessionKinds(t)).toEqual([]);
  });
});

describe('POST /api/auth/logout', () => {
  it('answers 204 and the token stops working', async () => {
    t = await createTestApp();
    const user = login(t.h);

    noContent(await t.app.inject({ method: 'POST', url: '/api/auth/logout', headers: user.headers }));

    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: user.headers }), 401, 'unauthorized');
    fail(await t.app.inject({ method: 'POST', url: '/api/auth/logout', headers: user.headers }), 401, 'unauthorized');
  });

  it('ends only the session that made the request', async () => {
    t = await createTestApp();
    const first = login(t.h);
    const second = login(t.h);

    noContent(await t.app.inject({ method: 'POST', url: '/api/auth/logout', headers: first.headers }));

    ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: second.headers }), MeResponseSchema);
  });

  it('works without a body and without a content type', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'POST', url: '/api/auth/logout', headers: login(t.h).headers });
    expect(res.raw.req.headers['content-type']).toBeUndefined();
    noContent(res);
  });
});

describe('POST /api/auth/logout-all', () => {
  it('answers 204; this token and a second token of the user stop working, another user keeps theirs', async () => {
    t = await createTestApp();
    const first = login(t.h, 7);
    const second = login(t.h, 7);
    const other = login(t.h, 8);
    seedCards(t.h, 7, ['der Hund --- собака']);

    noContent(await t.app.inject({ method: 'POST', url: '/api/auth/logout-all', headers: first.headers }));

    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: first.headers }), 401, 'unauthorized');
    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: second.headers }), 401, 'unauthorized');
    expect(ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: other.headers }), MeResponseSchema).user.id).toBe(8);
    // Signing out everywhere ends sessions, not the account: the cards are still there.
    expect(t.h.services.cards.list(7).total).toBe(1);
  });

  it('also kills an unused login link of the user', async () => {
    t = await createTestApp();
    const user = login(t.h);
    const link = t.h.services.auth.issueLoginLink(user.userId);

    noContent(await t.app.inject({ method: 'POST', url: '/api/auth/logout-all', headers: user.headers }));

    fail(await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: link.token } }), 401, 'unauthorized');
  });
});

describe('GET /api/me', () => {
  it('returns the user and the settings of the session', async () => {
    t = await createTestApp();
    const user = login(t.h);
    t.h.services.settings.setMode(user.userId, 'native_to_foreign');

    const me = ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: user.headers }), MeResponseSchema);

    expect(me).toEqual({ user: t.h.services.users.get(user.userId), settings: { mode: 'native_to_foreign' } });
  });

  it('a miniapp session lasts 7 days without use, a browser session 30', async () => {
    t = await createTestApp();
    const miniapp = ok(await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData() } }), AuthResultSchema);
    const browser = login(t.h);

    t.h.clock.advance(7 * DAY + 1);

    fail(await t.app.inject({ method: 'GET', url: '/api/me', headers: bearer(miniapp.token) }), 401, 'unauthorized');
    ok(await t.app.inject({ method: 'GET', url: '/api/me', headers: browser.headers }), MeResponseSchema);
  });
});
