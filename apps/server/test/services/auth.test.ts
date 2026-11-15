import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createServices } from '../../src/services';
import { validateInitData } from '../../src/services/init-data';
import { createHarness, seedUser, signInitData, TEST_BOT_TOKEN, TEST_NOW } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { DAY, HOUR, MINUTE, expectAppError, rowCount } from './support';

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

// The reference vector of spec 8.1.
const REF_USER = '{"id":7,"first_name":"Тест","username":"tester","language_code":"uk"}';
const REF_FIELDS = { auth_date: '1700000000', query_id: 'AAE', user: REF_USER, signature: 'c2ln' };
const REF_HASH = '29b1f6d65126ade72fb376b7a6fa27f046e6733a92b1227de3f7b15d70dd2877';
const REF_INIT_DATA =
  'auth_date=1700000000&query_id=AAE&user=%7B%22id%22%3A7%2C%22first_name%22%3A%22%D0%A2%D0%B5%D1%81%D1%82%22%2C%22username%22%3A%22tester%22%2C%22language_code%22%3A%22uk%22%7D&signature=c2ln&hash=29b1f6d65126ade72fb376b7a6fa27f046e6733a92b1227de3f7b15d70dd2877';
const REF_PROFILE = { id: 7, firstName: 'Тест', username: 'tester', languageCode: 'uk' };

