// What the provider offers the Settings screen: «log out», «log out everywhere» — on a stubbed HTTP API.
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, setToken, setUnauthorizedHandler } from '../src/api/client';
import { getStats } from '../src/api/endpoints';
import { keys } from '../src/api/queries';
import { AuthProvider, useAuth } from '../src/auth/AuthProvider';
import type { BootOutcome, Habitat } from '../src/auth/bootstrap';
import { SESSION_KEY } from '../src/auth/storage';
import { ToastHost, toast } from '../src/components/Toast';
import { S } from '../src/strings';
import { me, user } from './helpers/fixtures';
import { createTestQueryClient } from './helpers/render';
import { apiError, json, noContent, stubApi, type FakeApi } from './helpers/server';

const TOKEN = 'session-token-0123456789abc';
const NEW_TOKEN = 'fresh-token-0123456789abcdef';
const INIT_DATA = 'query_id=AAE&auth_date=1700000000&hash=29b1f6';

let api: FakeApi;

function Probe() {
  const auth = useAuth();
  const [failure, setFailure] = useState('');
  const run = (action: () => Promise<void>) => () => void action().catch((error: unknown) => setFailure(error instanceof ApiError ? error.code : 'error'));
  return (
    <div>
      <p data-testid="status">{`${auth.status}/${auth.inTelegram ? 'telegram' : 'browser'}/${auth.fatalReason ?? '-'}`}</p>
      <p data-testid="failure">{failure}</p>
      <button type="button" onClick={run(auth.logout)}>
        logout
      </button>
      <button type="button" onClick={run(auth.logoutEverywhere)}>
        everywhere
      </button>
      <button type="button" onClick={run(async () => void (await getStats()))}>
        request
      </button>
      <ToastHost />
    </div>
  );
}

function mount(habitat: Habitat) {
  const client = createTestQueryClient();
  client.setQueryData(keys.stats, { cached: true });
  client.setQueryData(keys.config, { botUsername: 'words_bot', devAuth: false });
  const outcome: BootOutcome = { status: 'authed', habitat, token: TOKEN, me, initData: habitat === 'telegram' ? INIT_DATA : null, toast: null };
  render(
    <QueryClientProvider client={client}>
      <AuthProvider initialOutcome={outcome}>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return client;
}

const status = (): string | null => screen.getByTestId('status').textContent;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/settings');
  toast.dismiss();
  setToken(null);
  setUnauthorizedHandler(null);
  api = stubApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('logout (a browser session)', () => {
  it('ends the session on the server, clears the storage and the cache, and leaves for /', async () => {
    const actor = userEvent.setup();
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
    api.on('POST /api/auth/logout', noContent);
    const client = mount('browser');
    expect(status()).toBe('authed/browser/-');
    expect(client.getQueryData(keys.me)).toEqual(me);

    await actor.click(screen.getByRole('button', { name: 'logout' }));

    await waitFor(() => expect(status()).toBe('anonymous/browser/-'));
    expect(api.of('POST /api/auth/logout').map((request) => request.token)).toEqual([TOKEN]);
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(window.location.pathname).toBe('/');
    // the private cache is gone, the public config stays
    await waitFor(() => expect(client.getQueryData(keys.me)).toBeUndefined());
    expect(client.getQueryData(keys.stats)).toBeUndefined();
    expect(client.getQueryData(keys.config)).toEqual({ botUsername: 'words_bot', devAuth: false });
    // the API client has forgotten the token
    await actor.click(screen.getByRole('button', { name: 'request' }));
    await waitFor(() => expect(api.of('GET /api/stats')).toHaveLength(1));
    expect(api.of('GET /api/stats')[0]?.token).toBeNull();
  });

  it('signs out locally even when the server cannot be reached, and says nothing about an expired session', async () => {
    const actor = userEvent.setup();
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
    api.on('POST /api/auth/logout', () => apiError(401, 'unauthorized'));
    mount('browser');

    await actor.click(screen.getByRole('button', { name: 'logout' }));

    await waitFor(() => expect(status()).toBe('anonymous/browser/-'));
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('failure').textContent).toBe('');
  });
});

