// The harness is the contract that the API and BOT tests build on: its documented behaviour (6.11) is pinned here.
import { describe, expect, it } from 'vitest';
import { systemDeps } from '../../src/services';
import { validateInitData } from '../../src/services/init-data';
import { createHarness, seedCards, seedUser, signInitData, TEST_BOT_TOKEN, TEST_NOW, TEST_PUBLIC_URL } from '../helpers/harness';
import { ask, questionOf } from './support';

describe('test harness', () => {
  it('exposes the documented constants', () => {
    expect(TEST_NOW).toBe(1_700_000_000_000);
    expect(new Date(TEST_NOW).toISOString()).toBe('2023-11-14T22:13:20.000Z');
    expect(TEST_BOT_TOKEN).toBe('123456:TEST_TOKEN_abcdefghijklmnopqrstuvwxyz');
    expect(TEST_PUBLIC_URL).toBe('https://words.test');
  });

  it('has the documented default configuration', () => {
    const h = createHarness();
    expect(h.config).toEqual({
      nodeEnv: 'test',
      host: '127.0.0.1',
      port: 0,
      databasePath: ':memory:',
      botToken: TEST_BOT_TOKEN,
      publicUrl: 'https://words.test',
      publicUrlIsHttps: true,
      botMode: 'polling',
      botModeExplicit: false,
      webhookUrl: 'https://words.test/api/tg/webhook',
      webhookSecret: 'test-secret',
      devAuth: false,
      devUserId: 1,
      defaultTimezone: 'Europe/Kyiv',
      logLevel: 'silent',
      webDist: null,
      trustProxy: false,
      foreignLang: 'de',
      grammar: true,
      webBasePath: '/web/',
    });
    expect(h.db.memory).toBe(true);
    expect(h.db.pragma('user_version', { simple: true })).toBe(8);
    h.close();
    expect(h.db.open).toBe(false);
  });

  it('merges configuration overrides and uses them in the services', () => {
    const h = createHarness({ config: { devAuth: true, devUserId: 5, publicUrl: 'http://localhost:5173', publicUrlIsHttps: false } });
    expect(h.config).toMatchObject({ devAuth: true, devUserId: 5, publicUrl: 'http://localhost:5173', publicUrlIsHttps: false, botToken: TEST_BOT_TOKEN });
    expect(h.services.auth.loginDev().user.id).toBe(5);
    expect(h.services.auth.issueLoginLink(5).url).toMatch(/^http:\/\/localhost:5173\/web\/login#token=/);
    h.close();
  });

  it('h.config is the very object the services read at call time: changing it simulates a later run with another configuration', () => {
    const h = createHarness({ config: { devAuth: true } });
    const { token } = h.services.auth.loginDev();
    expect(h.services.auth.authenticate(token)).toMatchObject({ kind: 'dev' });

    h.config.devAuth = false;

    expect(h.services.auth.authenticate(token)).toBeNull();
    expect(() => h.services.auth.loginDev()).toThrow('the development login is disabled');
    h.close();
  });

  it('has a fake clock that starts at TEST_NOW (or the given instant) and moves only when told', () => {
    const h = createHarness();
    expect(h.clock.now()).toBe(TEST_NOW);
    h.clock.advance(1500);
    expect(h.clock.now()).toBe(TEST_NOW + 1500);
    h.clock.set(42);
    expect(h.clock.now()).toBe(42);
    h.close();

    const later = createHarness({ now: 1_800_000_000_000 });
    expect(later.clock.now()).toBe(1_800_000_000_000);
    expect(seedCards(later, seedUser(later).id, ['der Hund --- собака'])[0]!.createdAt).toBe(1_800_000_000_000);
    later.close();
  });

  it('numbers question ids q000000001, q000000002, …', () => {
    const h = createHarness();
    seedUser(h);
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    const first = ask(h, 7, 'web');
    expect(first.id).toBe('q000000001');
    expect(first.id).toMatch(/^[a-z0-9]{10}$/);
    expect(ask(h, 7, 'bot').id).toBe('q000000002');
    const next = h.services.training.reveal(7, 'web', { questionId: first.id });
    expect(questionOf(next.state).id).toBe('q000000003');
    h.close();
  });

  it("numbers tokens 'token-000001-' … padded with x to 43 characters", () => {
    const h = createHarness();
    seedUser(h);
    const link = h.services.auth.issueLoginLink(7);
    expect(link.token).toBe('token-000001-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');
    expect(link.token).toHaveLength(43);
    const session = h.services.auth.loginWithLinkToken(link.token);
    expect(session.token).toBe('token-000002-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');
    // The shape a bearer token must have on the HTTP side (7.4).
    expect(session.token).toMatch(/^[A-Za-z0-9_-]{20,200}$/);
    h.close();
  });

  it('rng() returns the pushed values in order and 0 when the queue is empty', () => {
    const h = createHarness();
    seedUser(h);
    h.services.settings.setMode(7, 'foreign_to_native');
    const cards = seedCards(h, 7, ['eins --- один', 'zwei --- два', 'drei --- три']);
    // Three reviews of box 1, all due: the due tier takes candidates[floor(rng() * 3)].
    const due = h.db.prepare("INSERT INTO progress (card_id, direction, box, due_at, last_seen_at) VALUES (?, 'foreign_to_native', 1, ?, ?)");
    for (const card of cards) due.run(card.id, TEST_NOW - 1, TEST_NOW - 1);

    h.rng.push(0.5, 0.99);
    expect(ask(h, 7, 'web').prompt).toBe('zwei');
    expect(ask(h, 7, 'bot').prompt).toBe('drei');
    h.services.training.stop(7, 'web');
    expect(ask(h, 7, 'web').prompt).toBe('eins');
    h.close();
  });

  it('seedUser creates the documented user, by default with id 7', () => {
    const h = createHarness();
    expect(seedUser(h)).toEqual({ id: 7, firstName: 'Тест', username: 'tester', foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' });
    expect(seedUser(h, 12).id).toBe(12);
    expect(h.services.users.get(12).firstName).toBe('Тест');
    h.close();
  });

  it('seedCards adds the lines as one text and returns the added cards in input order', () => {
    const h = createHarness();
    seedUser(h);
    const cards = seedCards(h, 7, ['der Hund --- собака', 'not a card', 'кішка --- die Katze', 'der Hund --- собака']);
    expect(cards.map((c) => [c.foreign, c.native])).toEqual([
      ['der Hund', 'собака'],
      ['die Katze', 'кішка'],
    ]);
    expect(h.services.cards.getLastAdd(7)).toMatchObject({ count: 2 });
    h.close();
  });

  it('signInitData builds initData that validateInitData accepts, for the test token and for another one', () => {
    const fields = { auth_date: '1700000000', user: '{"id":7,"first_name":"Тест & Co"}', start_param: 'a b+c' };
    const signed = signInitData(fields);
    expect(signed).toMatch(/&hash=[0-9a-f]{64}$/);
    expect(validateInitData(signed, TEST_BOT_TOKEN, TEST_NOW)).toMatchObject({ ok: true, profile: { id: 7, firstName: 'Тест & Co' } });

    const other = '999:OTHER_TOKEN_abcdefghijklmnopqrstuvwxyz';
    expect(validateInitData(signInitData(fields, other), other, TEST_NOW)).toMatchObject({ ok: true });
    expect(validateInitData(signInitData(fields, other), TEST_BOT_TOKEN, TEST_NOW)).toEqual({ ok: false, reason: 'bad_hash' });
  });
});

describe('systemDeps', () => {
  it('provides a real clock, randomness in [0, 1), 43-character tokens and 10-character ids', () => {
    const h = createHarness();
    const deps = systemDeps(h.db, h.config);
    expect(deps.db).toBe(h.db);
    expect(deps.config).toBe(h.config);

    const before = Date.now();
    const now = deps.clock.now();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());

    for (let i = 0; i < 50; i++) {
      const r = deps.rng();
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
      expect(deps.randomId()).toMatch(/^[a-z0-9]{10}$/);
      expect(deps.randomToken(32)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
    expect(new Set(Array.from({ length: 50 }, () => deps.randomToken(32))).size).toBe(50);
    expect(new Set(Array.from({ length: 50 }, () => deps.randomId())).size).toBe(50);
    h.close();
  });
});
