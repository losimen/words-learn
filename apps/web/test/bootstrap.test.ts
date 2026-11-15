import type { AuthResult, MeResponse } from '@words/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, setToken } from '../src/api/client';
import { planBootstrap, runBootstrap, type BootDeps, type BootEnv } from '../src/auth/bootstrap';
import { SESSION_KEY, readSession } from '../src/auth/storage';
import { S } from '../src/strings';
import { me, user } from './helpers/fixtures';

const LINK_TOKEN = 'link-token-0123456789-abcdefghij';
const OLD_TOKEN = 'old-session-token-0123456789';
const NEW_TOKEN = 'new-session-token-0123456789';

const authResult = (token: string): AuthResult => ({ token, expiresAt: 1_800_000_000_000, user, settings: { mode: 'random' } });
const unauthorized = (): ApiError => new ApiError(401, 'unauthorized', 'unauthorized');
const network = (): ApiError => new ApiError(0, 'network', 'offline');

function env(over: Partial<BootEnv> = {}): BootEnv {
  return { isTelegram: false, pathname: '/', hash: '', timezone: 'Europe/Kyiv', ...over };
}

function deps() {
  const api = {
    authTelegram: vi.fn<BootDeps['api']['authTelegram']>(),
    authLink: vi.fn<BootDeps['api']['authLink']>(),
    getMe: vi.fn<BootDeps['api']['getMe']>(),
    logout: vi.fn<BootDeps['api']['logout']>(async () => undefined),
  };
  const telegramInitData = vi.fn<BootDeps['telegramInitData']>(async () => '');
  const replaceUrl = vi.fn<BootDeps['replaceUrl']>();
  return { api, telegramInitData, replaceUrl };
}

/** The Authorization header the API client would send now. */
async function tokenInUse(): Promise<string | undefined> {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  try {
    await apiFetch('GET', '/api/me');
    return (fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>).Authorization;
  } finally {
    vi.unstubAllGlobals();
  }
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  setToken(null);
});

describe('planBootstrap', () => {
  const stored = { token: OLD_TOKEN };

  it('Telegram wins over everything', () => {
    expect(planBootstrap({ isTelegram: true, pathname: '/login', hash: `#token=${LINK_TOKEN}`, stored })).toEqual({ kind: 'telegram' });
  });

  it('/login#token=<20+ characters> is a link login, also with a stored session', () => {
    expect(planBootstrap({ isTelegram: false, pathname: '/login', hash: `#token=${LINK_TOKEN}`, stored: null })).toEqual({ kind: 'link', token: LINK_TOKEN });
    expect(planBootstrap({ isTelegram: false, pathname: '/login', hash: `#token=${LINK_TOKEN}`, stored })).toEqual({ kind: 'link', token: LINK_TOKEN });
    expect(planBootstrap({ isTelegram: false, pathname: '/login', hash: `#token=${'a'.repeat(20)}`, stored: null })).toEqual({ kind: 'link', token: 'a'.repeat(20) });
  });

  it('/login with a short or missing token falls through', () => {
    expect(planBootstrap({ isTelegram: false, pathname: '/login', hash: `#token=${'a'.repeat(19)}`, stored: null })).toEqual({ kind: 'anonymous' });
    expect(planBootstrap({ isTelegram: false, pathname: '/login', hash: '', stored: null })).toEqual({ kind: 'anonymous' });
    expect(planBootstrap({ isTelegram: false, pathname: '/login', hash: '#token=short', stored })).toEqual({ kind: 'stored', token: OLD_TOKEN });
  });

  it('ignores a token in the fragment of another path', () => {
    expect(planBootstrap({ isTelegram: false, pathname: '/', hash: `#token=${LINK_TOKEN}`, stored: null })).toEqual({ kind: 'anonymous' });
    expect(planBootstrap({ isTelegram: false, pathname: '/words', hash: `#token=${LINK_TOKEN}`, stored })).toEqual({ kind: 'stored', token: OLD_TOKEN });
  });

  it('any stored session is used: the client never judges expiry', () => {
    expect(planBootstrap({ isTelegram: false, pathname: '/', hash: '', stored })).toEqual({ kind: 'stored', token: OLD_TOKEN });
    expect(planBootstrap({ isTelegram: false, pathname: '/settings', hash: '', stored: { token: 'x' } })).toEqual({ kind: 'stored', token: 'x' });
  });

  it('nothing → anonymous', () => {
    expect(planBootstrap({ isTelegram: false, pathname: '/', hash: '', stored: null })).toEqual({ kind: 'anonymous' });
  });
});