describe('logout everywhere', () => {
  it('in a browser: revokes on the server, then signs out like a logout', async () => {
    const actor = userEvent.setup();
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
    api.on('POST /api/auth/logout-all', noContent);
    mount('browser');

    await actor.click(screen.getByRole('button', { name: 'everywhere' }));

    await waitFor(() => expect(status()).toBe('anonymous/browser/-'));
    expect(api.of('POST /api/auth/logout-all').map((request) => request.token)).toEqual([TOKEN]);
    expect(api.of('POST /api/auth/logout')).toHaveLength(0);
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(window.location.pathname).toBe('/');
  });

  it('inside Telegram: signs in again with initData at once and stays', async () => {
    const actor = userEvent.setup();
    api
      .on('POST /api/auth/logout-all', noContent)
      .on('POST /api/auth/telegram', { token: NEW_TOKEN, expiresAt: 1_800_000_000_000, user, settings: { mode: 'random' } })
      .on('GET /api/stats', { ok: true });
    mount('telegram');
    expect(status()).toBe('authed/telegram/-');

    await actor.click(screen.getByRole('button', { name: 'everywhere' }));

    await waitFor(() => expect(api.of('POST /api/auth/telegram')).toHaveLength(1));
    expect(api.of('POST /api/auth/telegram')[0]?.body).toMatchObject({ initData: INIT_DATA });
    await waitFor(() => expect(window.sessionStorage.getItem(SESSION_KEY)).toBe(JSON.stringify({ token: NEW_TOKEN })));
    expect(status()).toBe('authed/telegram/-');
    expect(window.location.pathname).toBe('/settings');
    // the next request carries the new token
    await actor.click(screen.getByRole('button', { name: 'request' }));
    await waitFor(() => expect(api.of('GET /api/stats')[0]?.token).toBe(NEW_TOKEN));
  });

  it('rejects, and changes nothing, when the request fails', async () => {
    const actor = userEvent.setup();
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
    api.on('POST /api/auth/logout-all', () => apiError(429, 'rate_limited'));
    mount('browser');

    await actor.click(screen.getByRole('button', { name: 'everywhere' }));

    await waitFor(() => expect(screen.getByTestId('failure').textContent).toBe('rate_limited'));
    expect(status()).toBe('authed/browser/-');
    expect(window.localStorage.getItem(SESSION_KEY)).toBe(JSON.stringify({ token: TOKEN }));
  });
});

describe('a 401 during use', () => {
  it('in a browser: the session ends with a toast, and the failed request is not retried', async () => {
    const actor = userEvent.setup();
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
    api.on('GET /api/stats', () => apiError(401, 'unauthorized'));
    mount('browser');

    await actor.click(screen.getByRole('button', { name: 'request' }));

    await waitFor(() => expect(status()).toBe('anonymous/browser/-'));
    expect(screen.getByRole('alert').textContent).toBe(S.errors.sessionExpired);
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(api.of('GET /api/stats')).toHaveLength(1);
    expect(screen.getByTestId('failure').textContent).toBe('unauthorized');
  });

  it('inside Telegram: a network failure of the re-login is not fatal — the next request tries again', async () => {
    const actor = userEvent.setup();
    let exchanges = 0;
    api
      .on('GET /api/stats', (request) => (request.token === NEW_TOKEN ? json(200, { ok: true }) : apiError(401, 'unauthorized')))
      .on('POST /api/auth/telegram', () => {
        exchanges += 1;
        if (exchanges === 1) return Promise.reject(new TypeError('Failed to fetch'));
        return json(200, { token: NEW_TOKEN, expiresAt: 1_800_000_000_000, user, settings: { mode: 'random' } });
      });
    mount('telegram');

    await actor.click(screen.getByRole('button', { name: 'request' }));
    await waitFor(() => expect(screen.getByTestId('failure').textContent).toBe('unauthorized'));
    expect(status()).toBe('authed/telegram/-');

    await actor.click(screen.getByRole('button', { name: 'request' }));
    await waitFor(() => expect(api.of('GET /api/stats').map((request) => request.token)).toEqual([TOKEN, TOKEN, NEW_TOKEN]));
    expect(status()).toBe('authed/telegram/-');
    expect(exchanges).toBe(2);
  });
});
