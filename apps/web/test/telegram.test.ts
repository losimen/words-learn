import type { AuthResult } from '@words/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TelegramWebApp } from '../src/env/telegram';
import { user } from './helpers/fixtures';

const INIT_DATA = 'query_id=AAE&user=%7B%22id%22%3A7%7D&auth_date=1700000000&hash=29b1f6';

/** Module state (the loaded SDK, the BackButton stack) must not leak between tests. */
async function load() {
  vi.resetModules();
  const telegram = await import('../src/env/telegram');
  const theme = await import('../src/env/theme');
  const storage = await import('../src/auth/storage');
  const bootstrap = await import('../src/auth/bootstrap');
  const client = await import('../src/api/client');
  return { telegram, theme, storage, bootstrap, client };
}

/** Telegram's own comparison: numeric, component by component ('7.10' is newer than '7.5'). */
function versionAtLeast(current: string): (wanted: string) => boolean {
  const parts = (version: string): number[] => version.split('.').map(Number);
  return (wanted) => {
    const [have, need] = [parts(current), parts(wanted)];
    for (let i = 0; i < Math.max(have.length, need.length); i += 1) {
      if ((have[i] ?? 0) !== (need[i] ?? 0)) return (have[i] ?? 0) > (need[i] ?? 0);
    }
    return true;
  };
}

function fakeWebApp(over: Partial<TelegramWebApp> = {}): TelegramWebApp {
  return {
    initData: INIT_DATA,
    colorScheme: 'dark',
    isVersionAtLeast: vi.fn(versionAtLeast('7.5')),
    ready: vi.fn(),
    expand: vi.fn(),
    close: vi.fn(),
    onEvent: vi.fn(),
    setHeaderColor: vi.fn(),
    setBackgroundColor: vi.fn(),
    setBottomBarColor: vi.fn(),
    disableVerticalSwipes: vi.fn(),
    openTelegramLink: vi.fn(),
    hideKeyboard: vi.fn(),
    HapticFeedback: { notificationOccurred: vi.fn(), selectionChanged: vi.fn(), impactOccurred: vi.fn() },
    BackButton: { show: vi.fn(), hide: vi.fn(), onClick: vi.fn(), offClick: vi.fn() },
    ...over,
  };
}

/** The <script> the loader injected. */
const sdkScript = (): HTMLScriptElement | null => document.head.querySelector<HTMLScriptElement>('script[src*="telegram-web-app.js"]');

