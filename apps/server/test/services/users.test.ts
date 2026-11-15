import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, seedCards, seedUser, TEST_NOW } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { ask, expectAppError } from './support';

interface StoredUser {
  first_name: string;
  username: string | null;
  language_code: string | null;
  foreign_lang: string;
  native_lang: string;
  mode: string;
  timezone: string;
  created_at: number;
  updated_at: number;
}

describe('users and settings', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
  });
  afterEach(() => h.close());

  const stored = (id: number): StoredUser | undefined =>
    h.db.prepare<[number], StoredUser>('SELECT * FROM users WHERE id = ?').get(id);

  describe('users.upsertFromTelegram', () => {
    it('creates the user with the defaults on first contact', () => {
      const user = h.services.users.upsertFromTelegram({ id: 7, firstName: 'Оля', username: 'olya', languageCode: 'uk' });
      expect(user).toEqual({ id: 7, firstName: 'Оля', username: 'olya', foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' });
      expect(stored(7)).toMatchObject({
        first_name: 'Оля',
        username: 'olya',
        language_code: 'uk',
        foreign_lang: 'de',
        native_lang: 'uk',
        mode: 'random',
        timezone: 'Europe/Kyiv',
        created_at: TEST_NOW,
        updated_at: TEST_NOW,
      });
      expect(h.services.settings.get(7)).toEqual({ mode: 'random' });
    });

    it('takes the default time zone from the configuration', () => {
      const other = createHarness({ config: { defaultTimezone: 'America/New_York' } });
      expect(seedUser(other).timezone).toBe('America/New_York');
      other.close();
    });

    it('stores a missing username and language code as NULL', () => {
      const user = h.services.users.upsertFromTelegram({ id: 7, firstName: 'Оля' });
      expect(user.username).toBeNull();
      expect(stored(7)).toMatchObject({ username: null, language_code: null });
    });

    it('a second upsert with a changed first name updates it', () => {
      seedUser(h);
      h.clock.advance(5000);
      const user = h.services.users.upsertFromTelegram({ id: 7, firstName: 'Новий', username: 'tester' });
      expect(user.firstName).toBe('Новий');
      expect(stored(7)).toMatchObject({ first_name: 'Новий', created_at: TEST_NOW, updated_at: TEST_NOW + 5000 });
      expect(h.services.users.get(7).firstName).toBe('Новий');
    });

    it.each([
      ['username', { id: 7, firstName: 'Тест', username: 'renamed' }, { username: 'renamed' }],
      ['username removed', { id: 7, firstName: 'Тест', username: null }, { username: null }],
      ['language code', { id: 7, firstName: 'Тест', username: 'tester', languageCode: 'de' }, { language_code: 'de' }],
    ])('refreshes a changed %s', (_name, profile, expected) => {
      seedUser(h);
      h.clock.advance(5000);
      h.services.users.upsertFromTelegram(profile);
      expect(stored(7)).toMatchObject({ ...expected, updated_at: TEST_NOW + 5000 });
    });

    it('an unchanged upsert does not change updated_at', () => {
      seedUser(h);
      h.clock.advance(5000);
      const again = seedUser(h);
      expect(again).toEqual({ id: 7, firstName: 'Тест', username: 'tester', foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' });
      expect(stored(7)?.updated_at).toBe(TEST_NOW);
    });

    it('does not reset the mode of an existing user', () => {
      seedUser(h);
      h.services.settings.setMode(7, 'native_to_foreign');
      h.services.users.upsertFromTelegram({ id: 7, firstName: 'Інше імʼя', username: 'tester' });
      expect(h.services.settings.get(7)).toEqual({ mode: 'native_to_foreign' });
    });

    it('stores a valid time zone of a new user and ignores an invalid one', () => {
      const berlin = h.services.users.upsertFromTelegram({ id: 7, firstName: 'A' }, { timezone: 'Europe/Berlin' });
      expect(berlin.timezone).toBe('Europe/Berlin');
      const invalid = h.services.users.upsertFromTelegram({ id: 8, firstName: 'B' }, { timezone: 'Mars/Olympus' });
      expect(invalid.timezone).toBe('Europe/Kyiv');
      const empty = h.services.users.upsertFromTelegram({ id: 9, firstName: 'C' }, { timezone: '' });
      expect(empty.timezone).toBe('Europe/Kyiv');
    });

    it("replaces an existing user's zone by a valid one and keeps it when the new one is invalid or absent", () => {
      seedUser(h);
      h.clock.advance(1000);
      expect(h.services.users.upsertFromTelegram({ id: 7, firstName: 'Тест', username: 'tester' }, { timezone: 'Europe/Berlin' }).timezone).toBe(
        'Europe/Berlin',
      );
      expect(stored(7)).toMatchObject({ timezone: 'Europe/Berlin', updated_at: TEST_NOW + 1000 });

      h.clock.advance(1000);
      expect(h.services.users.upsertFromTelegram({ id: 7, firstName: 'Тест', username: 'tester' }, { timezone: 'Mars/Olympus' }).timezone).toBe(
        'Europe/Berlin',
      );
      expect(seedUser(h).timezone).toBe('Europe/Berlin');
      // The same zone again is not a change either.
      h.services.users.upsertFromTelegram({ id: 7, firstName: 'Тест', username: 'tester' }, { timezone: 'Europe/Berlin' });
      expect(stored(7)?.updated_at).toBe(TEST_NOW + 1000);
    });

    it('keeps users apart', () => {
      seedUser(h, 7);
      h.services.users.upsertFromTelegram({ id: 8, firstName: 'Друга', username: 'second' });
      expect(h.services.users.get(7).firstName).toBe('Тест');
      expect(h.services.users.get(8)).toMatchObject({ id: 8, firstName: 'Друга', username: 'second' });
    });
  });

  describe('users.get', () => {
    it('returns the user', () => {
      seedUser(h);
      expect(h.services.users.get(7)).toEqual({ id: 7, firstName: 'Тест', username: 'tester', foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' });
    });

    it('throws not_found for an unknown id', () => {
      expectAppError(() => h.services.users.get(404), 'not_found');
    });
  });

  describe('settings', () => {
    it('setMode persists and is visible through settings.get', () => {
      seedUser(h);
      h.clock.advance(3000);
      expect(h.services.settings.setMode(7, 'foreign_to_native')).toEqual({ mode: 'foreign_to_native' });
      expect(h.services.settings.get(7)).toEqual({ mode: 'foreign_to_native' });
      expect(stored(7)).toMatchObject({ mode: 'foreign_to_native', updated_at: TEST_NOW + 3000 });
      expect(h.services.settings.setMode(7, 'random')).toEqual({ mode: 'random' });
      expect(h.services.settings.get(7)).toEqual({ mode: 'random' });
    });

    it('changes the mode of that user only', () => {
      seedUser(h, 7);
      seedUser(h, 8);
      h.services.settings.setMode(7, 'native_to_foreign');
      expect(h.services.settings.get(8)).toEqual({ mode: 'random' });
    });

    it('does not touch an active training session', () => {
      seedUser(h);
      h.services.settings.setMode(7, 'foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака']);
      const before = ask(h, 7);
      h.services.settings.setMode(7, 'native_to_foreign');
      expect(ask(h, 7)).toEqual(before);
    });

    it('throws not_found for an unknown user', () => {
      expectAppError(() => h.services.settings.get(404), 'not_found');
      expectAppError(() => h.services.settings.setMode(404, 'random'), 'not_found');
    });
  });
});
