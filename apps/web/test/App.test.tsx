// The whole app on a stubbed HTTP API: bootstrap → gate → Landing or Shell, and what a 401 does during use.
import type { AuthResult } from '@words/core';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { setToken, setUnauthorizedHandler } from '../src/api/client';
import { SESSION_KEY } from '../src/auth/storage';
import { toast } from '../src/components/Toast';
import { S } from '../src/strings';
import { card, cardPage, idle, me, stats, user } from './helpers/fixtures';
import { apiError, noContent, stubApi, type FakeApi } from './helpers/server';

const TOKEN = 'browser-token-0123456789abc';
const NEW_TOKEN = 'fresh-token-0123456789abcdef';
const LINK_TOKEN = 'link-token-0123456789-abcdefghij';
const INIT_DATA = 'query_id=AAE&auth_date=1700000000&hash=29b1f6';

const authResult = (token: string): AuthResult => ({ token, expiresAt: 1_800_000_000_000, user, settings: { mode: 'random' } });
const stored = (kind: 'local' | 'session'): string | null => (kind === 'local' ? window.localStorage : window.sessionStorage).getItem(SESSION_KEY);

let api: FakeApi;

function open(url: string): void {
  window.history.replaceState(null, '', url);
  render(<App />);
}

/** jsdom never loads the Telegram script: fail it, as a blocked telegram.org would. */
async function failTelegramSdk(): Promise<void> {
  const script = await waitFor(() => {
    const found = document.head.querySelector('script[src*="telegram-web-app.js"]');
    if (!found) throw new Error('the SDK script was not injected');
    return found;
  });
  act(() => {
    script.dispatchEvent(new Event('error'));
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  delete window.TelegramWebviewProxy;
  delete window.Telegram;
  document.head.querySelectorAll('script').forEach((script) => script.remove());
  toast.dismiss();
  setToken(null);
  setUnauthorizedHandler(null);
  api = stubApi()
    .on('GET /api/config', { botUsername: 'words_bot', devAuth: false })
    .on('GET /api/training', idle())
    .on('GET /api/cards', cardPage([card()]))
    .on('GET /api/cards/last-add', { lastAdd: null })
    .on('GET /api/stats', stats());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('not signed in', () => {
  it('every path shows the Landing: wordmark, tagline, the three steps and the bot deep link', async () => {
    open('/words');

    const link = (await screen.findByRole('link', { name: S.landing.openBot })) as HTMLAnchorElement;
    expect(link.href).toBe('https://t.me/words_bot?start=web');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(S.appName);
    expect(screen.getByText(S.landing.tagline)).not.toBeNull();
    expect(screen.getByText(S.landing.howTitle)).not.toBeNull();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(S.landing.steps.map((step, index) => `${index + 1}${step}`));
    expect(screen.queryByRole('button', { name: S.landing.devLogin })).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    // nothing but the public config was requested
    expect(api.requests.map((request) => `${request.method} ${request.path}`)).toEqual(['GET /api/config']);
    expect(api.requests[0]?.token).toBeNull();
  });

  it('while the bot is unknown: a notice and a retry instead of the button, and the config is asked again every 5 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    api.on('GET /api/config', { botUsername: null, devAuth: false });
    open('/');

    expect(await screen.findByText(S.landing.botUnavailable)).not.toBeNull();
    expect(screen.queryByRole('link', { name: S.landing.openBot })).toBeNull();
    expect(api.of('GET /api/config')).toHaveLength(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(api.of('GET /api/config')).toHaveLength(2);

    api.on('GET /api/config', { botUsername: 'words_bot', devAuth: false });
    await user.click(screen.getByRole('button', { name: S.common.retry }));
    expect(await screen.findByRole('link', { name: S.landing.openBot })).not.toBeNull();
    expect(screen.queryByText(S.landing.botUnavailable)).toBeNull();

    // known now: the polling stops
    const asked = api.of('GET /api/config').length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(api.of('GET /api/config')).toHaveLength(asked);
  });

  it('stops asking for the config after a minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api.on('GET /api/config', { botUsername: null, devAuth: false });
    open('/');
    await screen.findByText(S.landing.botUnavailable);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    const asked = api.of('GET /api/config').length;
    expect(asked).toBeGreaterThanOrEqual(12);
    expect(asked).toBeLessThanOrEqual(13);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(api.of('GET /api/config')).toHaveLength(asked);
  });

  it('a failing config request shows the same notice', async () => {
    api.on('GET /api/config', () => apiError(500, 'internal'));
    open('/');
    expect(await screen.findByText(S.landing.botUnavailable)).not.toBeNull();
    expect(screen.getByRole('button', { name: S.common.retry })).not.toBeNull();
  });

  it('development login: the button appears with config.devAuth and signs in like a browser session', async () => {
    const user = userEvent.setup();
    api.on('GET /api/config', { botUsername: null, devAuth: true }).on('POST /api/auth/dev', authResult(TOKEN));
    open('/');

    await user.click(await screen.findByRole('button', { name: S.landing.devLogin }));

    expect(await screen.findByRole('navigation')).not.toBeNull();
    expect(stored('local')).toBe(JSON.stringify({ token: TOKEN }));
    const login = api.of('POST /api/auth/dev')[0];
    expect(login?.body).toEqual({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    expect(login?.token).toBeNull();
    // the app is in use with the new token
    await waitFor(() => expect(api.of('GET /api/training')[0]?.token).toBe(TOKEN));
    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
  });

  it('a failed development login is reported in a toast', async () => {
    const user = userEvent.setup();
    api.on('GET /api/config', { botUsername: 'words_bot', devAuth: true }).on('POST /api/auth/dev', () => apiError(404, 'not_found'));
    open('/');

    await user.click(await screen.findByRole('button', { name: S.landing.devLogin }));
    expect((await screen.findByRole('alert')).textContent).toBe(S.errors.generic);
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(stored('local')).toBeNull();
  });
});

describe('a stored browser session', () => {
  beforeEach(() => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
    api.on('GET /api/me', me);
  });

  it('opens the app: four tabs, the current one marked, and the screen of the path', async () => {
    const user = userEvent.setup();
    open('/words');

    const nav = await screen.findByRole('navigation');
    const tabs = within(nav).getAllByRole('link');
    expect(tabs.map((tab) => tab.textContent)).toEqual([S.tabs.train, S.tabs.words, S.tabs.stats, S.tabs.settings]);
    expect(within(nav).getByRole('link', { name: S.tabs.words }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByRole('link', { name: S.tabs.train }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(S.words.title);
    expect(await screen.findByText(card().foreign)).not.toBeNull();
    expect(api.of('GET /api/me')[0]?.token).toBe(TOKEN);

    await user.click(within(nav).getByRole('link', { name: S.tabs.train }));
    expect(window.location.pathname).toBe('/');
    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(within(nav).getByRole('link', { name: S.tabs.train }).getAttribute('aria-current')).toBe('page');

    await user.click(within(nav).getByRole('link', { name: S.tabs.stats }));
    expect(window.location.pathname).toBe('/stats');
    expect(await screen.findByText(S.stats.streakValue(stats().streakDays))).not.toBeNull();
    await user.click(within(nav).getByRole('link', { name: S.tabs.settings }));
    expect(window.location.pathname).toBe('/settings');
    expect(await screen.findByRole('link', { name: S.settings.openBot('words_bot') })).not.toBeNull();
    expect(screen.getByRole('button', { name: S.settings.logout })).not.toBeNull();
  });

  it('redirects an unknown path, and /login without a token, to /', async () => {
    open('/nope');
    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(window.location.pathname).toBe('/');

    cleanup();
    open('/login');
    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(window.location.pathname).toBe('/');
  });

  it('a 401 from /api/me clears the storage and shows the Landing', async () => {
    api.on('GET /api/me', () => apiError(401, 'unauthorized'));
    open('/stats');

    expect(await screen.findByRole('link', { name: S.landing.openBot })).not.toBeNull();
    expect(stored('local')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('a network error keeps the session and offers a retry', async () => {
    const user = userEvent.setup();
    api.on('GET /api/me', () => Promise.reject(new TypeError('Failed to fetch')));
    open('/');

    expect(await screen.findByText(S.errors.network)).not.toBeNull();
    expect(stored('local')).toBe(JSON.stringify({ token: TOKEN }));

    api.on('GET /api/me', me);
    await user.click(screen.getByRole('button', { name: S.common.retry }));
    expect(await screen.findByRole('navigation')).not.toBeNull();
  });

  it('a 401 during use ends the session: storage cleared, Landing, a toast', async () => {
    api.on('GET /api/training', () => apiError(401, 'unauthorized'));
    open('/');

    expect(await screen.findByRole('link', { name: S.landing.openBot })).not.toBeNull();
    expect(screen.getByRole('alert').textContent).toBe(S.errors.sessionExpired);
    expect(stored('local')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});

describe('a login link', () => {
  it('redeems /login#token=…, stores the session, goes to / and says whose account it is', async () => {
    api.on('POST /api/auth/link', authResult(NEW_TOKEN));
    open(`/login#token=${LINK_TOKEN}`);

    expect(screen.getByText(S.landing.signingIn)).not.toBeNull(); // the splash, while the link is redeemed
    expect(await screen.findByRole('navigation')).not.toBeNull();
    expect(screen.getByText(S.landing.signedIn('Test')).parentElement?.getAttribute('role')).toBe('status');
    expect(window.location.pathname).toBe('/');
    expect(window.location.hash).toBe('');
    expect(stored('local')).toBe(JSON.stringify({ token: NEW_TOKEN }));
    expect(api.of('POST /api/auth/link')[0]?.body).toMatchObject({ token: LINK_TOKEN });
    expect(api.of('POST /api/auth/logout')).toHaveLength(0);
  });

  it('replaces a stored session and logs the old one out on the server', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
    api.on('POST /api/auth/link', authResult(NEW_TOKEN)).on('POST /api/auth/logout', noContent);
    open(`/login#token=${LINK_TOKEN}`);

    expect(await screen.findByRole('navigation')).not.toBeNull();
    expect(api.of('POST /api/auth/logout').map((request) => request.token)).toEqual([TOKEN]);
    expect(stored('local')).toBe(JSON.stringify({ token: NEW_TOKEN }));
    await waitFor(() => expect(api.of('GET /api/training')[0]?.token).toBe(NEW_TOKEN));
  });

  it('a dead link shows the Landing with the notice', async () => {
    api.on('POST /api/auth/link', () => apiError(401, 'unauthorized'));
    open(`/login#token=${LINK_TOKEN}`);

    expect((await screen.findByRole('alert')).textContent).toBe(S.landing.linkInvalid);
    expect(screen.getByRole('link', { name: S.landing.openBot })).not.toBeNull();
    expect(window.location.pathname).toBe('/');
    expect(window.location.hash).toBe('');
  });

  it('a dead link with a valid stored session keeps that session and says so in a toast', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
    api.on('POST /api/auth/link', () => apiError(401, 'unauthorized')).on('GET /api/me', me);
    open(`/login#token=${LINK_TOKEN}`);

    expect(await screen.findByRole('navigation')).not.toBeNull();
    expect(screen.getByText(S.landing.linkInvalid).parentElement?.getAttribute('role')).toBe('status');
    expect(stored('local')).toBe(JSON.stringify({ token: TOKEN }));
    expect(api.of('POST /api/auth/logout')).toHaveLength(0);
  });
});

describe('inside Telegram', () => {
  const launch = `/#tgWebAppData=${encodeURIComponent(INIT_DATA)}&tgWebAppVersion=8.0`;

  it('exchanges initData (from the fragment when the SDK is unreachable) and keeps the session out of localStorage', async () => {
    api.on('POST /api/auth/telegram', authResult(TOKEN));
    open(launch);
    expect(screen.getByText(S.landing.signingIn)).not.toBeNull();
    await failTelegramSdk();

    expect(await screen.findByRole('navigation')).not.toBeNull();
    expect(api.of('POST /api/auth/telegram')[0]?.body).toMatchObject({ initData: INIT_DATA });
    expect(stored('session')).toBe(JSON.stringify({ token: TOKEN }));
    expect(stored('local')).toBeNull();
    // the launch parameters were not touched before the exchange
    expect(api.of('GET /api/me')).toHaveLength(0);
  });

  it('a 401 during use repeats the exchange once and retries the request', async () => {
    let rejected = 0;
    api
      .on('POST /api/auth/telegram', () => new Response(JSON.stringify(authResult(api.of('POST /api/auth/telegram').length === 1 ? TOKEN : NEW_TOKEN)), { status: 200 }))
      .on('GET /api/training', (request) => {
        if (request.token === NEW_TOKEN) return new Response(JSON.stringify(idle()), { status: 200 });
        rejected += 1;
        return apiError(401, 'unauthorized');
      });
    open(launch);
    await failTelegramSdk();

    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(rejected).toBe(1);
    expect(api.of('POST /api/auth/telegram')).toHaveLength(2);
    expect(api.of('GET /api/training').map((request) => request.token)).toEqual([TOKEN, NEW_TOKEN]);
    expect(stored('session')).toBe(JSON.stringify({ token: NEW_TOKEN }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('when the exchange is refused during use: «Сесія завершилась. Закрий і відкрий…» with a close button', async () => {
    let exchanges = 0;
    api
      .on('POST /api/auth/telegram', () => {
        exchanges += 1;
        return exchanges === 1 ? new Response(JSON.stringify(authResult(TOKEN)), { status: 200 }) : apiError(401, 'unauthorized');
      })
      .on('GET /api/training', () => apiError(401, 'unauthorized'));
    open(launch);
    await failTelegramSdk();

    expect(await screen.findByText(S.errors.sessionExpiredTelegram)).not.toBeNull();
    expect(screen.getByRole('button', { name: S.common.close })).not.toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(stored('session')).toBeNull();
  });

  it('a refused exchange at launch is fatal too', async () => {
    api.on('POST /api/auth/telegram', () => apiError(401, 'unauthorized'));
    open(launch);
    await failTelegramSdk();

    expect(await screen.findByText(S.errors.sessionExpiredTelegram)).not.toBeNull();
    expect(screen.getByRole('button', { name: S.common.close })).not.toBeNull();
  });
});
