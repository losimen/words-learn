// The auth state machine: boots a session (bootstrap.ts), keeps it alive across 401s, and ends it.
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, setToken, setUnauthorizedHandler } from '../api/client';
import * as api from '../api/endpoints';
import { keys, reportMutationError } from '../api/queries';
import { toast } from '../components/Toast';
import { isTelegramLaunch } from '../env/telegram';
import { followSystemScheme } from '../env/theme';
import { appPath, appUrl } from '../lib/base';
import { S } from '../strings';
import { deviceTimezone, planBootstrap, runBootstrap, type BootEnv, type BootOutcome, type Habitat } from './bootstrap';
import { clearSession, writeSession } from './storage';

export type AuthStatus = 'loading' | 'authed' | 'anonymous' | 'fatal';

export interface AuthContextValue {
  status: AuthStatus;
  /** true while a Mini App session (from initData) is in use: there is no logout control, and a 401 re-authenticates silently */
  inTelegram: boolean;
  /** splash wording: credentials are being exchanged (as opposed to a saved session being checked) */
  signingIn: boolean;
  /** with status 'anonymous': the inline notice of the Landing (a dead login link) */
  notice: string | null;
  /** with status 'fatal': 'session' = reopen the Mini App; 'network' / 'failed' = `retry()` may help */
  fatalReason: 'session' | 'network' | 'failed' | null;
  /** runs the bootstrap again after a failure */
  retry(): void;
  /** development login (the Landing shows it when config.devAuth); a failure is reported in a toast */
  devLogin(): Promise<void>;
  /** ends this browser session: storage and cache cleared, Landing */
  logout(): Promise<void>;
  /**
   * Revokes every session of the user. Rejects when the request fails (nothing has changed then). Afterwards a
   * browser is signed out like after `logout()`; a Mini App signs in again with initData at once and stays.
   */
  logoutEverywhere(): Promise<void>;
}

type State =
  | { status: 'loading' }
  | { status: 'authed'; habitat: Habitat }
  | { status: 'anonymous'; notice: string | null }
  | { status: 'fatal'; reason: 'session' | 'network' | 'failed' };