describe('runBootstrap — browser with a stored session', () => {
  it('checks the token with GET /api/me and ends authed', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.api.getMe.mockResolvedValue(me);

    const outcome = await runBootstrap(env(), d);
    expect(outcome).toEqual({ status: 'authed', habitat: 'browser', token: OLD_TOKEN, me, initData: null, toast: null });
    expect(await tokenInUse()).toBe(`Bearer ${OLD_TOKEN}`);
    expect(readSession('local')).toEqual({ token: OLD_TOKEN });
  });

  it('a 401 from /api/me clears the storage and ends anonymous', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.api.getMe.mockRejectedValue(unauthorized());

    const outcome = await runBootstrap(env(), d);
    expect(outcome).toEqual({ status: 'anonymous', notice: null });
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(await tokenInUse()).toBeUndefined();
  });

  it('a network error keeps the session for a retry', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.api.getMe.mockRejectedValue(network());

    expect(await runBootstrap(env(), d)).toEqual({ status: 'fatal', reason: 'network' });
    expect(readSession('local')).toEqual({ token: OLD_TOKEN });
  });

  it('treats damaged storage as no session', async () => {
    window.localStorage.setItem(SESSION_KEY, '{not json');
    const d = deps();
    expect(await runBootstrap(env(), d)).toEqual({ status: 'anonymous', notice: null });
    expect(d.api.getMe).not.toHaveBeenCalled();
  });
});

describe('runBootstrap — login link', () => {
  const linkEnv = env({ pathname: '/login', hash: `#token=${LINK_TOKEN}` });

  it('takes the token out of the address bar first, exchanges it, stores the session and reports whose account it is', async () => {
    const d = deps();
    d.replaceUrl.mockImplementation(() => {
      // the first URL rewrite happens before any request
      if (d.replaceUrl.mock.calls.length === 1) expect(d.api.authLink).not.toHaveBeenCalled();
    });
    d.api.authLink.mockResolvedValue(authResult(NEW_TOKEN));

    const outcome = await runBootstrap(linkEnv, d);
    expect(d.replaceUrl.mock.calls).toEqual([['/login'], ['/']]);
    expect(d.api.authLink).toHaveBeenCalledWith({ token: LINK_TOKEN, timezone: 'Europe/Kyiv' });
    expect(d.api.logout).not.toHaveBeenCalled();
    expect(outcome).toEqual({ status: 'authed', habitat: 'browser', token: NEW_TOKEN, me, initData: null, toast: S.landing.signedIn('Test') });
    expect(window.localStorage.getItem(SESSION_KEY)).toBe(JSON.stringify({ token: NEW_TOKEN }));
    expect(await tokenInUse()).toBe(`Bearer ${NEW_TOKEN}`);
  });

  it('with a stored session: exchanges the link, then logs the OLD token out, and stores only the new { token }', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.api.authLink.mockResolvedValue(authResult(NEW_TOKEN));
    d.api.logout.mockRejectedValue(network()); // errors of this logout are ignored

    const outcome = await runBootstrap(linkEnv, d);
    expect(outcome.status).toBe('authed');
    expect(d.api.logout).toHaveBeenCalledTimes(1);
    expect(d.api.logout).toHaveBeenCalledWith(OLD_TOKEN);
    expect(d.api.authLink.mock.invocationCallOrder[0]).toBeLessThan(d.api.logout.mock.invocationCallOrder[0] ?? 0);
    expect(window.localStorage.getItem(SESSION_KEY)).toBe(JSON.stringify({ token: NEW_TOKEN }));
    expect(d.api.getMe).not.toHaveBeenCalled();
    expect(await tokenInUse()).toBe(`Bearer ${NEW_TOKEN}`);
  });

  it('a rejected link calls no logout and continues with the stored session, saying so in a toast', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.api.authLink.mockRejectedValue(unauthorized());
    d.api.getMe.mockResolvedValue(me);

    const outcome = await runBootstrap(linkEnv, d);
    expect(outcome).toEqual({ status: 'authed', habitat: 'browser', token: OLD_TOKEN, me, initData: null, toast: S.landing.linkInvalid });
    expect(d.api.logout).not.toHaveBeenCalled();
    expect(readSession('local')).toEqual({ token: OLD_TOKEN });
    expect(d.replaceUrl).toHaveBeenLastCalledWith('/');
  });

  it('a rejected link without a stored session ends anonymous with the notice', async () => {
    const d = deps();
    d.api.authLink.mockRejectedValue(unauthorized());

    expect(await runBootstrap(linkEnv, d)).toEqual({ status: 'anonymous', notice: S.landing.linkInvalid });
    expect(d.api.logout).not.toHaveBeenCalled();
    expect(d.api.getMe).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('a rejected link whose stored session has expired too ends anonymous with the notice', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.api.authLink.mockRejectedValue(unauthorized());
    d.api.getMe.mockRejectedValue(unauthorized());

    expect(await runBootstrap(linkEnv, d)).toEqual({ status: 'anonymous', notice: S.landing.linkInvalid });
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('a network failure of the exchange is retryable and leaves a stored session alone', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.api.authLink.mockRejectedValue(network());

    expect(await runBootstrap(linkEnv, d)).toEqual({ status: 'fatal', reason: 'network' });
    expect(readSession('local')).toEqual({ token: OLD_TOKEN });
    expect(d.api.logout).not.toHaveBeenCalled();
  });
});