describe('validateInitData', () => {
  it('accepts the reference vector', () => {
    expect(validateInitData(REF_INIT_DATA, TEST_BOT_TOKEN, 1_700_000_000_000)).toEqual({
      ok: true,
      profile: REF_PROFILE,
      authDateMs: 1_700_000_000_000,
    });
  });

  it('the harness signs the reference fields into exactly the reference string', () => {
    expect(signInitData(REF_FIELDS)).toBe(REF_INIT_DATA);
    expect(signInitData(REF_FIELDS, TEST_BOT_TOKEN)).toBe(REF_INIT_DATA);
    expect(new URLSearchParams(signInitData(REF_FIELDS)).get('hash')).toBe(REF_HASH);
  });

  it('rejects a changed character of `user` as bad_hash', () => {
    const tampered = REF_INIT_DATA.replace('%22id%22%3A7', '%22id%22%3A8');
    expect(tampered).not.toBe(REF_INIT_DATA);
    expect(validateInitData(tampered, TEST_BOT_TOKEN, TEST_NOW)).toEqual({ ok: false, reason: 'bad_hash' });
  });

  it('rejects another bot token as bad_hash', () => {
    expect(validateInitData(REF_INIT_DATA, '654321:ANOTHER_TOKEN_abcdefghijklmnopqrstuv', TEST_NOW)).toEqual({ ok: false, reason: 'bad_hash' });
    expect(validateInitData(signInitData(REF_FIELDS, '654321:ANOTHER_TOKEN_abcdefghijklmnopqrstuv'), TEST_BOT_TOKEN, TEST_NOW)).toEqual({
      ok: false,
      reason: 'bad_hash',
    });
  });

  it('includes the signature field in the check string and ignores the order of the fields', () => {
    const withoutSignature = REF_INIT_DATA.replace('&signature=c2ln', '');
    expect(validateInitData(withoutSignature, TEST_BOT_TOKEN, TEST_NOW)).toEqual({ ok: false, reason: 'bad_hash' });
    const reordered = REF_INIT_DATA.split('&').reverse().join('&');
    expect(validateInitData(reordered, TEST_BOT_TOKEN, TEST_NOW)).toMatchObject({ ok: true, profile: REF_PROFILE });
  });

  it('data older than 24 hours is expired', () => {
    expect(validateInitData(REF_INIT_DATA, TEST_BOT_TOKEN, 1_700_000_000_000 + 24 * HOUR)).toMatchObject({ ok: true });
    expect(validateInitData(REF_INIT_DATA, TEST_BOT_TOKEN, 1_700_000_000_000 + 24 * HOUR + 1)).toEqual({ ok: false, reason: 'expired' });
  });

  it('data more than 5 minutes in the future is expired', () => {
    expect(validateInitData(REF_INIT_DATA, TEST_BOT_TOKEN, 1_700_000_000_000 - 5 * MINUTE)).toMatchObject({ ok: true });
    expect(validateInitData(REF_INIT_DATA, TEST_BOT_TOKEN, 1_700_000_000_000 - 5 * MINUTE - 1)).toEqual({ ok: false, reason: 'expired' });
  });

  it.each([
    ['no hash', REF_INIT_DATA.replace(/&hash=[0-9a-f]+$/, '')],
    ['an upper-case hash', REF_INIT_DATA.replace(REF_HASH, REF_HASH.toUpperCase())],
    ['a short hash', REF_INIT_DATA.replace(REF_HASH, REF_HASH.slice(0, 63))],
    ['a hash that is not hex', REF_INIT_DATA.replace(REF_HASH, 'z'.repeat(64))],
    ['an empty string', ''],
  ])('%s is malformed', (_name, initData) => {
    expect(validateInitData(initData, TEST_BOT_TOKEN, TEST_NOW)).toEqual({ ok: false, reason: 'malformed' });
  });

  it.each([
    ['missing', { user: REF_USER }],
    ['not a number', { auth_date: 'yesterday', user: REF_USER }],
    ['zero', { auth_date: '0', user: REF_USER }],
    ['negative', { auth_date: '-5', user: REF_USER }],
    ['a fraction', { auth_date: '1700000000.5', user: REF_USER }],
  ])('correctly signed data whose auth_date is %s is malformed', (_name, fields: Record<string, string>) => {
    expect(validateInitData(signInitData(fields), TEST_BOT_TOKEN, TEST_NOW)).toEqual({ ok: false, reason: 'malformed' });
  });

  it.each([
    ['without user', { auth_date: '1700000000', query_id: 'AAE' }],
    ['with "is_bot":true', { auth_date: '1700000000', user: '{"id":7,"is_bot":true,"first_name":"Bot"}' }],
    ['with an unparsable user', { auth_date: '1700000000', user: '{"id":7' }],
    ['with a user that is not an object', { auth_date: '1700000000', user: '7' }],
    ['with a null user', { auth_date: '1700000000', user: 'null' }],
    ['with a user without id', { auth_date: '1700000000', user: '{"first_name":"X"}' }],
    ['with a string id', { auth_date: '1700000000', user: '{"id":"7"}' }],
    ['with id 0', { auth_date: '1700000000', user: '{"id":0}' }],
    ['with a negative id', { auth_date: '1700000000', user: '{"id":-7}' }],
    ['with a fractional id', { auth_date: '1700000000', user: '{"id":7.5}' }],
    ['with an unsafe id', { auth_date: '1700000000', user: '{"id":9007199254740993}' }],
  ])('correctly signed data %s is no_user', (_name, fields: Record<string, string>) => {
    expect(validateInitData(signInitData(fields), TEST_BOT_TOKEN, TEST_NOW)).toEqual({ ok: false, reason: 'no_user' });
  });

  it('fills the optional profile fields with defaults', () => {
    const initData = signInitData({ auth_date: '1700000000', user: '{"id":42,"is_bot":false}' });
    expect(validateInitData(initData, TEST_BOT_TOKEN, TEST_NOW)).toEqual({
      ok: true,
      profile: { id: 42, firstName: '', username: null, languageCode: null },
      authDateMs: 1_700_000_000_000,
    });
  });

  it('verifies the hash before it looks at the payload', () => {
    // Stale AND tampered: the answer is bad_hash, not expired.
    const tampered = REF_INIT_DATA.replace('auth_date=1700000000', 'auth_date=1600000000');
    expect(validateInitData(tampered, TEST_BOT_TOKEN, TEST_NOW)).toEqual({ ok: false, reason: 'bad_hash' });
  });

  it('does not judge the user of data whose hash is wrong: no user, a broken user and a bot are all bad_hash', () => {
    const withUser = (user: string | null): string =>
      user === null ? REF_INIT_DATA.replace(/&user=[^&]+/, '') : REF_INIT_DATA.replace(/user=[^&]+/, `user=${encodeURIComponent(user)}`);
    for (const user of [null, '{not json', 'null', '{"id":0,"first_name":"X"}', '{"id":7,"first_name":"Бот","is_bot":true}']) {
      const initData = withUser(user);
      expect(initData).not.toBe(REF_INIT_DATA);
      expect(validateInitData(initData, TEST_BOT_TOKEN, TEST_NOW), String(user)).toEqual({ ok: false, reason: 'bad_hash' });
    }
  });
});

