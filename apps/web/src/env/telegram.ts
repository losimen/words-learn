// Everything the app knows about Telegram: detection, the SDK loader, and guarded helpers.
// Outside Telegram (and when the SDK could not be loaded) every helper is a no-op, so components call
// `haptic('success')` without checking where they run.
import { TELEGRAM_FLAG_KEY, safeGet, safeSet } from '../auth/storage';

/** The members of Telegram.WebApp this app uses (10.4) — nothing else is relied on. */
export interface TelegramWebApp {
  initData: string;
  colorScheme: 'light' | 'dark';
  isVersionAtLeast(version: string): boolean;
  ready(): void;
  expand(): void;
  close(): void;
  onEvent(eventType: 'themeChanged', handler: () => void): void;
  setHeaderColor(color: 'secondary_bg_color'): void;
  setBackgroundColor(color: 'secondary_bg_color'): void;
  setBottomBarColor(color: 'secondary_bg_color'): void;
  disableVerticalSwipes(): void;
  openTelegramLink(url: string): void;
  hideKeyboard(): void;
  HapticFeedback: {
    notificationOccurred(type: 'success' | 'warning' | 'error'): void;
    selectionChanged(): void;
    impactOccurred(style: 'light'): void;
  };
  BackButton: {
    show(): void;
    hide(): void;
    onClick(handler: () => void): void;
    offClick(handler: () => void): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
    TelegramWebviewProxy?: unknown;
  }
}

const SDK_URL = 'https://telegram.org/js/telegram-web-app.js';
const SDK_TIMEOUT_MS = 5000;

let webApp: TelegramWebApp | null = null;
/** the load in flight, or the one that succeeded: the script is never injected twice */
let sdkLoad: Promise<TelegramWebApp> | null = null;

/**
 * True when the page was launched by Telegram: launch parameters in the URL fragment, the webview proxy object, or
 * the flag a previous detection left in sessionStorage. Never throws; without storage it relies on the first two.
 */
export function isTelegramLaunch(): boolean {
  let detected = false;
  try {
    const hash = window.location.hash;
    detected = hash.includes('tgWebAppData=') || hash.includes('tgWebAppVersion=') || window.TelegramWebviewProxy !== undefined;
  } catch {
    detected = false;
  }
  if (!detected) detected = safeGet('session', TELEGRAM_FLAG_KEY) === '1';
  if (detected) safeSet('session', TELEGRAM_FLAG_KEY, '1');
  return detected;
}

/**
 * Injects the Mini App SDK. Rejects on a load error or after 5 s — the app then works from the URL fragment.
 * The script is injected at most once at a time and never again once the SDK is there: the bootstrap may run a
 * second time (its "try again" after a network failure), and the SDK must not be executed twice.
 */
export function loadTelegramSdk(): Promise<TelegramWebApp> {
  // Loaded by an earlier call — also by one that had already given up when the script arrived after all.
  const present = window.Telegram?.WebApp;
  if (present) {
    webApp = present;
    return Promise.resolve(present);
  }
  if (sdkLoad !== null) return sdkLoad;

  const load = new Promise<TelegramWebApp>((resolve, reject) => {
    let settled = false;
    const settle = (run: () => void): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      run();
    };
    const timer = window.setTimeout(() => settle(() => reject(new Error('Telegram SDK timed out'))), SDK_TIMEOUT_MS);
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    script.onload = () =>
      settle(() => {
        const loaded = window.Telegram?.WebApp;
        if (!loaded) return reject(new Error('Telegram SDK did not initialise'));
        webApp = loaded;
        resolve(loaded);
      });
    script.onerror = () => settle(() => reject(new Error('Telegram SDK failed to load')));
    document.head.appendChild(script);
  });
  sdkLoad = load;
  // A failed attempt may be repeated; a successful one is found on `window` from then on.
  const forget = (): void => {
    if (sdkLoad === load) sdkLoad = null;
  };
  load.then(forget, forget);
  return load;
}

export interface LaunchParams {
  /** the raw initData string; '' when the fragment carries none */
  initData: string;
  /** theme colours, already reduced to `#rrggbb` values */
  themeParams: Record<string, string>;
}

const THEME_KEY = /^[a-z][a-z0-9_]*$/;
export const THEME_COLOR = /^#[0-9a-fA-F]{6}$/;

/** What Telegram put into the URL fragment — the fallback when the SDK could not be loaded. */
export function parseLaunchParams(hash: string): LaunchParams {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const themeParams: Record<string, string> = {};
  try {
    const raw: unknown = JSON.parse(params.get('tgWebAppThemeParams') ?? '{}');
    if (typeof raw === 'object' && raw !== null) {
      for (const [key, value] of Object.entries(raw)) {
        // Anything that is not a plain hex colour is dropped: the value ends up in a CSS custom property.
        if (THEME_KEY.test(key) && typeof value === 'string' && THEME_COLOR.test(value)) themeParams[key] = value;
      }
    }
  } catch {
    // not JSON: no theme
  }
  return { initData: params.get('tgWebAppData') ?? '', themeParams };
}

/** The loaded SDK, when its version is at least `minVersion`. */
function sdk(minVersion?: string): TelegramWebApp | null {
  if (!webApp) return null;
  try {
    return minVersion === undefined || webApp.isVersionAtLeast(minVersion) ? webApp : null;
  } catch {
    return null;
  }
}

function safely(run: () => void): void {
  try {
    run();
  } catch {
    // a Telegram client that rejects the call must never break the app
  }
}

export type Haptic = 'success' | 'warning' | 'error' | 'selection' | 'light';

export function haptic(kind: Haptic): void {
  const feedback = sdk('6.1')?.HapticFeedback;
  if (!feedback) return;
  safely(() => {
    if (kind === 'selection') feedback.selectionChanged();
    else if (kind === 'light') feedback.impactOccurred('light');
    else feedback.notificationOccurred(kind);
  });
}

/** Scrolling a list must not minimise the Mini App. */
export function disableVerticalSwipes(): void {
  safely(() => sdk('7.7')?.disableVerticalSwipes());
}

export function hideTelegramKeyboard(): void {
  safely(() => sdk('9.1')?.hideKeyboard());
}

/** Opens a t.me link inside Telegram; false when that is not possible (the caller lets the normal link work). */
export function openTelegramLink(url: string): boolean {
  const app = sdk('6.1');
  if (!app) return false;
  try {
    app.openTelegramLink(url);
    return true;
  } catch {
    return false;
  }
}

export function closeTelegram(): void {
  safely(() => webApp?.close());
}

// ── BackButton: visible while a sheet or dialog is open; it closes the topmost one ──
const backHandlers: Array<() => void> = [];
let backShown = false;
const onBack = (): void => backHandlers[backHandlers.length - 1]?.();

function syncBackButton(): void {
  const button = sdk('6.1')?.BackButton;
  const wanted = backHandlers.length > 0;
  if (!button || wanted === backShown) return;
  backShown = wanted;
  safely(() => {
    if (wanted) {
      button.onClick(onBack);
      button.show();
    } else {
      button.offClick(onBack);
      button.hide();
    }
  });
}

/** Registers what Telegram's BackButton does while a layer is open; returns the function that unregisters it. */
export function pushBackHandler(handler: () => void): () => void {
  backHandlers.push(handler);
  syncBackButton();
  return () => {
    const index = backHandlers.lastIndexOf(handler);
    if (index >= 0) backHandlers.splice(index, 1);
    syncBackButton();
  };
}