interface ActiveSession {
  habitat: Habitat;
  token: string;
  initData: string | null;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = use(AuthContext);
  if (value === null) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

function readEnv(): BootEnv {
  return {
    isTelegram: isTelegramLaunch(),
    pathname: appPath(window.location.pathname),
    hash: window.location.hash,
    timezone: deviceTimezone(),
  };
}

const isRejected = (error: unknown): boolean => error instanceof ApiError && (error.status === 400 || error.status === 401);

export interface AuthProviderProps {
  children: ReactNode;
  /** Test seam: start in this state instead of running the bootstrap. */
  initialOutcome?: BootOutcome;
}

export function AuthProvider({ children, initialOutcome }: AuthProviderProps) {
  const client = useQueryClient();
  // Captured once, before anything rewrites the URL: a retry runs the same plan again.
  const [env] = useState(readEnv);
  const session = useRef<ActiveSession | null>(null);
  const started = useRef(false);

  /** Turns a bootstrap outcome into provider state (and seeds ['me'], which every screen reads). */
  const adopt = useCallback(
    (outcome: BootOutcome): State => {
      if (outcome.status !== 'authed') {
        session.current = null;
        return outcome;
      }
      setToken(outcome.token);
      client.setQueryData(keys.me, outcome.me);
      session.current = { habitat: outcome.habitat, token: outcome.token, initData: outcome.initData };
      if (outcome.toast !== null) toast.show(outcome.toast);
      return { status: 'authed', habitat: outcome.habitat };
    },
    [client],
  );

  const [state, setState] = useState<State>(() => (initialOutcome ? adopt(initialOutcome) : { status: 'loading' }));

  const boot = useCallback(() => {
    setState({ status: 'loading' });
    void runBootstrap(env).then((outcome) => setState(adopt(outcome)));
  }, [adopt, env]);

  useEffect(() => {
    // A ref, not a cleanup flag: a one-time login link must be redeemed exactly once, also under StrictMode.
    if (started.current) return;
    started.current = true;
    followSystemScheme();
    if (initialOutcome) return;
    // In parallel with the plan: the Landing and Settings need the bot's name.
    void client.prefetchQuery({ queryKey: keys.config, queryFn: api.getConfig, staleTime: Infinity });
    boot();
  }, [boot, client, initialOutcome]);

  /** Forgets the session on this device. The server side is the caller's business. */
  const endSession = useCallback((next: State) => {
    setToken(null);
    clearSession('local');
    clearSession('session');
    session.current = null;
    setState(next);
  }, []);

  /** Inside Telegram: a fresh token from the same initData. Rejects when the server refuses it. */
  const reauthenticate = useCallback(
    async (initData: string) => {
      const auth = await api.authTelegram({ initData, timezone: env.timezone });
      setToken(auth.token);
      writeSession('session', { token: auth.token });
      session.current = { habitat: 'telegram', token: auth.token, initData };
      client.setQueryData(keys.me, { user: auth.user, settings: auth.settings });
    },
    [client, env.timezone],
  );

  // During use: the API client reports a 401 here.
  const authed = state.status === 'authed';
  useEffect(() => {
    if (!authed) return;
    setUnauthorizedHandler(async () => {
      const current = session.current;
      if (current?.habitat === 'telegram' && current.initData !== null) {
        try {
          await reauthenticate(current.initData);
          return true;
        } catch (error) {
          // initData older than a day: only reopening the Mini App helps.
          if (isRejected(error)) endSession({ status: 'fatal', reason: 'session' });
          return false;
        }
      }
      endSession({ status: 'anonymous', notice: null });
      toast.error(S.errors.sessionExpired);
      return false;
    });
    return () => setUnauthorizedHandler(null);
  }, [authed, endSession, reauthenticate]);

  // Whatever was cached belongs to the session that just ended (the public config stays).
  const signedOut = state.status === 'anonymous' || state.status === 'fatal';
  useEffect(() => {
    if (!signedOut) return;
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== keys.config[0] });
    client.getMutationCache().clear();
  }, [client, signedOut]);

  const devLogin = useCallback(async () => {
    try {
      const auth = await api.authDev({ timezone: env.timezone });
      writeSession('local', { token: auth.token });
      setToken(auth.token);
      setState(
        adopt({
          status: 'authed',
          habitat: 'browser',
          token: auth.token,
          me: { user: auth.user, settings: auth.settings },
          initData: null,
          toast: null,
        }),
      );
    } catch (error) {
      reportMutationError(error);
    }
  }, [adopt, env.timezone]);

  const leave = useCallback(() => {
    window.history.replaceState(null, '', appUrl('/'));
    endSession({ status: 'anonymous', notice: null });
  }, [endSession]);

  const logout = useCallback(async () => {
    const current = session.current;
    // The token is named explicitly: if it has already expired, that is not a "session expired" event.
    if (current !== null) await api.logout(current.token).catch(() => undefined);
    leave();
  }, [leave]);

  const logoutEverywhere = useCallback(async () => {
    await api.logoutAll();
    const current = session.current;
    if (current?.habitat === 'telegram' && current.initData !== null) {
      try {
        await reauthenticate(current.initData);
      } catch (error) {
        if (isRejected(error)) endSession({ status: 'fatal', reason: 'session' });
        // otherwise the next request gets a 401 and the handler above tries again
      }
      return;
    }
    leave();
  }, [endSession, leave, reauthenticate]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      inTelegram: state.status === 'authed' && state.habitat === 'telegram',
      signingIn: planBootstrap({ ...env, stored: null }).kind !== 'anonymous',
      notice: state.status === 'anonymous' ? state.notice : null,
      fatalReason: state.status === 'fatal' ? state.reason : null,
      retry: boot,
      devLogin,
      logout,
      logoutEverywhere,
    }),
    [boot, devLogin, env, logout, logoutEverywhere, state],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