describe('auth', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
  });
  afterEach(() => h.close());

  const auth = () => h.services.auth;
  const storedSession = (token: string) =>
    h.db
      .prepare<[string], { user_id: number; kind: string; created_at: number; last_used_at: number; expires_at: number }>(
        'SELECT user_id, kind, created_at, last_used_at, expires_at FROM auth_sessions WHERE token_hash = ?',
      )
      .get(sha256(token));
  /** A browser session of that user through a one-time link. */
  const browserLogin = (userId: number, timezone?: string) =>
    auth().loginWithLinkToken(auth().issueLoginLink(userId).token, timezone === undefined ? undefined : { timezone });
  const initDataFor = (userId: number, firstName = 'Тест') =>
    signInitData({ auth_date: String(Math.floor(h.clock.now() / 1000)), user: JSON.stringify({ id: userId, first_name: firstName, username: 'tester' }) });

  describe('initData login', () => {
    it('creates the user and a miniapp session', () => {
      const result = auth().loginWithInitData(REF_INIT_DATA);

      expect(result).toEqual({
        token: `token-000001-${'x'.repeat(30)}`,
        expiresAt: TEST_NOW + 7 * DAY,
        user: { id: 7, firstName: 'Тест', username: 'tester', foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' },
        settings: { mode: 'random' },
      });
      expect(h.services.users.get(7)).toEqual(result.user);
      expect(h.db.prepare('SELECT language_code FROM users WHERE id = 7').get()).toEqual({ language_code: 'uk' });
      expect(auth().authenticate(result.token)).toEqual({ userId: 7, kind: 'miniapp', tokenHash: sha256(result.token) });
      expect(storedSession(result.token)).toEqual({ user_id: 7, kind: 'miniapp', created_at: TEST_NOW, last_used_at: TEST_NOW, expires_at: TEST_NOW + 7 * DAY });
    });

    it('refreshes the profile of an existing user and keeps the settings', () => {
      seedUser(h, 7);
      h.services.settings.setMode(7, 'native_to_foreign');
      const result = auth().loginWithInitData(initDataFor(7, 'Нове імʼя'));
      expect(result.user.firstName).toBe('Нове імʼя');
      expect(result.settings).toEqual({ mode: 'native_to_foreign' });
      expect(rowCount(h, 'users')).toBe(1);
    });

    it('is unavailable without a bot token', () => {
      const noBot = createHarness({ config: { botToken: null } });
      expectAppError(() => noBot.services.auth.loginWithInitData(REF_INIT_DATA), 'unavailable');
      expect(noBot.db.prepare('SELECT COUNT(*) AS n FROM users').get()).toEqual({ n: 0 });
      noBot.close();
    });

    it('tampered or stale initData is unauthorized and creates nothing', () => {
      expectAppError(() => auth().loginWithInitData(REF_INIT_DATA.replace('tester', 'hacker')), 'unauthorized');
      expectAppError(() => auth().loginWithInitData('garbage'), 'unauthorized');
      expectAppError(() => auth().loginWithInitData(signInitData({ auth_date: '1700000000' })), 'unauthorized');
      h.clock.advance(24 * HOUR + 1);
      expectAppError(() => auth().loginWithInitData(REF_INIT_DATA), 'unauthorized');
      expect(rowCount(h, 'users')).toBe(0);
      expect(rowCount(h, 'auth_sessions')).toBe(0);
    });
  });

  describe('login link', () => {
    beforeEach(() => {
      seedUser(h, 7);
    });

    it('issues a link whose URL carries the token in the fragment', () => {
      const link = auth().issueLoginLink(7);
      expect(link.token).toBe(`token-000001-${'x'.repeat(30)}`);
      expect(link.token).toHaveLength(43);
      expect(link.url).toBe(`https://words.test/web/login#token=${link.token}`);
      expect(link.expiresAt).toBe(TEST_NOW + 10 * MINUTE);
    });

    it('the exchange works once and gives a browser session', () => {
      const link = auth().issueLoginLink(7);
      h.clock.advance(MINUTE);

      const result = auth().loginWithLinkToken(link.token);

      expect(result).toEqual({
        token: `token-000002-${'x'.repeat(30)}`,
        expiresAt: TEST_NOW + MINUTE + 30 * DAY,
        user: { id: 7, firstName: 'Тест', username: 'tester', foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' },
        settings: { mode: 'random' },
      });
      expect(auth().authenticate(result.token)).toEqual({ userId: 7, kind: 'browser', tokenHash: sha256(result.token) });
      expect(h.db.prepare('SELECT used_at FROM login_tokens WHERE user_id = 7').get()).toEqual({ used_at: TEST_NOW + MINUTE });

      expectAppError(() => auth().loginWithLinkToken(link.token), 'unauthorized');
      expect(rowCount(h, 'auth_sessions')).toBe(1);
    });

    it('expires after ten minutes', () => {
      const link = auth().issueLoginLink(7);
      h.clock.advance(10 * MINUTE + 1);
      expectAppError(() => auth().loginWithLinkToken(link.token), 'unauthorized');
      expect(rowCount(h, 'auth_sessions')).toBe(0);

      const second = auth().issueLoginLink(7);
      h.clock.advance(10 * MINUTE - 1);
      expect(auth().loginWithLinkToken(second.token).user.id).toBe(7);

      const third = auth().issueLoginLink(7);
      h.clock.advance(10 * MINUTE);
      expectAppError(() => auth().loginWithLinkToken(third.token), 'unauthorized');
    });

    it('an unknown token is unauthorized', () => {
      auth().issueLoginLink(7);
      expectAppError(() => auth().loginWithLinkToken(`token-999999-${'x'.repeat(30)}`), 'unauthorized');
      expectAppError(() => auth().loginWithLinkToken(''), 'unauthorized');
      // The link itself is not a session token.
      expect(auth().authenticate(`token-000001-${'x'.repeat(30)}`)).toBeNull();
    });

    it('the database contains only the hashes', () => {
      const link = auth().issueLoginLink(7);
      expect(h.db.prepare('SELECT token_hash, user_id, created_at, expires_at, used_at FROM login_tokens').all()).toEqual([
        { token_hash: sha256(link.token), user_id: 7, created_at: TEST_NOW, expires_at: TEST_NOW + 10 * MINUTE, used_at: null },
      ]);
      const session = auth().loginWithLinkToken(link.token);
      expect(h.db.prepare<[], { token_hash: string }>('SELECT token_hash FROM auth_sessions').all()).toEqual([{ token_hash: sha256(session.token) }]);
      expect(sha256(session.token)).toMatch(/^[0-9a-f]{64}$/);

      const dump = JSON.stringify([h.db.prepare('SELECT * FROM login_tokens').all(), h.db.prepare('SELECT * FROM auth_sessions').all()]);
      expect(dump).not.toContain(link.token);
      expect(dump).not.toContain(session.token);
    });

    it('issuing a new link invalidates the previous unused one and keeps one row per user', () => {
      seedUser(h, 8);
      const first = auth().issueLoginLink(7);
      const other = auth().issueLoginLink(8);
      const second = auth().issueLoginLink(7);

      expect(rowCount(h, 'login_tokens', 'user_id = 7')).toBe(1);
      expect(rowCount(h, 'login_tokens')).toBe(2);
      expectAppError(() => auth().loginWithLinkToken(first.token), 'unauthorized');
      expect(auth().loginWithLinkToken(second.token).user.id).toBe(7);
      expect(auth().loginWithLinkToken(other.token).user.id).toBe(8);

      // A used link is replaced as well.
      auth().issueLoginLink(7);
      expect(rowCount(h, 'login_tokens', 'user_id = 7')).toBe(1);
    });

    it('cannot be issued for a user that does not exist', () => {
      expectAppError(() => auth().issueLoginLink(404), 'not_found');
      expect(rowCount(h, 'login_tokens')).toBe(0);
    });
  });

  describe('sessions', () => {
    beforeEach(() => {
      seedUser(h, 7);
    });

    it('authenticate returns the context of the session', () => {
      const { token } = browserLogin(7);
      expect(auth().authenticate(token)).toEqual({ userId: 7, kind: 'browser', tokenHash: sha256(token) });
    });

    it('an unknown token is null', () => {
      browserLogin(7);
      expect(auth().authenticate('nobody-knows-this-token')).toBeNull();
      expect(auth().authenticate('')).toBeNull();
    });

    it('an expired session is null and its row is deleted', () => {
      const { token } = auth().loginWithInitData(initDataFor(7));
      h.clock.advance(7 * DAY - 1);
      // Not touched in between (the previous use is the creation), so it still expires at created + 7 days.
      expect(storedSession(token)?.expires_at).toBe(TEST_NOW + 7 * DAY);
      h.clock.advance(1);
      expect(auth().authenticate(token)).toBeNull();
      expect(storedSession(token)).toBeUndefined();
      expect(auth().authenticate(token)).toBeNull();
    });

    it('slides the expiry at most once per hour', () => {
      const { token } = browserLogin(7);

      h.clock.advance(59 * MINUTE);
      expect(auth().authenticate(token)).not.toBeNull();
      expect(storedSession(token)).toMatchObject({ last_used_at: TEST_NOW, expires_at: TEST_NOW + 30 * DAY });

      h.clock.set(TEST_NOW + 2 * HOUR);
      expect(auth().authenticate(token)).not.toBeNull();
      expect(storedSession(token)).toEqual({
        user_id: 7,
        kind: 'browser',
        created_at: TEST_NOW,
        last_used_at: TEST_NOW + 2 * HOUR,
        expires_at: TEST_NOW + 2 * HOUR + 30 * DAY,
      });

      // Within the same hour nothing is written.
      h.clock.advance(30 * MINUTE);
      expect(auth().authenticate(token)).not.toBeNull();
      expect(storedSession(token)).toMatchObject({ last_used_at: TEST_NOW + 2 * HOUR, expires_at: TEST_NOW + 2 * HOUR + 30 * DAY });

      // Exactly one hour after the last touch it slides again.
      h.clock.set(TEST_NOW + 3 * HOUR);
      auth().authenticate(token);
      expect(storedSession(token)).toMatchObject({ last_used_at: TEST_NOW + 3 * HOUR, expires_at: TEST_NOW + 3 * HOUR + 30 * DAY });
    });

    it('slides a session by the lifetime of its own kind: seven days for a Mini App session', () => {
      const { token } = auth().loginWithInitData(initDataFor(7));
      expect(storedSession(token)).toMatchObject({ kind: 'miniapp', expires_at: TEST_NOW + 7 * DAY });

      h.clock.set(TEST_NOW + 2 * HOUR);
      expect(auth().authenticate(token)).toMatchObject({ kind: 'miniapp' });
      expect(storedSession(token)).toMatchObject({ last_used_at: TEST_NOW + 2 * HOUR, expires_at: TEST_NOW + 2 * HOUR + 7 * DAY });

      // Not used for seven days after that: gone, although a browser session would still have 23 days.
      h.clock.set(TEST_NOW + 2 * HOUR + 7 * DAY);
      expect(auth().authenticate(token)).toBeNull();
    });

    it('a used session outlives its original expiry', () => {
      const { token } = auth().loginWithInitData(initDataFor(7));
      for (let day = 1; day <= 20; day++) {
        h.clock.set(TEST_NOW + day * DAY);
        expect(auth().authenticate(token), `day ${day}`).not.toBeNull();
      }
    });

    it('a session used every day is rejected and deleted 180 days after it was created', () => {
      const { token } = browserLogin(7);
      for (let day = 1; day < 180; day++) {
        h.clock.set(TEST_NOW + day * DAY);
        expect(auth().authenticate(token), `day ${day}`).not.toBeNull();
      }
      h.clock.set(TEST_NOW + 180 * DAY - 1);
      expect(auth().authenticate(token)).not.toBeNull();
      expect(storedSession(token)!.expires_at).toBeGreaterThan(TEST_NOW + 180 * DAY);

      h.clock.set(TEST_NOW + 180 * DAY);
      expect(auth().authenticate(token)).toBeNull();
      expect(storedSession(token)).toBeUndefined();
    });

    it('logout invalidates that session only and is idempotent', () => {
      const first = browserLogin(7);
      const second = browserLogin(7);

      auth().logout(first.token);

      expect(auth().authenticate(first.token)).toBeNull();
      expect(auth().authenticate(second.token)).not.toBeNull();
      expect(() => auth().logout(first.token)).not.toThrow();
      expect(() => auth().logout('never-existed')).not.toThrow();
      expect(rowCount(h, 'auth_sessions')).toBe(1);
    });

    it('purgeExpired deletes expired sessions and dead login tokens and counts them', () => {
      seedUser(h, 8);
      expect(auth().purgeExpired()).toBe(0);

      const miniapp = auth().loginWithInitData(initDataFor(7)); // expires after 7 days
      const browser = browserLogin(7); // expires after 30 days; its login token is used
      auth().issueLoginLink(8); // unused, expires after 10 minutes
      expect(rowCount(h, 'login_tokens')).toBe(2);

      // The used login token is dead at once.
      expect(auth().purgeExpired()).toBe(1);
      expect(rowCount(h, 'login_tokens')).toBe(1);

      h.clock.advance(10 * MINUTE);
      expect(auth().purgeExpired()).toBe(1);
      expect(rowCount(h, 'login_tokens')).toBe(0);

      h.clock.set(TEST_NOW + 7 * DAY);
      const fresh = auth().issueLoginLink(8);
      expect(auth().purgeExpired()).toBe(1);
      expect(auth().authenticate(miniapp.token)).toBeNull();
      expect(auth().authenticate(browser.token)).not.toBeNull();
      expect(auth().loginWithLinkToken(fresh.token).user.id).toBe(8);

      h.clock.set(TEST_NOW + 60 * DAY);
      // The two browser sessions (user 7 and user 8) and the used login token of user 8.
      expect(auth().purgeExpired()).toBe(3);
      expect(rowCount(h, 'auth_sessions')).toBe(0);
      expect(rowCount(h, 'login_tokens')).toBe(0);
    });

    it('the 11th session of one user and kind deletes the least recently used one', () => {
      seedUser(h, 8);
      const otherKind = browserLogin(7);
      const otherUser = auth().loginWithInitData(initDataFor(8));

      const tokens: string[] = [];
      for (let i = 0; i < 10; i++) {
        h.clock.advance(MINUTE);
        tokens.push(auth().loginWithInitData(initDataFor(7)).token);
      }
      expect(rowCount(h, 'auth_sessions', "user_id = 7 AND kind = 'miniapp'")).toBe(10);

      // The oldest session is used again: it is no longer the least recently used one.
      h.clock.advance(2 * HOUR);
      expect(auth().authenticate(tokens[0]!)).not.toBeNull();
      h.clock.advance(MINUTE);

      const eleventh = auth().loginWithInitData(initDataFor(7)).token;

      expect(rowCount(h, 'auth_sessions', "user_id = 7 AND kind = 'miniapp'")).toBe(10);
      expect(auth().authenticate(tokens[1]!)).toBeNull();
      for (const token of [tokens[0]!, ...tokens.slice(2), eleventh]) expect(auth().authenticate(token)).not.toBeNull();
      // Other kinds and other users are untouched.
      expect(auth().authenticate(otherKind.token)).toMatchObject({ userId: 7, kind: 'browser' });
      expect(auth().authenticate(otherUser.token)).toMatchObject({ userId: 8, kind: 'miniapp' });
    });

    it('never deletes the session it has just created, even when all were used at the same instant', () => {
      const tokens = Array.from({ length: 12 }, () => auth().loginWithInitData(initDataFor(7)).token);
      expect(rowCount(h, 'auth_sessions')).toBe(10);
      expect(auth().authenticate(tokens[11]!)).not.toBeNull();
    });
  });

  describe('revoke', () => {
    it('signs the user out everywhere and leaves other users alone', () => {
      seedUser(h, 7);
      seedUser(h, 8);
      const mine = [browserLogin(7).token, browserLogin(7).token, auth().loginWithInitData(initDataFor(7)).token];
      const link = auth().issueLoginLink(7);
      const theirs = browserLogin(8).token;
      const theirLink = auth().issueLoginLink(8);

      expect(auth().revokeAll(7)).toBe(3);

      for (const token of mine) expect(auth().authenticate(token)).toBeNull();
      expectAppError(() => auth().loginWithLinkToken(link.token), 'unauthorized');
      expect(rowCount(h, 'auth_sessions', 'user_id = 7')).toBe(0);
      expect(rowCount(h, 'login_tokens', 'user_id = 7')).toBe(0);
      expect(auth().authenticate(theirs)).toMatchObject({ userId: 8 });
      expect(auth().loginWithLinkToken(theirLink.token).user.id).toBe(8);
    });

    it('returns 0 when there is nothing to revoke', () => {
      seedUser(h, 7);
      expect(auth().revokeAll(7)).toBe(0);
      expect(auth().revokeAll(404)).toBe(0);
      // An unused link alone is not a session, but it is revoked.
      const link = auth().issueLoginLink(7);
      expect(auth().revokeAll(7)).toBe(0);
      expectAppError(() => auth().loginWithLinkToken(link.token), 'unauthorized');
    });
  });

  describe('dev login', () => {
    it('is not_found unless devAuth is on', () => {
      expectAppError(() => auth().loginDev(), 'not_found');
      expect(rowCount(h, 'users')).toBe(0);
      expect(rowCount(h, 'auth_sessions')).toBe(0);
    });

    it('creates the development user once and a dev session each time', () => {
      const dev = createHarness({ config: { devAuth: true, devUserId: 99 } });

      const first = dev.services.auth.loginDev();
      expect(first).toEqual({
        token: `token-000001-${'x'.repeat(30)}`,
        expiresAt: TEST_NOW + 30 * DAY,
        user: { id: 99, firstName: 'Dev', username: null, foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' },
        settings: { mode: 'random' },
      });
      expect(dev.services.auth.authenticate(first.token)).toEqual({ userId: 99, kind: 'dev', tokenHash: sha256(first.token) });

      dev.clock.advance(MINUTE);
      const second = dev.services.auth.loginDev();
      expect(second.token).not.toBe(first.token);
      expect(second.user).toEqual(first.user);
      expect(dev.db.prepare('SELECT id, created_at, updated_at FROM users').all()).toEqual([{ id: 99, created_at: TEST_NOW, updated_at: TEST_NOW }]);
      dev.close();
    });

    it("does not overwrite an existing user's name", () => {
      const dev = createHarness({ config: { devAuth: true, devUserId: 7 } });
      seedUser(dev, 7);
      dev.services.settings.setMode(7, 'foreign_to_native');
      const result = dev.services.auth.loginDev();
      expect(result.user).toMatchObject({ id: 7, firstName: 'Тест', username: 'tester' });
      expect(result.settings).toEqual({ mode: 'foreign_to_native' });
      dev.close();
    });

    it('a dev session is rejected and deleted by authenticate when devAuth is off', () => {
      const dev = createHarness({ config: { devAuth: true } });
      const { token } = dev.services.auth.loginDev();
      const link = dev.services.auth.issueLoginLink(1);
      const browser = dev.services.auth.loginWithLinkToken(link.token);
      expect(dev.services.auth.authenticate(token)).toMatchObject({ kind: 'dev' });

      // The same database, opened by a later run without the flag.
      const later = createServices({
        db: dev.db,
        config: { ...dev.config, devAuth: false },
        clock: dev.clock,
        rng: () => 0,
        randomToken: () => 'unused',
        randomId: () => 'unused',
      });

      expect(later.auth.authenticate(token)).toBeNull();
      expect(dev.db.prepare('SELECT kind FROM auth_sessions').all()).toEqual([{ kind: 'browser' }]);
      // Other kinds of the same user keep working, and the flag does not bring the deleted session back.
      expect(later.auth.authenticate(browser.token)).toMatchObject({ userId: 1, kind: 'browser' });
      expect(dev.services.auth.authenticate(token)).toBeNull();
      dev.close();
    });
  });

  describe('time zone', () => {
    it('a valid zone of an initData login is stored, for a new and for an existing user', () => {
      expect(auth().loginWithInitData(initDataFor(7), { timezone: 'Europe/Berlin' }).user.timezone).toBe('Europe/Berlin');
      expect(auth().loginWithInitData(initDataFor(7), { timezone: 'America/New_York' }).user.timezone).toBe('America/New_York');
      expect(h.services.users.get(7).timezone).toBe('America/New_York');
    });

    it('an invalid zone of an initData login is ignored', () => {
      expect(auth().loginWithInitData(initDataFor(7), { timezone: 'Mars/Olympus' }).user.timezone).toBe('Europe/Kyiv');
      auth().loginWithInitData(initDataFor(7), { timezone: 'Europe/Berlin' });
      expect(auth().loginWithInitData(initDataFor(7), { timezone: 'not a zone' }).user.timezone).toBe('Europe/Berlin');
      expect(auth().loginWithInitData(initDataFor(7)).user.timezone).toBe('Europe/Berlin');
    });

    it('a link login stores a valid zone and ignores an invalid one', () => {
      seedUser(h, 7);
      expect(browserLogin(7, 'Europe/Berlin').user.timezone).toBe('Europe/Berlin');
      expect(h.services.users.get(7).timezone).toBe('Europe/Berlin');
      expect(browserLogin(7, 'Mars/Olympus').user.timezone).toBe('Europe/Berlin');
      expect(browserLogin(7).user.timezone).toBe('Europe/Berlin');
    });

    it('a dev login stores a valid zone and ignores an invalid one', () => {
      const dev = createHarness({ config: { devAuth: true } });
      expect(dev.services.auth.loginDev({ timezone: 'Mars/Olympus' }).user.timezone).toBe('Europe/Kyiv');
      expect(dev.services.auth.loginDev({ timezone: 'Europe/Berlin' }).user.timezone).toBe('Europe/Berlin');
      expect(dev.services.auth.loginDev({ timezone: 'nope' }).user.timezone).toBe('Europe/Berlin');
      expect(dev.services.users.get(1).timezone).toBe('Europe/Berlin');
      dev.close();
    });

    it('a failed link login does not change the zone', () => {
      seedUser(h, 7);
      expectAppError(() => auth().loginWithLinkToken('unknown-token-unknown-token', { timezone: 'Europe/Berlin' }), 'unauthorized');
      expect(h.services.users.get(7).timezone).toBe('Europe/Kyiv');
    });
  });
});
