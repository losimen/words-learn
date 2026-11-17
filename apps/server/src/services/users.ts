// UsersService and SettingsService, plus the user writes that AuthService performs inside its own transactions.
import { DEFAULT_FOREIGN_LANG, DEFAULT_NATIVE_LANG, isValidTimeZone } from '@words/core';
import type { ServiceDeps, SettingsService, TelegramProfile, UsersService } from '../contracts';
import { toSettingsDto, toUserDto } from './rows';
import type { SharedQueries, UserRow } from './rows';

/**
 * User writes without a transaction of their own: the caller (a service method) owns the transaction and supplies its
 * single `now`. `timezone` is whatever the client reported; only a valid IANA zone is ever stored.
 */
export interface UserStore {
  /** Creates the user on first contact, otherwise refreshes the profile fields that changed. */
  upsertProfile(profile: TelegramProfile, timezone: string | undefined, now: number): UserRow;
  /** Creates the user unless the row exists; an existing row keeps its name. */
  insertIfMissing(userId: number, firstName: string, timezone: string | undefined, now: number): UserRow;
  /** Stores a valid zone that differs from the stored one; anything else is ignored. */
  applyTimezone(userId: number, timezone: string | undefined, now: number): void;
}

function validZone(timezone: string | undefined): string | null {
  return typeof timezone === 'string' && isValidTimeZone(timezone) ? timezone : null;
}

export function createUserStore(deps: ServiceDeps, queries: SharedQueries): UserStore {
  const { db, config } = deps;

  interface NewUser {
    id: number;
    firstName: string;
    username: string | null;
    languageCode: string | null;
    foreignLang: string;
    nativeLang: string;
    timezone: string;
    now: number;
  }
  const insertUser = `
    INSERT INTO users (id, first_name, username, language_code, foreign_lang, native_lang, mode, timezone, created_at, updated_at)
    VALUES (@id, @firstName, @username, @languageCode, @foreignLang, @nativeLang, 'random', @timezone, @now, @now)`;
  // The update part runs only when a profile field really differs, so ordinary bot traffic does not write.
  const upsert = db.prepare<NewUser>(`${insertUser}
    ON CONFLICT(id) DO UPDATE SET
      first_name = excluded.first_name,
      username = excluded.username,
      language_code = excluded.language_code,
      updated_at = excluded.updated_at
    WHERE users.first_name IS NOT excluded.first_name
       OR users.username IS NOT excluded.username
       OR users.language_code IS NOT excluded.language_code`);
  const insertOnly = db.prepare<NewUser>(`${insertUser}
    ON CONFLICT(id) DO NOTHING`);
  const setTimezone = db.prepare<{ userId: number; timezone: string; now: number }>(
    'UPDATE users SET timezone = @timezone, updated_at = @now WHERE id = @userId AND timezone <> @timezone',
  );

  const newUser = (profile: TelegramProfile, timezone: string | undefined, now: number): NewUser => ({
    id: profile.id,
    firstName: profile.firstName,
    username: profile.username ?? null,
    languageCode: profile.languageCode ?? null,
    foreignLang: config.foreignLang ?? DEFAULT_FOREIGN_LANG,
    nativeLang: DEFAULT_NATIVE_LANG,
    timezone: validZone(timezone) ?? config.defaultTimezone,
    now,
  });

  const applyTimezone = (userId: number, timezone: string | undefined, now: number): void => {
    const zone = validZone(timezone);
    if (zone !== null) setTimezone.run({ userId, timezone: zone, now });
  };

  return {
    upsertProfile(profile, timezone, now) {
      upsert.run(newUser(profile, timezone, now));
      applyTimezone(profile.id, timezone, now);
      return queries.requireUser(profile.id);
    },
    insertIfMissing(userId, firstName, timezone, now) {
      insertOnly.run(newUser({ id: userId, firstName }, timezone, now));
      applyTimezone(userId, timezone, now);
      return queries.requireUser(userId);
    },
    applyTimezone,
  };
}

export function createUsersService(deps: ServiceDeps, queries: SharedQueries, store: UserStore): UsersService {
  const { db, clock } = deps;

  return {
    upsertFromTelegram(profile, opts) {
      const now = clock.now();
      return db
        .transaction(() => toUserDto(store.upsertProfile(profile, opts?.timezone, now)))
        .immediate();
    },
    get: (userId) => toUserDto(queries.requireUser(userId)),
  };
}

export function createSettingsService(deps: ServiceDeps, queries: SharedQueries): SettingsService {
  const { db, clock } = deps;
  const setMode = db.prepare<{ userId: number; mode: string; now: number }>(
    'UPDATE users SET mode = @mode, updated_at = @now WHERE id = @userId',
  );

  return {
    get: (userId) => toSettingsDto(queries.requireUser(userId)),
    setMode(userId, mode) {
      const now = clock.now();
      return db
        .transaction(() => {
          setMode.run({ userId, mode, now });
          // Also the not_found of a user that does not exist.
          return toSettingsDto(queries.requireUser(userId));
        })
        .immediate();
    },
  };
}
