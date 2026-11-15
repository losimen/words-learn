// The Settings screen on a stubbed HTTP API: the mode, the help, the way to the bot, the two ways of signing out.
import { HELP_SECTIONS, MODE_ORDER, modeHint, modeLabel, type AuthResult, type Mode } from '@words/core';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keys } from '../src/api/queries';
import { useAuth } from '../src/auth/AuthProvider';
import { SESSION_KEY } from '../src/auth/storage';
import { haptic, openTelegramLink } from '../src/env/telegram';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { S } from '../src/strings';
import { me, user as testUser } from './helpers/fixtures';
import { TEST_TOKEN, renderApp, type RenderAppOptions } from './helpers/render';
import { apiError, json, noContent, stubApi, type FakeApi } from './helpers/server';

vi.mock('../src/env/telegram', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/env/telegram')>()),
  haptic: vi.fn(),
  openTelegramLink: vi.fn(() => false),
}));

const FRESH_TOKEN = 'fresh-token-0123456789abcdef';
const authResult = (token: string): AuthResult => ({ token, expiresAt: 1_800_000_000_000, user: testUser, settings: { mode: 'random' } });

let api: FakeApi;

const radio = (mode: Mode): HTMLInputElement => screen.getByRole('radio', { name: modeLabel(mode, 'de', 'uk') }) as HTMLInputElement;
const checked = (): Mode[] => MODE_ORDER.filter((mode) => radio(mode).checked);
const stored = (kind: 'local' | 'session'): string | null => (kind === 'local' ? window.localStorage : window.sessionStorage).getItem(SESSION_KEY);

/**
 * Clicks a link and tells whether the browser would have followed it. Observed at the document — after React's own
 * handler has run — and stopped there, because jsdom cannot navigate.
 */
async function clickLink(user: ReturnType<typeof userEvent.setup>, link: HTMLElement): Promise<boolean> {
  let followed = false;
  const observe = (event: MouseEvent): void => {
    followed = !event.defaultPrevented;
    event.preventDefault();
  };
  document.addEventListener('click', observe, { once: true });
  await user.click(link);
  document.removeEventListener('click', observe);
  return followed;
}

/** As in the app (AuthGate): the screen is there only while a session is, and the status is what the gate goes by. */
function Gate() {
  const { status } = useAuth();
  return (
    <>
      {status === 'authed' && <SettingsScreen />}
      <output aria-label="auth">{status}</output>
    </>
  );
}

