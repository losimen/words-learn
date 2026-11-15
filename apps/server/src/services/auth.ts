// AuthService: web sessions and one-time login links. Tokens are never stored - only their SHA-256.
import { createHash } from 'node:crypto';
import { LOGIN_TOKEN_TTL_MS, MAX_SESSIONS_PER_USER, SESSION_MAX_AGE_MS, SESSION_TOUCH_INTERVAL_MS, SESSION_TTL_MS } from '@words/core';
import type { AuthResult } from '@words/core';
import { WEB_BASE_PATH } from '../config';
import type { AuthContext, AuthService, LoginLink, ServiceDeps, SessionKind } from '../contracts';
import { AppError } from '../errors';
import { validateInitData } from './init-data';
import { toAuthContext, toSettingsDto, toUserDto } from './rows';
import type { AuthSessionRow, LoginTokenRow, SharedQueries, UserRow } from './rows';
import type { UserStore } from './users';

const TOKEN_BYTES = 32;
const DEV_FIRST_NAME = 'Dev';

/** Lower-case hex SHA-256: the only form in which a token reaches the database. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createAuthService(deps: ServiceDeps, queries: SharedQueries, users: UserStore): AuthService {
  const { db, config, clock } = deps;

  const sessionByHash = db.prepare<{ tokenHash: string }, AuthSessionRow>('SELECT * FROM auth_sessions WHERE token_hash = @tokenHash');
  const insertSession = db.prepare<{ tokenHash: string; userId: number; kind: SessionKind; now: number; expiresAt: number }>(`
    INSERT INTO auth_sessions (token_hash, user_id, kind, created_at, last_used_at, expires_at)
    VALUES (@tokenHash, @userId, @kind, @now, @now, @expiresAt)`);
  // Keeps the new session and the most recently used others of that (user, kind); a replayed initData cannot grow the table.
  const pruneSessions = db.prepare<{ tokenHash: string; userId: number; kind: SessionKind; keepOthers: number }>(`
    DELETE FROM auth_sessions
    WHERE user_id = @userId AND kind = @kind AND token_hash <> @tokenHash
      AND token_hash NOT IN (
        SELECT token_hash FROM auth_sessions
        WHERE user_id = @userId AND kind = @kind AND token_hash <> @tokenHash
        ORDER BY last_used_at DESC, created_at DESC, token_hash
        LIMIT @keepOthers)`);
  const touchSession = db.prepare<{ tokenHash: string; now: number; expiresAt: number }>(
    'UPDATE auth_sessions SET last_used_at = @now, expires_at = @expiresAt WHERE token_hash = @tokenHash',
  );
  const deleteSession = db.prepare<{ tokenHash: string }>('DELETE FROM auth_sessions WHERE token_hash = @tokenHash');
  const deleteUserSessions = db.prepare<{ userId: number }>('DELETE FROM auth_sessions WHERE user_id = @userId');
  const deleteExpiredSessions = db.prepare<{ now: number }>('DELETE FROM auth_sessions WHERE expires_at <= @now');

  const loginTokenByHash = db.prepare<{ tokenHash: string }, LoginTokenRow>('SELECT * FROM login_tokens WHERE token_hash = @tokenHash');
  const insertLoginToken = db.prepare<{ tokenHash: string; userId: number; now: number; expiresAt: number }>(`
    INSERT INTO login_tokens (token_hash, user_id, created_at, expires_at, used_at)
    VALUES (@tokenHash, @userId, @now, @expiresAt, NULL)`);
  const markLoginTokenUsed = db.prepare<{ tokenHash: string; now: number }>(
    'UPDATE login_tokens SET used_at = @now WHERE token_hash = @tokenHash',
  );
  const deleteUserLoginTokens = db.prepare<{ userId: number }>('DELETE FROM login_tokens WHERE user_id = @userId');
  const deleteDeadLoginTokens = db.prepare<{ now: number }>(
    'DELETE FROM login_tokens WHERE expires_at <= @now OR used_at IS NOT NULL',
  );

  /** Runs inside the caller's transaction. */
  function createSession(user: UserRow, kind: SessionKind, now: number): AuthResult {
    const token = deps.randomToken(TOKEN_BYTES);
    const tokenHash = hashToken(token);
    const expiresAt = now + SESSION_TTL_MS[kind];
    insertSession.run({ tokenHash, userId: user.id, kind, now, expiresAt });
    pruneSessions.run({ tokenHash, userId: user.id, kind, keepOthers: MAX_SESSIONS_PER_USER - 1 });
    return { token, expiresAt, user: toUserDto(user), settings: toSettingsDto(user) };
  }

  return {
    loginWithInitData(initData, opts) {
      const now = clock.now();
      const { botToken } = config;
      if (botToken === null) throw new AppError('unavailable', 'the Telegram bot is not configured');
      const checked = validateInitData(initData, botToken, now);
      if (!checked.ok) throw new AppError('unauthorized', `invalid initData: ${checked.reason}`);
      return db
        .transaction(() => createSession(users.upsertProfile(checked.profile, opts?.timezone, now), 'miniapp', now))
        .immediate();
    },

    issueLoginLink(userId) {
      const now = clock.now();
      return db
        .transaction((): LoginLink => {
          queries.requireUser(userId);
          // Used, expired and still valid ones alike: only the newest link of a user is ever valid.
          deleteUserLoginTokens.run({ userId });
          const token = deps.randomToken(TOKEN_BYTES);
          const expiresAt = now + LOGIN_TOKEN_TTL_MS;
          insertLoginToken.run({ tokenHash: hashToken(token), userId, now, expiresAt });
          return { token, url: `${config.publicUrl}${WEB_BASE_PATH}login#token=${token}`, expiresAt };
        })
        .immediate();
    },

    loginWithLinkToken(token, opts) {
      const now = clock.now();
      return db
        .transaction(() => {
          const tokenHash = hashToken(token);
          const row = loginTokenByHash.get({ tokenHash });
          if (!row || row.used_at !== null || row.expires_at <= now) {
            throw new AppError('unauthorized', 'the login link is unknown, used or expired');
          }
          markLoginTokenUsed.run({ tokenHash, now });
          users.applyTimezone(row.user_id, opts?.timezone, now);
          return createSession(queries.requireUser(row.user_id), 'browser', now);
        })
        .immediate();
    },

    loginDev(opts) {
      const now = clock.now();
      if (!config.devAuth) throw new AppError('not_found', 'the development login is disabled');
      return db
        .transaction(() => createSession(users.insertIfMissing(config.devUserId, DEV_FIRST_NAME, opts?.timezone, now), 'dev', now))
        .immediate();
    },

    authenticate(bearerToken) {
      const now = clock.now();
      return db
        .transaction((): AuthContext | null => {
          const tokenHash = hashToken(bearerToken);
          const row = sessionByHash.get({ tokenHash });
          if (!row) return null;
          const dead =
            row.expires_at <= now ||
            now - row.created_at >= SESSION_MAX_AGE_MS || // however active the session is
            (row.kind === 'dev' && !config.devAuth); // a development session must not survive the flag
          if (dead) {
            deleteSession.run({ tokenHash });
            return null;
          }
          // Sliding expiry, at most one write per SESSION_TOUCH_INTERVAL_MS per session.
          if (now - row.last_used_at >= SESSION_TOUCH_INTERVAL_MS) {
            touchSession.run({ tokenHash, now, expiresAt: now + SESSION_TTL_MS[row.kind] });
          }
          return toAuthContext(row);
        })
        .immediate();
    },

    logout(bearerToken) {
      db.transaction(() => {
        deleteSession.run({ tokenHash: hashToken(bearerToken) });
      }).immediate();
    },

    revokeAll(userId) {
      return db
        .transaction(() => {
          deleteUserLoginTokens.run({ userId });
          return deleteUserSessions.run({ userId }).changes;
        })
        .immediate();
    },

    purgeExpired() {
      const now = clock.now();
      return db
        .transaction(() => deleteExpiredSessions.run({ now }).changes + deleteDeadLoginTokens.run({ now }).changes)
        .immediate();
    },
  };
}
