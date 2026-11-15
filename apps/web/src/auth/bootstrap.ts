// How the app gets a session when it starts (spec 10.6): a pure plan, and the steps that carry it out.
import type { AuthLinkRequest, AuthResult, AuthTelegramRequest, MeResponse } from '@words/core';
import { ApiError, setToken } from '../api/client';
import * as endpoints from '../api/endpoints';
import { disableVerticalSwipes, loadTelegramSdk, parseLaunchParams } from '../env/telegram';
import { applyThemeParams, followTelegramTheme } from '../env/theme';
import { appUrl } from '../lib/base';
import { S } from '../strings';
import { clearSession, readSession, writeSession } from './storage';

export interface StoredSession {
  token: string;
}

export type BootPlan =
  | { kind: 'telegram' } // launched by Telegram: exchange initData
  | { kind: 'link'; token: string } // /login#token=…
  | { kind: 'stored'; token: string } // a saved browser session
  | { kind: 'anonymous' };

export interface BootInput {
  isTelegram: boolean;
  pathname: string;
  /** location.hash including the leading '#' (may be '') */
  hash: string;
  stored: StoredSession | null;
}

/** Pure decision; first match wins: telegram > link > stored > anonymous. */
export function planBootstrap(input: BootInput): BootPlan {
  if (input.isTelegram) return { kind: 'telegram' };
  if (input.pathname === '/login') {
    const token = new URLSearchParams(input.hash.slice(1)).get('token');
    if (token !== null && token.length >= 20) return { kind: 'link', token };
  }
  if (input.stored !== null) return { kind: 'stored', token: input.stored.token };
  return { kind: 'anonymous' };
}

/** Where the app runs once it is signed in: a Mini App session comes from initData, a browser session from a link. */
export type Habitat = 'telegram' | 'browser';

export type BootOutcome =
  | {
      status: 'authed';
      habitat: Habitat;
      /** the bearer token now in use (also handed to the API client) */
      token: string;
      me: MeResponse;
      /** the initData the session came from; kept to re-authenticate after a 401 */
      initData: string | null;
      /** a toast to show once the app is on screen */
      toast: string | null;
    }
  | { status: 'anonymous'; /** inline notice for the Landing */ notice: string | null }
  | { status: 'fatal'; /** 'session': the Mini App must be reopened; the others can be retried */ reason: 'session' | 'network' | 'failed' };

export interface BootEnv {
  isTelegram: boolean;
  /** the app path, without the base path the app is served under: '/login', never '/web/login' */
  pathname: string;
  hash: string;
  /** IANA zone of the device, sent with every login so that "today" is the same day on both surfaces */
  timezone: string | undefined;
}

export interface BootDeps {
  api: {
    authTelegram(request: AuthTelegramRequest): Promise<AuthResult>;
    authLink(request: AuthLinkRequest): Promise<AuthResult>;
    getMe(): Promise<MeResponse>;
    logout(token?: string): Promise<void>;
  };
  /** Loads the Telegram SDK and returns initData; '' when this is not a Mini App launch. Never rejects. */
  telegramInitData(hash: string): Promise<string>;
  /** history.replaceState to an app path — the token leaves the address bar before anything else happens. */
  replaceUrl(path: string): void;
}

export function deviceTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Brings up Telegram: the SDK, `ready()`, `expand()`, the theme. When the SDK cannot be loaded the app still works —
 * initData and the theme are taken from the URL fragment.
 */
export async function prepareTelegram(hash: string): Promise<string> {
  const fragment = parseLaunchParams(hash);
  try {
    const webApp = await loadTelegramSdk();
    webApp.ready();
    webApp.expand();
    const initData = webApp.initData || fragment.initData;
    // Without initData this is a plain page inside Telegram's in-app browser: it keeps the browser's own scheme.
    if (initData !== '') {
      followTelegramTheme(webApp);
      disableVerticalSwipes();
    }
    return initData;
  } catch {
    if (fragment.initData !== '') applyThemeParams(fragment.themeParams);
    return fragment.initData;
  }
}

const defaultDeps: BootDeps = {
  api: endpoints,
  telegramInitData: prepareTelegram,
  replaceUrl: (path) => window.history.replaceState(null, '', appUrl(path)),
};

