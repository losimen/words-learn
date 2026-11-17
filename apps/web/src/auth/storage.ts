// The only module that touches Web Storage. Every access — the `window.localStorage` / `window.sessionStorage`
// getters included — is wrapped: Safari private mode and a Mini App inside Telegram Web's cross-site iframe throw a
// SecurityError right there. A failure degrades to "nothing stored" (the session then lives in memory), never to a
// blank screen.
import { TENANT, type Tenant } from '../lib/tenant';
import type { StoredSession } from './bootstrap';

export type StorageKind = 'local' | 'session';

/**
 * The key of a stored value. Both tenants live on one origin, so the English keys carry a suffix: a session of one
 * tenant is never read as a session of the other.
 */
export function storageKey(name: string, tenant: Tenant = TENANT): string {
  return tenant === 'en' ? `${name}.en` : name;
}

/** The session token: `localStorage` for a browser session, `sessionStorage` for a Mini App session. */
export const SESSION_KEY = storageKey('words.session');
/** `sessionStorage` flag "this webview was launched by Telegram" — survives a reload that lost the URL fragment. */
export const TELEGRAM_FLAG_KEY = storageKey('words.tg');

function area(kind: StorageKind): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function safeGet(kind: StorageKind, key: string): string | null {
  try {
    return area(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Returns false when the value could not be stored. */
export function safeSet(kind: StorageKind, key: string, value: string): boolean {
  try {
    const storage = area(kind);
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeRemove(kind: StorageKind, key: string): void {
  try {
    area(kind)?.removeItem(key);
  } catch {
    // storage is blocked: there is nothing to remove
  }
}

export function readSession(kind: StorageKind): StoredSession | null {
  const raw = safeGet(kind, SESSION_KEY);
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === 'object' && value !== null && 'token' in value && typeof value.token === 'string' && value.token !== '') {
      return { token: value.token };
    }
  } catch {
    // not ours, or damaged: treated as absent
  }
  return null;
}

export function writeSession(kind: StorageKind, session: StoredSession): void {
  safeSet(kind, SESSION_KEY, JSON.stringify({ token: session.token }));
}

export function clearSession(kind: StorageKind): void {
  safeRemove(kind, SESSION_KEY);
}