describe('runBootstrap — Telegram', () => {
  const tgEnv = env({ isTelegram: true, hash: '#tgWebAppVersion=8.0' });

  it('exchanges initData, keeps the token in sessionStorage and never in localStorage', async () => {
    const d = deps();
    d.telegramInitData.mockResolvedValue('query_id=AAE&hash=00');
    d.api.authTelegram.mockResolvedValue(authResult(NEW_TOKEN));

    const outcome = await runBootstrap(tgEnv, d);
    expect(d.telegramInitData).toHaveBeenCalledWith('#tgWebAppVersion=8.0');
    expect(d.api.authTelegram).toHaveBeenCalledWith({ initData: 'query_id=AAE&hash=00', timezone: 'Europe/Kyiv' });
    expect(outcome).toEqual({ status: 'authed', habitat: 'telegram', token: NEW_TOKEN, me, initData: 'query_id=AAE&hash=00', toast: null });
    expect(window.sessionStorage.getItem(SESSION_KEY)).toBe(JSON.stringify({ token: NEW_TOKEN }));
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(d.replaceUrl).not.toHaveBeenCalled();
  });

  it('a rejected exchange falls back to the token of this webview', async () => {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.telegramInitData.mockResolvedValue('stale-init-data');
    d.api.authTelegram.mockRejectedValue(unauthorized());
    d.api.getMe.mockResolvedValue(me as MeResponse);

    const outcome = await runBootstrap(tgEnv, d);
    expect(outcome).toEqual({ status: 'authed', habitat: 'telegram', token: OLD_TOKEN, me, initData: 'stale-init-data', toast: null });
    expect(await tokenInUse()).toBe(`Bearer ${OLD_TOKEN}`);
  });

  it('a rejected exchange without a usable token is fatal: the Mini App must be reopened', async () => {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.telegramInitData.mockResolvedValue('stale-init-data');
    d.api.authTelegram.mockRejectedValue(unauthorized());
    d.api.getMe.mockRejectedValue(unauthorized());

    expect(await runBootstrap(tgEnv, d)).toEqual({ status: 'fatal', reason: 'session' });
    expect(window.sessionStorage.getItem(SESSION_KEY)).toBeNull();

    const fresh = deps();
    fresh.telegramInitData.mockResolvedValue('stale-init-data');
    fresh.api.authTelegram.mockRejectedValue(unauthorized());
    expect(await runBootstrap(tgEnv, fresh)).toEqual({ status: 'fatal', reason: 'session' });
    expect(fresh.api.getMe).not.toHaveBeenCalled();
  });

  it('a network failure of the exchange can be retried', async () => {
    const d = deps();
    d.telegramInitData.mockResolvedValue('init-data');
    d.api.authTelegram.mockRejectedValue(network());
    expect(await runBootstrap(tgEnv, d)).toEqual({ status: 'fatal', reason: 'network' });
  });

  it('empty initData falls through to the browser rules', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: OLD_TOKEN }));
    const d = deps();
    d.telegramInitData.mockResolvedValue('');
    d.api.getMe.mockResolvedValue(me);

    const outcome = await runBootstrap(tgEnv, d);
    expect(d.api.authTelegram).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ status: 'authed', habitat: 'browser', token: OLD_TOKEN });

    window.localStorage.clear();
    const link = deps();
    link.api.authLink.mockResolvedValue(authResult(NEW_TOKEN));
    const viaLink = await runBootstrap(env({ isTelegram: true, pathname: '/login', hash: `#token=${LINK_TOKEN}` }), link);
    expect(viaLink).toMatchObject({ status: 'authed', habitat: 'browser', token: NEW_TOKEN });
  });
});

describe('runBootstrap — nothing', () => {
  it('ends anonymous without any request', async () => {
    const d = deps();
    expect(await runBootstrap(env(), d)).toEqual({ status: 'anonymous', notice: null });
    expect(d.api.getMe).not.toHaveBeenCalled();
    expect(d.replaceUrl).not.toHaveBeenCalled();
  });

  it('leaves /login when there is no usable token in the fragment', async () => {
    const d = deps();
    expect(await runBootstrap(env({ pathname: '/login', hash: '#token=short' }), d)).toEqual({ status: 'anonymous', notice: null });
    expect(d.replaceUrl).toHaveBeenCalledWith('/');
  });
});