/** The server said no (as opposed to: the server could not be reached, or failed). */
function isRejection(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 400 || error.status === 401);
}

function failure(error: unknown): BootOutcome {
  return { status: 'fatal', reason: error instanceof ApiError && error.code === 'network' ? 'network' : 'failed' };
}

const profile = (auth: AuthResult): MeResponse => ({ user: auth.user, settings: auth.settings });

async function bootTelegram(initData: string, env: BootEnv, deps: BootDeps): Promise<BootOutcome> {
  try {
    const auth = await deps.api.authTelegram({ initData, timezone: env.timezone });
    setToken(auth.token);
    writeSession('session', { token: auth.token });
    return { status: 'authed', habitat: 'telegram', token: auth.token, me: profile(auth), initData, toast: null };
  } catch (error) {
    if (!isRejection(error)) return failure(error);
  }
  // initData is older than a day (a webview that was left open): the token of this webview may still be good.
  const saved = readSession('session');
  if (saved !== null) {
    setToken(saved.token);
    try {
      return { status: 'authed', habitat: 'telegram', token: saved.token, me: await deps.api.getMe(), initData, toast: null };
    } catch (error) {
      if (!isRejection(error)) return failure(error);
      setToken(null);
      clearSession('session');
    }
  }
  return { status: 'fatal', reason: 'session' };
}

async function bootStored(token: string, deps: BootDeps): Promise<BootOutcome> {
  setToken(token);
  try {
    return { status: 'authed', habitat: 'browser', token, me: await deps.api.getMe(), initData: null, toast: null };
  } catch (error) {
    // Only the server's "no" ends the session; a network error keeps it for the retry.
    if (!(error instanceof ApiError && error.status === 401)) return failure(error);
    setToken(null);
    clearSession('local');
    return { status: 'anonymous', notice: null };
  }
}

async function bootLink(token: string, stored: StoredSession | null, env: BootEnv, deps: BootDeps): Promise<BootOutcome> {
  deps.replaceUrl('/login');
  let auth: AuthResult;
  try {
    auth = await deps.api.authLink({ token, timezone: env.timezone });
  } catch (error) {
    if (!isRejection(error)) return failure(error);
    // A dead link leaves a stored session untouched.
    deps.replaceUrl('/');
    if (stored === null) return { status: 'anonymous', notice: S.landing.linkInvalid };
    const outcome = await bootStored(stored.token, deps);
    if (outcome.status === 'authed') return { ...outcome, toast: S.landing.linkInvalid };
    return outcome.status === 'anonymous' ? { status: 'anonymous', notice: S.landing.linkInvalid } : outcome;
  }
  // The replaced session must not linger on the server.
  if (stored !== null) await deps.api.logout(stored.token).catch(() => undefined);
  writeSession('local', { token: auth.token });
  setToken(auth.token);
  deps.replaceUrl('/');
  return {
    status: 'authed',
    habitat: 'browser',
    token: auth.token,
    me: profile(auth),
    initData: null,
    toast: S.landing.signedIn(auth.user.firstName),
  };
}

/** Carries out the plan for this launch. Never rejects: every failure is an outcome. */
export async function runBootstrap(env: BootEnv, overrides: Partial<BootDeps> = {}): Promise<BootOutcome> {
  const deps: BootDeps = { ...defaultDeps, ...overrides };
  const stored = readSession('local');
  const input: BootInput = { isTelegram: env.isTelegram, pathname: env.pathname, hash: env.hash, stored };
  let plan = planBootstrap(input);
  if (plan.kind === 'telegram') {
    const initData = await deps.telegramInitData(env.hash);
    if (initData !== '') return bootTelegram(initData, env, deps);
    // Telegram without initData (its in-app browser showing a login link): the browser rules apply.
    plan = planBootstrap({ ...input, isTelegram: false });
  }
  if (plan.kind === 'link') return bootLink(plan.token, stored, env, deps);
  if (plan.kind === 'stored') return bootStored(plan.token, deps);
  if (env.pathname === '/login') deps.replaceUrl('/');
  return { status: 'anonymous', notice: null };
}