function open(options: RenderAppOptions = {}) {
  return renderApp(<Gate />, { path: '/settings', ...options });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.mocked(haptic).mockClear();
  vi.mocked(openTelegramLink).mockReset().mockReturnValue(false);
  api = stubApi()
    .on('GET /api/me', me)
    .on('GET /api/config', { botUsername: 'words_bot', devAuth: false })
    .on('PATCH /api/settings', (request) => json(200, { settings: request.body }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('mode', () => {
  it('[P17] shows the three modes in order, each with its explanation, and the current one selected', async () => {
    open();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(S.settings.title);
    const group = screen.getByRole('radiogroup', { name: S.settings.modeTitle });
    const radios = within(group).getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((item) => item.value)).toEqual([...MODE_ORDER]);
    for (const mode of MODE_ORDER) {
      const item = radio(mode);
      expect(document.getElementById(item.getAttribute('aria-describedby') ?? '')?.textContent).toBe(modeHint(mode, 'de', 'uk'));
      expect(item.closest('label')?.textContent).toBe(`${modeLabel(mode, 'de', 'uk')}${modeHint(mode, 'de', 'uk')}`);
    }
    expect(checked()).toEqual(['random']); // the mode of fixtures.me
    expect(screen.getByText(S.settings.modeNote)).not.toBeNull();
  });

  it('[P17] choosing another mode sends PATCH /api/settings, moves the mark and says «Режим змінено.»', async () => {
    const user = userEvent.setup();
    const view = open();

    await user.click(radio('native_to_foreign'));

    expect(await screen.findByText(S.settings.modeChanged)).not.toBeNull();
    expect(api.of('PATCH /api/settings').map((request) => [request.body, request.token])).toEqual([[{ mode: 'native_to_foreign' }, TEST_TOKEN]]);
    expect(checked()).toEqual(['native_to_foreign']);
    expect(view.client.getQueryData(keys.me)).toEqual({ ...me, settings: { mode: 'native_to_foreign' } });
    expect(haptic).toHaveBeenCalledWith('selection');

    // choosing the mode that is already set asks nothing
    await user.click(radio('native_to_foreign'));
    expect(api.of('PATCH /api/settings')).toHaveLength(1);
  });

  it('the mark follows a mode that was changed in the bot', async () => {
    const view = open();
    view.client.setQueryData(keys.me, { ...me, settings: { mode: 'foreign_to_native' } });
    await waitFor(() => expect(checked()).toEqual(['foreign_to_native']));
  });

  it('a change that fails is reported and the mark returns to the saved mode', async () => {
    const user = userEvent.setup();
    api.on('PATCH /api/settings', () => apiError(429, 'rate_limited'));
    open();

    await user.click(radio('foreign_to_native'));

    expect((await screen.findByText(S.errors.rateLimited)).parentElement?.getAttribute('role')).toBe('alert');
    expect(checked()).toEqual(['random']);
    expect(screen.queryByText(S.settings.modeChanged)).toBeNull();
  });

  it('while a change is on its way the choice already shows, and another one is not sent', async () => {
    const user = userEvent.setup();
    let answer: (response: Response) => void = () => undefined;
    api.on('PATCH /api/settings', () => new Promise<Response>((resolve) => (answer = resolve)));
    open();

    await user.click(radio('foreign_to_native'));
    expect(checked()).toEqual(['foreign_to_native']);
    await user.click(radio('native_to_foreign'));
    expect(api.of('PATCH /api/settings')).toHaveLength(1);
    expect(checked()).toEqual(['foreign_to_native']);

    answer(json(200, { settings: { mode: 'foreign_to_native' } }));
    expect(await screen.findByText(S.settings.modeChanged)).not.toBeNull();
    expect(checked()).toEqual(['foreign_to_native']);
  });
});

describe('help', () => {
  it('[P19] renders the eight shared help sections as <details>, followed by the tip about the helper keys', async () => {
    const user = userEvent.setup();
    const view = open();

    const section = screen.getByRole('heading', { name: S.settings.helpTitle }).closest('section') as HTMLElement;
    const details = [...section.querySelectorAll('details')];
    expect(details).toHaveLength(8);
    expect(details.map((item) => item.querySelector('summary')?.textContent)).toEqual(HELP_SECTIONS.map((help) => help.title));
    // the body is the shared text, character for character (the separator `---` is only kept from breaking)
    expect(details.map((item) => item.querySelector('p')?.textContent)).toEqual(HELP_SECTIONS.map((help) => help.body));
    expect(details.every((item) => !item.open)).toBe(true);
    expect(within(section).getByText(S.settings.helpKeysTip)).not.toBeNull();
    expect(view.container.querySelectorAll('details')).toHaveLength(8);

    const first = details[0] as HTMLDetailsElement;
    await user.click(first.querySelector('summary') as HTMLElement);
    expect(first.open).toBe(true);
  });
});

describe('the bot', () => {
  it('links to the bot by its username; outside Telegram it is an ordinary link', async () => {
    const user = userEvent.setup();
    open();

    const link = (await screen.findByRole('link', { name: S.settings.openBot('words_bot') })) as HTMLAnchorElement;
    expect(link.href).toBe('https://t.me/words_bot');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(screen.getByText(S.settings.botTitle)).not.toBeNull();
    expect(screen.getByText(S.settings.botBody)).not.toBeNull();

    const followed = await clickLink(user, link);
    expect(openTelegramLink).toHaveBeenCalledWith('https://t.me/words_bot');
    expect(followed).toBe(true); // the browser follows the link
  });

  it('inside Telegram the chat is opened by the client itself', async () => {
    const user = userEvent.setup();
    vi.mocked(openTelegramLink).mockReturnValue(true);
    open({ habitat: 'telegram' });

    const link = await screen.findByRole('link', { name: S.settings.openBot('words_bot') });
    const followed = await clickLink(user, link);

    expect(openTelegramLink).toHaveBeenCalledWith('https://t.me/words_bot');
    expect(followed).toBe(false); // nothing is left for the webview to navigate to
  });

  it('is hidden while the bot is unknown, and the config is asked again when the screen is opened later', async () => {
    function Tab() {
      const [shown, setShown] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setShown(!shown)}>
            tab
          </button>
          {shown && <SettingsScreen />}
        </>
      );
    }
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    api.on('GET /api/config', { botUsername: null, devAuth: false });
    renderApp(<Tab />, { path: '/settings' });

    await waitFor(() => expect(api.of('GET /api/config')).toHaveLength(1));
    expect(screen.queryByText(S.settings.botTitle)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('button', { name: S.settings.logoutAll })).not.toBeNull(); // everything else is there

    // the bot has finished starting; the user comes back to the screen a little later
    api.on('GET /api/config', { botUsername: 'words_bot', devAuth: false });
    await user.click(screen.getByRole('button', { name: 'tab' }));
    vi.advanceTimersByTime(6_000);
    await user.click(screen.getByRole('button', { name: 'tab' }));

    expect(await screen.findByRole('link', { name: S.settings.openBot('words_bot') })).not.toBeNull();
    expect(api.of('GET /api/config')).toHaveLength(2);
  });
});