function setHash(hash: string): void {
  window.history.replaceState(null, '', `/${hash}`);
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  setHash('');
  delete window.TelegramWebviewProxy;
  delete window.Telegram;
  document.head.querySelectorAll('script').forEach((script) => script.remove());
  document.documentElement.removeAttribute('style');
  document.documentElement.dataset.scheme = 'light';
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('isTelegramLaunch', () => {
  it('detects tgWebAppData in the fragment and leaves the flag', async () => {
    const { telegram } = await load();
    setHash(`#tgWebAppData=${encodeURIComponent(INIT_DATA)}&tgWebAppVersion=8.0`);
    expect(telegram.isTelegramLaunch()).toBe(true);
    expect(window.sessionStorage.getItem('words.tg')).toBe('1');
  });

  it('detects tgWebAppVersion alone', async () => {
    const { telegram } = await load();
    setHash('#tgWebAppVersion=8.0&tgWebAppPlatform=ios');
    expect(telegram.isTelegramLaunch()).toBe(true);
  });

  it('detects the sessionStorage flag after a reload that lost the fragment', async () => {
    const { telegram } = await load();
    window.sessionStorage.setItem('words.tg', '1');
    expect(telegram.isTelegramLaunch()).toBe(true);
  });

  it('detects TelegramWebviewProxy', async () => {
    const { telegram } = await load();
    window.TelegramWebviewProxy = { postEvent: () => undefined };
    expect(telegram.isTelegramLaunch()).toBe(true);
    expect(window.sessionStorage.getItem('words.tg')).toBe('1');
  });

  it('is false in a plain browser — also with a login token in the fragment — and leaves no flag', async () => {
    const { telegram } = await load();
    expect(telegram.isTelegramLaunch()).toBe(false);
    setHash('#token=link-token-0123456789-abcdefghij');
    expect(telegram.isTelegramLaunch()).toBe(false);
    expect(window.sessionStorage.getItem('words.tg')).toBeNull();
  });
});

describe('blocked Web Storage (Telegram Web in a cross-site iframe)', () => {
  it('the hash still detects Telegram, nothing throws, and the bootstrap reaches authed with an in-memory token', async () => {
    const denied = (): never => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(denied);
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(denied);
    const { telegram, storage, bootstrap, client } = await load();
    setHash(`#tgWebAppData=${encodeURIComponent(INIT_DATA)}&tgWebAppVersion=8.0`);

    expect(storage.safeGet('session', 'words.tg')).toBeNull();
    expect(storage.safeSet('session', 'words.tg', '1')).toBe(false);
    expect(() => storage.safeRemove('local', 'words.session')).not.toThrow();
    expect(storage.readSession('local')).toBeNull();

    expect(telegram.isTelegramLaunch()).toBe(true);

    const auth: AuthResult = { token: 'memory-token-0123456789abc', expiresAt: 1_800_000_000_000, user, settings: { mode: 'random' } };
    const authTelegram = vi.fn(async () => auth);
    const outcome = await bootstrap.runBootstrap(
      { isTelegram: telegram.isTelegramLaunch(), pathname: '/', hash: window.location.hash, timezone: 'Europe/Kyiv' },
      {
        api: { authTelegram, authLink: vi.fn(), getMe: vi.fn(), logout: vi.fn() },
        telegramInitData: async (hash) => telegram.parseLaunchParams(hash).initData,
        replaceUrl: vi.fn(),
      },
    );

    expect(authTelegram).toHaveBeenCalledWith({ initData: INIT_DATA, timezone: 'Europe/Kyiv' });
    expect(outcome).toMatchObject({ status: 'authed', habitat: 'telegram', token: 'memory-token-0123456789abc' });

    // The token lives in memory: the API client sends it although nothing could be stored.
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await client.apiFetch('GET', '/api/me');
    vi.unstubAllGlobals();
    expect((fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>).Authorization).toBe('Bearer memory-token-0123456789abc');
  });
});

describe('fragment fallback', () => {
  it('reads initData from tgWebAppData', async () => {
    const { telegram } = await load();
    const params = telegram.parseLaunchParams(`#tgWebAppData=${encodeURIComponent(INIT_DATA)}&tgWebAppVersion=8.0&tgWebAppPlatform=android`);
    expect(params.initData).toBe(INIT_DATA);
    expect(telegram.parseLaunchParams('#tgWebAppVersion=8.0').initData).toBe('');
    expect(telegram.parseLaunchParams('').initData).toBe('');
  });

  it('reads the theme from tgWebAppThemeParams and keeps only #rrggbb values', async () => {
    const { telegram } = await load();
    const theme = {
      bg_color: '#1a2b3c',
      text_color: '#FFFFFF',
      hint_color: 'red',
      link_color: 'url(https://x)',
      button_color: '#12345',
      secondary_bg_color: '#0f0f0f; background: url(https://x)',
      section_bg_color: 42,
      'bad key': '#000000',
    };
    const { themeParams } = telegram.parseLaunchParams(`#tgWebAppData=x&tgWebAppThemeParams=${encodeURIComponent(JSON.stringify(theme))}`);
    expect(themeParams).toEqual({ bg_color: '#1a2b3c', text_color: '#FFFFFF' });
  });

  it('survives a theme parameter that is not JSON', async () => {
    const { telegram } = await load();
    expect(telegram.parseLaunchParams('#tgWebAppData=x&tgWebAppThemeParams=%7Bnope').themeParams).toEqual({});
    expect(telegram.parseLaunchParams('#tgWebAppData=x&tgWebAppThemeParams=%5B1%5D').themeParams).toEqual({});
  });

  it('applies a hex colour as a --tg-theme-* variable and ignores url(https://x) and red', async () => {
    const { theme } = await load();
    theme.applyThemeParams({ bg_color: '#1a2b3c', link_color: 'url(https://x)', hint_color: 'red', section_separator_color: '#445566' });
    const style = document.documentElement.style;
    expect(style.getPropertyValue('--tg-theme-bg-color')).toBe('#1a2b3c');
    expect(style.getPropertyValue('--tg-theme-section-separator-color')).toBe('#445566');
    expect(style.getPropertyValue('--tg-theme-link-color')).toBe('');
    expect(style.getPropertyValue('--tg-theme-hint-color')).toBe('');
    // a dark background selects the dark built-in palette for the accent family
    expect(document.documentElement.dataset.scheme).toBe('dark');

    theme.applyThemeParams({ bg_color: '#ffffff' });
    expect(document.documentElement.dataset.scheme).toBe('light');
  });

  it('when the SDK cannot be loaded, initData and the theme come from the fragment', async () => {
    const { bootstrap } = await load();
    const hash = `#tgWebAppData=${encodeURIComponent(INIT_DATA)}&tgWebAppThemeParams=${encodeURIComponent(JSON.stringify({ bg_color: '#17212b' }))}`;
    const pending = bootstrap.prepareTelegram(hash);
    const script = sdkScript();
    expect(script?.src).toBe('https://telegram.org/js/telegram-web-app.js');
    script?.dispatchEvent(new Event('error'));

    await expect(pending).resolves.toBe(INIT_DATA);
    expect(document.documentElement.style.getPropertyValue('--tg-theme-bg-color')).toBe('#17212b');
    expect(document.documentElement.dataset.scheme).toBe('dark');
  });

  it('gives up on the SDK after 5 s', async () => {
    vi.useFakeTimers();
    const { telegram } = await load();
    const pending = telegram.loadTelegramSdk();
    const settled = vi.fn();
    pending.catch(settled);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalledTimes(1);
  });
});

describe('with the SDK', () => {
  it('prepareTelegram calls ready() and expand(), follows the colour scheme and guards calls by version', async () => {
    const { bootstrap } = await load();
    const webApp = fakeWebApp(); // "version 7.5": no setBottomBarColor (7.10), no disableVerticalSwipes (7.7)
    const pending = bootstrap.prepareTelegram('');
    window.Telegram = { WebApp: webApp };
    sdkScript()?.dispatchEvent(new Event('load'));

    await expect(pending).resolves.toBe(INIT_DATA);
    expect(webApp.ready).toHaveBeenCalledTimes(1);
    expect(webApp.expand).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.scheme).toBe('dark');
    expect(webApp.setHeaderColor).toHaveBeenCalledWith('secondary_bg_color');
    expect(webApp.setBackgroundColor).toHaveBeenCalledWith('secondary_bg_color');
    expect(webApp.setBottomBarColor).not.toHaveBeenCalled();
    expect(webApp.disableVerticalSwipes).not.toHaveBeenCalled();

    // themeChanged re-applies the scheme
    const onThemeChanged = vi.mocked(webApp.onEvent).mock.calls.find(([name]) => name === 'themeChanged')?.[1];
    webApp.colorScheme = 'light';
    onThemeChanged?.();
    expect(document.documentElement.dataset.scheme).toBe('light');
  });

  it('helpers reach the SDK only at their minimum version; without the SDK they are no-ops', async () => {
    const { telegram } = await load();
    // before the SDK: nothing throws
    telegram.haptic('success');
    telegram.hideTelegramKeyboard();
    telegram.closeTelegram();
    expect(telegram.openTelegramLink('https://t.me/words_bot')).toBe(false);
    const removeEarly = telegram.pushBackHandler(() => undefined);
    removeEarly();

    const webApp = fakeWebApp({ isVersionAtLeast: vi.fn(versionAtLeast('9.0')) });
    const pending = telegram.loadTelegramSdk();
    window.Telegram = { WebApp: webApp };
    sdkScript()?.dispatchEvent(new Event('load'));
    await pending;

    telegram.haptic('success');
    telegram.haptic('warning');
    telegram.haptic('error');
    telegram.haptic('selection');
    telegram.haptic('light');
    expect(vi.mocked(webApp.HapticFeedback.notificationOccurred).mock.calls).toEqual([['success'], ['warning'], ['error']]);
    expect(webApp.HapticFeedback.selectionChanged).toHaveBeenCalledTimes(1);
    expect(webApp.HapticFeedback.impactOccurred).toHaveBeenCalledWith('light');

    telegram.hideTelegramKeyboard(); // needs 9.1
    expect(webApp.hideKeyboard).not.toHaveBeenCalled();
    expect(telegram.openTelegramLink('https://t.me/words_bot')).toBe(true);
    expect(webApp.openTelegramLink).toHaveBeenCalledWith('https://t.me/words_bot');
    telegram.closeTelegram();
    expect(webApp.close).toHaveBeenCalledTimes(1);
  });

  it('BackButton is shown while a layer is open and closes the topmost one', async () => {
    const { telegram } = await load();
    const webApp = fakeWebApp();
    const pending = telegram.loadTelegramSdk();
    window.Telegram = { WebApp: webApp };
    sdkScript()?.dispatchEvent(new Event('load'));
    await pending;

    const sheet = vi.fn();
    const dialog = vi.fn();
    const removeSheet = telegram.pushBackHandler(sheet);
    expect(webApp.BackButton.show).toHaveBeenCalledTimes(1);
    const removeDialog = telegram.pushBackHandler(dialog);
    expect(webApp.BackButton.show).toHaveBeenCalledTimes(1);

    const press = vi.mocked(webApp.BackButton.onClick).mock.calls[0]?.[0];
    press?.();
    expect(dialog).toHaveBeenCalledTimes(1);
    expect(sheet).not.toHaveBeenCalled();

    removeDialog();
    expect(webApp.BackButton.hide).not.toHaveBeenCalled();
    press?.();
    expect(sheet).toHaveBeenCalledTimes(1);

    removeSheet();
    expect(webApp.BackButton.hide).toHaveBeenCalledTimes(1);
    expect(webApp.BackButton.offClick).toHaveBeenCalledWith(press);
  });

  it('an SDK without initData is not a Mini App launch: the browser scheme stays', async () => {
    const { bootstrap } = await load();
    const webApp = fakeWebApp({ initData: '', colorScheme: 'dark' });
    const pending = bootstrap.prepareTelegram('');
    window.Telegram = { WebApp: webApp };
    sdkScript()?.dispatchEvent(new Event('load'));

    await expect(pending).resolves.toBe('');
    expect(document.documentElement.dataset.scheme).toBe('light');
    expect(webApp.setHeaderColor).not.toHaveBeenCalled();
  });
});
