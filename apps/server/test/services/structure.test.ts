// Structural rules of the service layer that no single behaviour test pins down (spec 5.1, 6.9, 14.4):
// every mutating method is exactly ONE db.transaction(...).immediate(), read-only methods open none, every statement
// is prepared once by createServices, and every statement on user-owned tables is scoped by the user id.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db, Services } from '../../src/contracts';
import { MODULE_WORD_SPLITS } from '@words/core';
import { openDatabase } from '../../src/db/database';
import { createServices } from '../../src/services';
import { createHarness, seedCards, seedUser, signInitData } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { ask, questionOf } from './support';

type TransactionMode = 'default' | 'deferred' | 'immediate' | 'exclusive';

interface Spy {
  /** One entry per transaction that was actually run, in order. */
  transactions: TransactionMode[];
  /** SQL of every statement prepared since the spy was installed. */
  prepared: string[];
  reset(): void;
}

/** Records how the services use the connection. They look `transaction` and `prepare` up on `db` when they call them. */
function spyOn(db: Db): Spy {
  const spy: Spy = {
    transactions: [],
    prepared: [],
    reset() {
      spy.transactions.length = 0;
      spy.prepared.length = 0;
    },
  };
  const transaction = db.transaction.bind(db);
  const prepare = db.prepare.bind(db);
  const target = db as unknown as { transaction: unknown; prepare: unknown };

  target.transaction = (fn: (...args: unknown[]) => unknown) => {
    const real = transaction(fn);
    const run =
      (mode: TransactionMode) =>
      (...args: unknown[]): unknown => {
        spy.transactions.push(mode);
        return mode === 'default' ? real(...args) : real[mode](...args);
      };
    return Object.assign(run('default'), { deferred: run('deferred'), immediate: run('immediate'), exclusive: run('exclusive') });
  };
  target.prepare = (sql: string) => {
    spy.prepared.push(sql);
    return prepare(sql);
  };
  return spy;
}

