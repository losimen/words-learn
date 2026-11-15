import { HealthResponseSchema, LastAddResponseSchema } from '@words/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRateLimiter, RATE_LIMITS, RATE_WINDOW_MS, type RateLimiter } from '../../src/http/rate-limit';
import { createTestApp, fail, login, ok, type Res, type TestApp } from './support';

describe('createRateLimiter', () => {
  let limiter: RateLimiter;
  afterEach(() => {
    limiter.close();
    vi.useRealTimers();
  });

  it('has a window of 60 s and the two limits of 7.7', () => {
    limiter = createRateLimiter();
    expect(RATE_WINDOW_MS).toBe(60_000);
    expect(RATE_LIMITS).toEqual({ auth: 20, user: 240 });
  });

  it('allows `limit` requests per window and refuses the next', () => {
    let now = 1_000_000;
    limiter = createRateLimiter(() => now);

    for (let i = 0; i < 20; i++) expect(limiter.hit('auth', '1.2.3.4').allowed).toBe(true);

    expect(limiter.hit('auth', '1.2.3.4')).toEqual({ allowed: false, retryAfterSec: 60 });
    now += 59_000;
    expect(limiter.hit('auth', '1.2.3.4')).toEqual({ allowed: false, retryAfterSec: 1 });
  });

  it('the window resets after 60 s', () => {
    let now = 1_000_000;
    limiter = createRateLimiter(() => now);
    for (let i = 0; i < 21; i++) limiter.hit('auth', 'a');
    expect(limiter.hit('auth', 'a').allowed).toBe(false);

    now += RATE_WINDOW_MS - 1;
    expect(limiter.hit('auth', 'a').allowed).toBe(false);

    now += 1;
    expect(limiter.hit('auth', 'a')).toEqual({ allowed: true, retryAfterSec: 60 });
    for (let i = 0; i < 19; i++) expect(limiter.hit('auth', 'a').allowed).toBe(true);
    expect(limiter.hit('auth', 'a').allowed).toBe(false);
  });

  it('a window starts with the first request of its key and is fixed: later requests do not extend it', () => {
    let now = 5_000;
    limiter = createRateLimiter(() => now);

    expect(limiter.hit('user', '7').retryAfterSec).toBe(60);
    now += 30_000;
    expect(limiter.hit('user', '7').retryAfterSec).toBe(30);
    now += 29_999;
    expect(limiter.hit('user', '7').retryAfterSec).toBe(1);
    now += 1;
    expect(limiter.hit('user', '7').retryAfterSec).toBe(60);
  });

  it('retryAfterSec is at least 1 and rounds up', () => {
    let now = 0;
    limiter = createRateLimiter(() => now);
    limiter.hit('auth', 'a');

    now = 59_001;
    expect(limiter.hit('auth', 'a').retryAfterSec).toBe(1);
    now = 59_999;
    expect(limiter.hit('auth', 'a').retryAfterSec).toBe(1);
    now = 58_999;
    expect(limiter.hit('auth', 'a').retryAfterSec).toBe(2);
    now = 1;
    expect(limiter.hit('auth', 'a').retryAfterSec).toBe(60);
  });

  it('counts keys and buckets separately', () => {
    limiter = createRateLimiter(() => 0);
    for (let i = 0; i < 20; i++) limiter.hit('auth', '7');
    expect(limiter.hit('auth', '7').allowed).toBe(false);

    expect(limiter.hit('auth', '8').allowed).toBe(true);
    expect(limiter.hit('user', '7').allowed).toBe(true);
  });

  it('the same key in two buckets is two counters', () => {
    limiter = createRateLimiter(() => 0);
    for (let i = 0; i < 240; i++) limiter.hit('user', '127.0.0.1');
    expect(limiter.hit('user', '127.0.0.1').allowed).toBe(false);

    for (let i = 0; i < 20; i++) expect(limiter.hit('auth', '127.0.0.1').allowed).toBe(true);
    expect(limiter.hit('auth', '127.0.0.1').allowed).toBe(false);
  });

  it('the user bucket allows 240 requests', () => {
    limiter = createRateLimiter(() => 0);
    for (let i = 0; i < 240; i++) expect(limiter.hit('user', '7').allowed).toBe(true);
    expect(limiter.hit('user', '7').allowed).toBe(false);
  });

  it('uses Date.now by default', () => {
    vi.useFakeTimers({ now: 1_700_000_000_000 });
    limiter = createRateLimiter();
    for (let i = 0; i < 21; i++) limiter.hit('auth', 'a');
    expect(limiter.hit('auth', 'a').allowed).toBe(false);

    vi.setSystemTime(1_700_000_000_000 + RATE_WINDOW_MS);

    expect(limiter.hit('auth', 'a').allowed).toBe(true);
  });

  it('sweeps with one timer of 60 s that does not keep the process alive; close() stops it', () => {
    vi.useFakeTimers();
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');

    limiter = createRateLimiter();

    expect(vi.getTimerCount()).toBe(1);
    expect(setIntervalSpy).toHaveBeenCalledTimes(1);
    expect(setIntervalSpy.mock.calls[0]?.[1]).toBe(RATE_WINDOW_MS);
    expect(setIntervalSpy.mock.results[0]?.value.hasRef()).toBe(false);

    limiter.close();
    expect(vi.getTimerCount()).toBe(0);
    setIntervalSpy.mockRestore();
  });

  it('the sweep drops only the entries of finished windows', () => {
    vi.useFakeTimers({ now: 0 });
    limiter = createRateLimiter();
    for (let i = 0; i < 20; i++) limiter.hit('auth', 'old');

    // 'young' opens its window 30 s later; the sweep at 60 s must keep it.
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i < 20; i++) limiter.hit('auth', 'young');
    vi.advanceTimersByTime(30_000);

    expect(limiter.hit('auth', 'young')).toEqual({ allowed: false, retryAfterSec: 30 });
    expect(limiter.hit('auth', 'old')).toEqual({ allowed: true, retryAfterSec: 60 });
  });
});