describe('account', () => {
  it('names the account', () => {
    open();
    expect(screen.getByText(S.settings.accountTitle)).not.toBeNull();
    expect(screen.getByText(S.settings.account('Test', 'tester'))).not.toBeNull();
    expect(screen.getByText(S.settings.logoutAllHint)).not.toBeNull();
  });

  it('«Вийти» ends this session on the server and clears the storage and the cache', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TEST_TOKEN }));
    api.on('POST /api/auth/logout', noContent);
    const view = open();

    await user.click(screen.getByRole('button', { name: S.settings.logout }));

    await waitFor(() => expect(screen.getByLabelText('auth').textContent).toBe('anonymous'));
    expect(api.of('POST /api/auth/logout').map((request) => request.token)).toEqual([TEST_TOKEN]);
    expect(api.of('POST /api/auth/logout-all')).toHaveLength(0);
    expect(stored('local')).toBeNull();
    expect(view.client.getQueryData(keys.me)).toBeUndefined();
  });

  it('«Вийти» is not rendered when the app was launched by Telegram', () => {
    open({ habitat: 'telegram' });
    expect(screen.queryByRole('button', { name: S.settings.logout })).toBeNull();
    expect(screen.getByRole('button', { name: S.settings.logoutAll })).not.toBeNull();
  });

  it('[P23] «Вийти на всіх пристроях» calls POST /api/auth/logout-all; in a browser the session is then gone here too', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TEST_TOKEN }));
    api.on('POST /api/auth/logout-all', noContent);
    const view = open();

    await user.click(screen.getByRole('button', { name: S.settings.logoutAll }));

    expect(await screen.findByText(S.settings.logoutAllDone)).not.toBeNull();
    expect(api.of('POST /api/auth/logout-all').map((request) => [request.token, request.body])).toEqual([[TEST_TOKEN, undefined]]);
    expect(api.of('POST /api/auth/logout')).toHaveLength(0);
    expect(screen.getByLabelText('auth').textContent).toBe('anonymous');
    expect(stored('local')).toBeNull();
    expect(view.client.getQueryData(keys.me)).toBeUndefined();
  });

  it('[P23] inside Telegram «Вийти на всіх пристроях» signs in again with initData at once and stays on the screen', async () => {
    const user = userEvent.setup();
    api.on('POST /api/auth/logout-all', noContent).on('POST /api/auth/telegram', authResult(FRESH_TOKEN));
    open({ habitat: 'telegram' });

    await user.click(screen.getByRole('button', { name: S.settings.logoutAll }));

    expect(await screen.findByText(S.settings.logoutAllDone)).not.toBeNull();
    expect(api.of('POST /api/auth/logout-all').map((request) => request.token)).toEqual([TEST_TOKEN]);
    expect(api.of('POST /api/auth/telegram')).toHaveLength(1);
    expect(screen.getByLabelText('auth').textContent).toBe('authed');
    expect(stored('session')).toBe(JSON.stringify({ token: FRESH_TOKEN }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(S.settings.title);
    expect((screen.getByRole('button', { name: S.settings.logoutAll }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('when signing out everywhere fails, a toast says so and the session stays', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TEST_TOKEN }));
    api.on('POST /api/auth/logout-all', () => Promise.reject(new TypeError('Failed to fetch')));
    open();

    await user.click(screen.getByRole('button', { name: S.settings.logoutAll }));

    expect((await screen.findByText(S.errors.network)).parentElement?.getAttribute('role')).toBe('alert');
    expect(screen.getByLabelText('auth').textContent).toBe('authed');
    expect(stored('local')).not.toBeNull();
    expect(screen.queryByText(S.settings.logoutAllDone)).toBeNull();
    expect((screen.getByRole('button', { name: S.settings.logoutAll }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('while one sign-out is in flight its button is busy and the other one waits', async () => {
    const user = userEvent.setup();
    api.on('POST /api/auth/logout-all', () => new Promise<Response>(() => undefined));
    open();

    await user.click(screen.getByRole('button', { name: S.settings.logoutAll }));

    const all = screen.getByRole('button', { name: S.settings.logoutAll }) as HTMLButtonElement;
    expect(all.getAttribute('aria-busy')).toBe('true');
    expect(all.disabled).toBe(true);
    expect((screen.getByRole('button', { name: S.settings.logout }) as HTMLButtonElement).disabled).toBe(true);
  });
});