describe('structure of the service layer', () => {
  let h: Harness;
  let spy: Spy;
  let s: Services;

  beforeEach(() => {
    h = createHarness({ config: { devAuth: true, devUserId: 99 } });
    s = h.services;
    seedUser(h, 7);
    seedUser(h, 8);
    spy = spyOn(h.db);
  });
  afterEach(() => h.close());

  /** Runs one service call that must succeed and returns the transactions it opened. */
  function transactionsOf<T>(call: () => T): { modes: TransactionMode[]; value: T } {
    spy.reset();
    const value = call();
    expect(h.db.inTransaction, 'no transaction may stay open').toBe(false);
    return { modes: [...spy.transactions], value };
  }

  /** The same for a call that must throw. */
  function transactionsOfFailing(call: () => unknown): TransactionMode[] {
    spy.reset();
    expect(call).toThrow();
    expect(h.db.inTransaction, 'no transaction may stay open').toBe(false);
    return [...spy.transactions];
  }

  const ONE = ['immediate'];

  it('the spy sees how a transaction is run and what is prepared (self-check of this file)', () => {
    const tx = h.db.transaction((n: number) => n + 1);
    expect(tx(1)).toBe(2);
    expect(tx.deferred(2)).toBe(3);
    expect(tx.immediate(3)).toBe(4);
    expect(tx.exclusive(4)).toBe(5);
    expect(h.db.prepare('SELECT 1 AS one').get()).toEqual({ one: 1 });
    expect(spy.transactions).toEqual(['default', 'deferred', 'immediate', 'exclusive']);
    expect(spy.prepared).toEqual(['SELECT 1 AS one']);
  });

  it('users and settings: every writer is one immediate transaction', () => {
    expect(transactionsOf(() => s.users.upsertFromTelegram({ id: 71, firstName: 'Нова' }, { timezone: 'Europe/Berlin' })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.users.upsertFromTelegram({ id: 7, firstName: 'Тест', username: 'tester' })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.users.upsertFromTelegram({ id: 7, firstName: 'Інше' }, { timezone: 'Europe/Berlin' })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.settings.setMode(7, 'foreign_to_native')).modes).toEqual(ONE);
  });

  it('cards: every writer is one immediate transaction', () => {
    const add = transactionsOf(() => s.cards.add(7, { kind: 'text', text: 'eins --- один\nzwei --- два\nnonsense\neins --- один' }));
    expect(add.modes).toEqual(ONE);
    expect(add.value.added).toHaveLength(2);
    expect(transactionsOf(() => s.cards.add(7, { kind: 'pair', foreign: 'drei', native: 'три' })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.cards.add(7, { kind: 'text', text: 'nonsense' })).modes).toEqual(ONE);
    const [eins, zwei] = add.value.added;
    expect(transactionsOf(() => s.cards.update(7, eins!.id, { native: 'одиниця' })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.cards.update(7, eins!.id, { native: 'одиниця' })).modes).toEqual(ONE); // unchanged
    expect(transactionsOf(() => s.cards.remove(7, zwei!.id)).modes).toEqual(ONE);
    expect(transactionsOf(() => s.cards.undoAdd(7, add.value.batchId!)).modes).toEqual(ONE);
    expect(transactionsOf(() => s.cards.reconcileModuleSplits(MODULE_WORD_SPLITS)).modes).toEqual(ONE); // no user is left: still one
  });

  it('training: every method is one immediate transaction - also the replay, the repair and the idle paths', () => {
    expect(transactionsOf(() => s.training.getState(7, 'web')).modes).toEqual(ONE); // no cards
    expect(transactionsOf(() => s.training.start(7, 'web')).modes).toEqual(ONE); // no cards
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім']);

    const started = transactionsOf(() => s.training.start(7, 'web'));
    expect(started.modes).toEqual(ONE);
    const first = questionOf(started.value);
    expect(transactionsOf(() => s.training.start(7, 'web')).modes).toEqual(ONE); // already running
    expect(transactionsOf(() => s.training.getState(7, 'web')).modes).toEqual(ONE);

    const answered = transactionsOf(() => s.training.answer(7, 'web', { questionId: first.id, answer: 'щось' }));
    expect(answered.modes).toEqual(ONE);
    expect(answered.value.replayed).toBe(false);
    const replay = transactionsOf(() => s.training.reveal(7, 'web', { questionId: first.id }));
    expect(replay.modes).toEqual(ONE);
    expect(replay.value.replayed).toBe(true);

    const second = questionOf(answered.value.state);
    const revealed = transactionsOf(() => s.training.reveal(7, 'web', { questionId: second.id }));
    expect(revealed.modes).toEqual(ONE);

    // The asked card disappears: getState repairs the session inside its one transaction.
    const third = questionOf(revealed.value.state);
    s.cards.remove(7, third.cardId);
    const repaired = transactionsOf(() => s.training.getState(7, 'web'));
    expect(repaired.modes).toEqual(ONE);
    expect(questionOf(repaired.value).id).not.toBe(third.id);

    expect(transactionsOf(() => s.training.stop(7, 'web')).modes).toEqual(ONE);
    expect(transactionsOf(() => s.training.stop(7, 'web')).modes).toEqual(ONE); // nothing to stop
  });

  it('auth: every method that may write is one immediate transaction', () => {
    const issued = transactionsOf(() => s.auth.issueLoginLink(7));
    expect(issued.modes).toEqual(ONE);
    const login = transactionsOf(() => s.auth.loginWithLinkToken(issued.value.token, { timezone: 'Europe/Berlin' }));
    expect(login.modes).toEqual(ONE);
    const initData = signInitData({ auth_date: String(h.clock.now() / 1000), user: '{"id":70,"first_name":"Оля"}' });
    expect(transactionsOf(() => s.auth.loginWithInitData(initData, { timezone: 'Europe/Berlin' })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.auth.loginDev({ timezone: 'Europe/Berlin' })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.auth.authenticate(login.value.token)).modes).toEqual(ONE);
    expect(transactionsOf(() => s.auth.authenticate('unknown')).modes).toEqual(ONE);
    expect(transactionsOf(() => s.auth.logout(login.value.token)).modes).toEqual(ONE);
    expect(transactionsOf(() => s.auth.revokeAll(7)).modes).toEqual(ONE);
    expect(transactionsOf(() => s.auth.purgeExpired()).modes).toEqual(ONE);
  });

  it('botState: every writer is one immediate transaction', () => {
    expect(transactionsOf(() => s.botState.setPending(7, { kind: 'edit_foreign', cardId: 3, messageId: 5 })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.botState.clearPending(7)).modes).toEqual(ONE);
    expect(transactionsOf(() => s.botState.setList(7, { ctx: 'abc', query: 'hund', offset: 8 })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.botState.setPrompt(7, 10, 'q1')).modes).toEqual(ONE);
    expect(transactionsOf(() => s.botState.clearPrompt(7, 'buttons')).modes).toEqual(ONE);
    expect(transactionsOf(() => s.botState.clearPrompt(7, 'all')).modes).toEqual(ONE);
  });

  it('grammar: every method that reads or writes a round is one immediate transaction; the catalogue opens none', () => {
    expect(transactionsOf(() => s.grammar.topics(7)).modes).toEqual([]);
    expect(transactionsOf(() => s.grammar.topic(7, 'modal-verbs')).modes).toEqual([]);
    expect(transactionsOf(() => s.grammar.state(7, 'web')).modes).toEqual(ONE); // may remove an ended round
    const started = transactionsOf(() => s.grammar.start(7, 'web', { topic: 'modal-verbs', exercise: 'sentences' }));
    expect(started.modes).toEqual(ONE);
    if (started.value.status !== 'active') throw new Error('expected an active round');
    const firstItem = started.value.current.itemId;
    const answered = transactionsOf(() => s.grammar.answer(7, 'web', { itemId: firstItem, answer: 'x' }));
    expect(answered.modes).toEqual(ONE);
    if (answered.value.state.status !== 'active') throw new Error('expected an active round');
    const secondItem = answered.value.state.current.itemId;
    const revealed = transactionsOf(() => s.grammar.reveal(7, 'web', { itemId: secondItem }));
    expect(revealed.modes).toEqual(ONE);
    expect(transactionsOf(() => s.grammar.stop(7, 'web')).modes).toEqual(ONE);
    expect(transactionsOf(() => s.grammar.stop(7, 'web')).modes).toEqual(ONE); // nothing to stop
    expect(transactionsOf(() => s.grammar.start(7, 'web', { topic: 'modal-verbs', exercise: 'sentences', mode: 'weak' })).modes).toEqual(ONE);
    // an unknown topic is refused inside its one transaction
    expect(transactionsOfFailing(() => s.grammar.start(7, 'web', { topic: 'nope', exercise: 'sentences' }))).toEqual(ONE);
  });

  it('grammar variants: setVariant is one immediate transaction, also when it refuses; the page it returns opens none of its own', () => {
    expect(transactionsOf(() => s.grammar.setVariant(7, 'clock', 'official')).modes).toEqual(ONE);
    expect(transactionsOf(() => s.grammar.setVariant(7, 'clock', 'informal')).modes).toEqual(ONE);
    expect(transactionsOfFailing(() => s.grammar.setVariant(7, 'clock', 'loud'))).toEqual(ONE);
    expect(transactionsOfFailing(() => s.grammar.setVariant(7, 'nope', 'official'))).toEqual(ONE);
    expect(transactionsOfFailing(() => s.grammar.setVariant(7, 'modal-verbs', 'official'))).toEqual(ONE);
    expect(transactionsOf(() => s.grammar.topic(7, 'clock')).modes).toEqual([]);
    // a soft reject of an answer is still the one transaction of the answer, and it writes nothing
    const started = s.grammar.start(7, 'web', { topic: 'clock', exercise: 'clock-face' });
    if (started.status !== 'active') throw new Error('expected an active round');
    const retry = transactionsOf(() => s.grammar.answer(7, 'web', { itemId: started.current.itemId, answer: '11:30' }));
    expect(retry.modes).toEqual(ONE);
    expect(retry.value.verdict).toBe('retry');
  });

  it('module words: the vocabulary opens no transaction; adding the words is one immediate transaction, refused ids open none', () => {
    expect(transactionsOf(() => s.grammar.words(7, 'modal-verbs')).modes).toEqual([]);
    expect(transactionsOf(() => s.grammar.addWords(7, 'modal-verbs', { ids: ['mv-w-000'] })).modes).toEqual(ONE);
    expect(transactionsOf(() => s.grammar.addWords(7, 'modal-verbs', {})).modes).toEqual(ONE); // nothing left: still one, no rows
    expect(transactionsOfFailing(() => s.grammar.addWords(7, 'modal-verbs', { ids: ['mv-w-999'] }))).toEqual([]);
    expect(transactionsOfFailing(() => s.grammar.addWords(7, 'nope', {}))).toEqual([]);
    expect(transactionsOf(() => s.cards.addModuleWords(7, [{ moduleWordId: 'mv-w-001', foreign: 'wollen', native: 'хотіти' }])).modes).toEqual(ONE);
  });

  it('a method that fails on purpose opened one immediate transaction at most and left none open', () => {
    const [hund] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    const [theirs] = seedCards(h, 8, ['das Haus --- дім']);
    const question = ask(h, 7);
    const failures: Record<string, () => unknown> = {
      'settings.setMode (unknown user)': () => s.settings.setMode(404, 'random'),
      'cards.add (unknown user)': () => s.cards.add(404, { kind: 'text', text: 'a --- б' }),
      'cards.update (not_found)': () => s.cards.update(7, theirs!.id, { native: 'хата' }),
      'cards.update (validation)': () => s.cards.update(7, hund!.id, { native: '' }),
      'cards.update (duplicate)': () => s.cards.update(7, hund!.id, { foreign: 'die Katze', native: 'кішка' }),
      'cards.remove (not_found)': () => s.cards.remove(7, theirs!.id),
      'cards.undoAdd (unavailable)': () => s.cards.undoAdd(7, 2),
      'training.answer (stale)': () => s.training.answer(7, 'web', { questionId: 'nope', answer: 'x' }),
      'training.reveal (no session)': () => s.training.reveal(7, 'bot', { questionId: question.id }),
      'auth.issueLoginLink (unknown user)': () => s.auth.issueLoginLink(404),
      'auth.loginWithLinkToken (unknown)': () => s.auth.loginWithLinkToken('unknown'),
      'botState.setList (unknown user)': () => s.botState.setList(404, { ctx: '', query: '', offset: 0 }),
    };
    for (const [name, call] of Object.entries(failures)) expect(transactionsOfFailing(call), name).toEqual(ONE);

    // Rejected before anything is read: no transaction at all.
    expect(transactionsOfFailing(() => s.auth.loginWithInitData('hash=nope'))).toEqual([]);
    h.config.devAuth = false;
    expect(transactionsOfFailing(() => s.auth.loginDev())).toEqual([]);
  });

  it('read-only methods open no transaction', () => {
    const [hund] = seedCards(h, 7, ['der Hund --- собака']);
    s.botState.setPending(7, { kind: 'search_query', messageId: null });
    const reads: Record<string, () => unknown> = {
      'users.get': () => s.users.get(7),
      'settings.get': () => s.settings.get(7),
      'cards.list': () => s.cards.list(7, { query: 'hund' }),
      'cards.get': () => s.cards.get(7, hund!.id),
      'cards.getLastAdd': () => s.cards.getLastAdd(7),
      'stats.get': () => s.stats.get(7),
      'botState.get': () => s.botState.get(7),
    };
    for (const [name, call] of Object.entries(reads)) expect(transactionsOf(call).modes, name).toEqual([]);
  });

  it('prepares every statement once, in createServices: no method prepares SQL when it is called', () => {
    const [hund] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    spy.reset();

    s.users.upsertFromTelegram({ id: 7, firstName: 'Тест' }, { timezone: 'Europe/Berlin' });
    s.users.get(7);
    s.settings.setMode(7, 'native_to_foreign');
    s.settings.get(7);
    const batch = s.cards.add(7, { kind: 'text', text: 'lieben --- любити\nleben --- жити' });
    s.cards.add(7, { kind: 'pair', foreign: 'gut', native: 'добре' });
    s.cards.getLastAdd(7);
    s.cards.list(7, { query: 'lieb', limit: 5, offset: 0 });
    s.cards.get(7, hund!.id);
    s.cards.update(7, hund!.id, { foreign: 'der Köter' });
    const first = questionOf(s.training.start(7, 'web'));
    s.training.getState(7, 'web');
    // `leben` for `lieben`: the confusion guard runs as well.
    const answered = s.training.answer(7, 'web', { questionId: first.id, answer: 'leben' });
    s.training.answer(7, 'web', { questionId: first.id, answer: 'leben' });
    s.training.reveal(7, 'web', { questionId: questionOf(answered.state).id });
    s.training.stop(7, 'web');
    s.cards.undoAdd(7, batch.batchId!);
    s.cards.remove(7, hund!.id);
    s.stats.get(7);
    const session = s.auth.loginWithLinkToken(s.auth.issueLoginLink(7).token, { timezone: 'Europe/Kyiv' });
    s.auth.loginWithInitData(signInitData({ auth_date: String(h.clock.now() / 1000), user: '{"id":7,"first_name":"Тест"}' }));
    s.auth.loginDev();
    s.auth.authenticate(session.token);
    s.auth.logout(session.token);
    s.auth.revokeAll(7);
    s.auth.purgeExpired();
    s.botState.setPending(7, { kind: 'search_query', messageId: 1 });
    s.botState.clearPending(7);
    s.botState.setList(7, { ctx: 'a', query: '', offset: 0 });
    s.botState.setPrompt(7, 1, 'q');
    s.botState.clearPrompt(7, 'buttons');
    s.botState.clearPrompt(7, 'all');
    s.botState.get(7);
    s.cards.reconcileModuleSplits([]);
    s.grammar.setVariant(7, 'clock', 'official');
    s.grammar.topics(7);
    const clockRound = s.grammar.start(7, 'web', { topic: 'clock', exercise: 'set-clock' });
    if (clockRound.status === 'active') s.grammar.answer(7, 'web', { itemId: clockRound.current.itemId, answer: '12:00' });

    expect(spy.prepared).toEqual([]);
  });

  describe('statements', () => {
    const OWNED_TABLES = [
      'cards', 'progress', 'add_batches', 'training_sessions', 'daily_stats', 'grammar_rounds', 'grammar_attempts', 'module_reconciles',
      'grammar_settings',
    ];

    /** The SQL of every statement the services prepare, collapsed to one line each. */
    function statementsOfServices(): string[] {
      const db = openDatabase(':memory:');
      const recorder = spyOn(db);
      createServices({ db, config: h.config, clock: h.clock, rng: () => 0, randomToken: () => 'token', randomId: () => 'id' });
      const statements = recorder.prepared.map((sql) => sql.replace(/\s+/g, ' ').trim());
      db.close();
      return statements;
    }

    const touchesOwnedTable = (sql: string): boolean => OWNED_TABLES.some((table) => new RegExp(`\\b${table}\\b`).test(sql));
    /** `… WHERE user_id = @userId …`, directly or on the joined `cards` / `add_batches` row. */
    const FILTERS_BY_USER = /\buser_id = @userId\b/;
    /** A new row of a table that has the column: `INSERT INTO t (user_id, …) VALUES (@userId, …)`. */
    const INSERTS_FOR_USER = /^INSERT INTO (cards|add_batches|training_sessions|daily_stats|grammar_rounds|grammar_attempts|module_reconciles|grammar_settings) \(user_id\b[^)]*\) VALUES \(@userId\b/;

    it('every statement that touches cards, progress, add_batches, training sessions or statistics is scoped by the user id', () => {
      const owned = statementsOfServices().filter(touchesOwnedTable);
      // the module variants: read and written per user and topic
      expect(owned.filter((sql) => /\bgrammar_settings\b/.test(sql))).toHaveLength(2);
      expect(owned.length).toBeGreaterThan(20);
      for (const sql of owned) expect(FILTERS_BY_USER.test(sql) || INSERTS_FOR_USER.test(sql), sql).toBe(true);

      // There is no query "by card id only" and none "by batch id only".
      const byId = owned.filter((sql) => /\b(id|card_id|batch_id) (=|<>) @(cardId|batchId)\b/.test(sql));
      expect(byId.length).toBeGreaterThan(5);
      for (const sql of byId) expect(sql, sql).toMatch(FILTERS_BY_USER);

      // `progress` has no user column: it is only ever reached through the cards of that user.
      const progress = owned.filter((sql) => /\b(FROM|INTO|JOIN) progress\b/.test(sql));
      expect(progress.length).toBeGreaterThanOrEqual(3);
      for (const sql of progress) expect(sql, sql).toMatch(/\bc\.user_id = @userId\b/);
    });

    it('every other statement addresses one user, one token hash, is the purge of dead rows, or visits the users once (module word splits)', () => {
      const others = statementsOfServices().filter((sql) => !touchesOwnedTable(sql));
      expect(others.length).toBeGreaterThan(10);
      for (const sql of others) {
        const byUser = /@userId\b|\(@id\b/.test(sql);
        const byToken = /\btoken_hash = @tokenHash\b|VALUES \(@tokenHash\b/.test(sql);
        const purge = /^DELETE FROM (auth_sessions|login_tokens) WHERE expires_at <= @now\b/.test(sql);
        // The startup step of the module word splits visits every user once; it is the only statement of all users.
        const visitsUsers = sql === 'SELECT id FROM users ORDER BY id';
        expect(byUser || byToken || purge || visitsUsers, sql).toBe(true);
      }
    });

    it('uses named parameters only and never the clock of SQL', () => {
      for (const sql of statementsOfServices()) {
        expect(sql, sql).not.toContain('?');
        expect(sql, sql).not.toMatch(/\b(CURRENT_TIMESTAMP|CURRENT_DATE|CURRENT_TIME|unixepoch|strftime|datetime|julianday)\b/i);
      }
    });
  });
});
