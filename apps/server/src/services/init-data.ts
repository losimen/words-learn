import { createHmac, timingSafeEqual } from 'node:crypto';
import { INIT_DATA_FUTURE_SKEW_MS, INIT_DATA_MAX_AGE_MS } from '@words/core';
import type { TelegramProfile } from '../contracts';

export type InitDataResult =
  | { ok: true; profile: TelegramProfile; authDateMs: number }
  | { ok: false; reason: 'malformed' | 'bad_hash' | 'expired' | 'no_user' };

const HASH_FORMAT = /^[0-9a-f]{64}$/;

function profileOf(rawUser: string | null): TelegramProfile | null {
  if (rawUser === null) return null;
  let user: unknown;
  try {
    user = JSON.parse(rawUser);
  } catch {
    return null;
  }
  if (typeof user !== 'object' || user === null) return null;
  const { id, is_bot, first_name, username, language_code } = user as Record<string, unknown>;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || is_bot === true) return null;
  return {
    id,
    firstName: String(first_name ?? ''),
    username: typeof username === 'string' ? username : null,
    languageCode: typeof language_code === 'string' ? language_code : null,
  };
}

/**
 * Pure. Implements "Validating data received via the Mini App" of the official Telegram documentation.
 * The hash is verified before anything inside the payload is trusted.
 */
export function validateInitData(initData: string, botToken: string, now: number): InitDataResult {
  const params = new URLSearchParams(initData); // values are URL-decoded
  const hash = params.get('hash');
  if (hash === null || !HASH_FORMAT.test(hash)) return { ok: false, reason: 'malformed' };

  // The data-check-string: every pair except `hash` (a `signature` field is included), sorted by key, one per line.
  const pairs: Array<[key: string, value: string]> = [];
  for (const [key, value] of params) {
    if (key !== 'hash') pairs.push([key, value]);
  }
  pairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)); // code-unit order
  const dataCheckString = pairs.map(([key, value]) => `${key}=${value}`).join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secretKey).update(dataCheckString).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return { ok: false, reason: 'bad_hash' };

  const authDate = Number(params.get('auth_date')); // Unix SECONDS
  if (!Number.isInteger(authDate) || authDate <= 0) return { ok: false, reason: 'malformed' };
  const authDateMs = authDate * 1000;
  if (now - authDateMs > INIT_DATA_MAX_AGE_MS || authDateMs - now > INIT_DATA_FUTURE_SKEW_MS) {
    return { ok: false, reason: 'expired' };
  }

  const profile = profileOf(params.get('user'));
  if (profile === null) return { ok: false, reason: 'no_user' };
  return { ok: true, profile, authDateMs };
}