describe('rate limit of the HTTP API', () => {
  let t: TestApp;
  afterEach(() => t.close());

  function expectLimited(res: Res): void {
    const error = fail(res, 429, 'rate_limited');
    expect(error.details).toBeUndefined();
    const retryAfter = Number(res.headers['retry-after']);
    expect(Number.isInteger(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
  }

  it('the 21st POST /api/auth/telegram within a minute from one address -> 429 with Retry-After, /api/health still 200', async () => {
    t = await createTestApp();
    const attempt = (): Promise<Res> => t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: 'not-signed' } });

    for (let i = 0; i < 20; i++) fail(await attempt(), 401, 'unauthorized');

    expectLimited(await attempt());
    expectLimited(await attempt());
    ok(await t.app.inject({ method: 'GET', url: '/api/health' }), HealthResponseSchema);
    expect((await t.app.inject({ method: 'GET', url: '/api/config' })).statusCode).toBe(200);
  });

  it('the three public auth routes share the bucket of an address', async () => {
    t = await createTestApp({ config: { devAuth: true } });
    for (let i = 0; i < 7; i++) {
      await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: 'x' } });
      await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: 'x'.repeat(30) } });
    }
    for (let i = 0; i < 6; i++) expect((await t.app.inject({ method: 'POST', url: '/api/auth/dev', payload: {} })).statusCode).toBe(200);

    expectLimited(await t.app.inject({ method: 'POST', url: '/api/auth/dev', payload: {} }));
    expectLimited(await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: 'x'.repeat(30) } }));
    expectLimited(await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: 'x' } }));
  });

  it('a limited login attempt is not processed', async () => {
    t = await createTestApp();
    const link = t.h.services.auth.issueLoginLink(login(t.h).userId);
    for (let i = 0; i < 20; i++) await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: 'x'.repeat(30) } });

    expectLimited(await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: link.token } }));

    // The link was not consumed by the refused request.
    expect(t.h.services.auth.loginWithLinkToken(link.token).user.id).toBe(7);
  });

  it('another address has its own bucket', async () => {
    t = await createTestApp();
    const attempt = (remoteAddress: string): Promise<Res> =>
      t.app.inject({ method: 'POST', url: '/api/auth/telegram', remoteAddress, payload: { initData: 'x' } });

    for (let i = 0; i < 20; i++) await attempt('10.0.0.1');

    expectLimited(await attempt('10.0.0.1'));
    fail(await attempt('10.0.0.2'), 401, 'unauthorized');
  });

  it('without TRUST_PROXY the socket address counts and X-Forwarded-For is ignored', async () => {
    t = await createTestApp({ config: { trustProxy: false } });
    const attempt = (forwardedFor: string): Promise<Res> =>
      t.app.inject({ method: 'POST', url: '/api/auth/telegram', headers: { 'x-forwarded-for': forwardedFor }, payload: { initData: 'x' } });

    for (let i = 0; i < 20; i++) await attempt(`203.0.113.${i}`);

    expectLimited(await attempt('203.0.113.99'));
  });

  it('with TRUST_PROXY the address the proxy saw counts: exactly one hop is trusted', async () => {
    t = await createTestApp({ config: { trustProxy: true } });
    const attempt = (forwardedFor: string): Promise<Res> =>
      t.app.inject({ method: 'POST', url: '/api/auth/telegram', headers: { 'x-forwarded-for': forwardedFor }, payload: { initData: 'x' } });

    for (let i = 0; i < 20; i++) fail(await attempt('203.0.113.5'), 401, 'unauthorized');
    expectLimited(await attempt('203.0.113.5'));

    // Another client behind the same proxy is not affected.
    fail(await attempt('203.0.113.6'), 401, 'unauthorized');

    // The proxy appends the address it saw as the LAST entry; whatever the client put in front of it is not believed.
    expectLimited(await attempt('198.51.100.1, 203.0.113.5'));
    expectLimited(await attempt('203.0.113.6, 10.0.0.1, 203.0.113.5'));
  });

  it('the 241st bearer request of one user within a minute -> 429; another user -> 200', async () => {
    t = await createTestApp();
    const alice = login(t.h, 7);
    const bob = login(t.h, 8);
    const request = (headers: { authorization: string }): Promise<Res> => t.app.inject({ method: 'GET', url: '/api/cards/last-add', headers });

    for (let i = 0; i < 240; i++) expect((await request(alice.headers)).statusCode).toBe(200);

    expectLimited(await request(alice.headers));
    ok(await request(bob.headers), LastAddResponseSchema);
    ok(await t.app.inject({ method: 'GET', url: '/api/health' }), HealthResponseSchema);
  });

  it('the user bucket follows the user, not the token, and a limited request changes nothing', async () => {
    t = await createTestApp();
    const first = login(t.h, 7);
    const second = login(t.h, 7);
    for (let i = 0; i < 240; i++) await t.app.inject({ method: 'GET', url: '/api/cards/last-add', headers: first.headers });

    expectLimited(await t.app.inject({ method: 'POST', url: '/api/cards', headers: second.headers, payload: { text: 'der Hund --- собака' } }));

    expect(t.h.services.cards.list(7).total).toBe(0);
  });

  it('requests without a valid token do not use up the bucket of a user', async () => {
    t = await createTestApp();
    const user = login(t.h);

    for (let i = 0; i < 300; i++) expect((await t.app.inject({ method: 'GET', url: '/api/me' })).statusCode).toBe(401);

    expect((await t.app.inject({ method: 'GET', url: '/api/me', headers: user.headers })).statusCode).toBe(200);
  });

  it('every app has its own limiter', async () => {
    t = await createTestApp();
    for (let i = 0; i < 21; i++) await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: 'x' } });
    expectLimited(await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: 'x' } }));

    const other = await createTestApp();
    try {
      fail(await other.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: 'x' } }), 401, 'unauthorized');
    } finally {
      await other.close();
    }
  });

  it('buildApp creates one limiter and closes it with the app', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      t = await createTestApp();
      expect(vi.getTimerCount()).toBe(1);

      await t.app.close();

      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
