// Every mutating service method is ONE transaction (6.9): when a statement in the middle fails, nothing of the call
// stays behind. The failures are provoked with SQLite triggers that abort a chosen write.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, seedCards, seedUser, signInitData } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { TRAINING_IDLE_MS } from '@words/core';
import { ask, expectAppError, recorded, rowCount, sessionRow } from './support';

describe('transactions', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
    seedUser(h, 7);
  });
  afterEach(() => h.close());

  /** Makes every `event` on `table` fail (optionally only `when` holds) until the returned function is called. */
  function failOn(event: 'INSERT' | 'UPDATE' | 'DELETE', table: string, when = '1'): () => void {
    const name = `fail_${event.toLowerCase()}_${table}`;
    h.db.exec(`CREATE TRIGGER ${name} BEFORE ${event} ON ${table} WHEN ${when} BEGIN SELECT RAISE(ABORT, 'provoked failure'); END;`);
    return () => h.db.exec(`DROP TRIGGER ${name}`);
  }

  it('cards.add: a failure on the third card leaves no card and no batch', () => {
    failOn('INSERT', 'cards', "NEW.foreign_key = 'drei'");
    expect(() => h.services.cards.add(7, { kind: 'text', text: 'eins --- один\nzwei --- два\ndrei --- три' })).toThrow('provoked failure');
    expect(rowCount(h, 'cards')).toBe(0);
    expect(rowCount(h, 'add_batches')).toBe(0);
    expect(h.db.inTransaction).toBe(false);
  });

  it('cards.undoAdd: when the batch cannot be marked, its cards stay', () => {
    const batch = h.services.cards.add(7, { kind: 'text', text: 'eins --- один\nzwei --- два' });
    const restore = failOn('UPDATE', 'add_batches');
    expect(() => h.services.cards.undoAdd(7, batch.batchId!)).toThrow('provoked failure');
    expect(rowCount(h, 'cards')).toBe(2);

    restore();
    expect(h.services.cards.undoAdd(7, batch.batchId!)).toEqual({ removed: 2 });
  });

  it('training.answer: when the statistics cannot be written, progress and session are untouched', () => {
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    h.services.settings.setMode(7, 'foreign_to_native');
    const question = ask(h, 7);
    const before = recorded(h);
    const restore = failOn('INSERT', 'daily_stats');

    expect(() => h.services.training.answer(7, 'web', { questionId: question.id, answer: 'собака' })).toThrow('provoked failure');
    expect(() => h.services.training.reveal(7, 'web', { questionId: question.id })).toThrow('provoked failure');

    expect(recorded(h)).toEqual(before);
    expect(rowCount(h, 'progress')).toBe(0);
    expect(h.db.inTransaction).toBe(false);

    // Nothing was recorded, so the same question can still be answered - once.
    restore();
    const result = h.services.training.answer(7, 'web', { questionId: question.id, answer: 'собака' });
    expect(result).toMatchObject({ replayed: false, outcome: { verdict: 'correct' }, state: { session: { answered: 1 } } });
  });

  it('training.answer: when the next question cannot be stored, the answer is not recorded either', () => {
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    const question = ask(h, 7);
    const before = recorded(h);
    failOn('UPDATE', 'training_sessions', 'NEW.question_id <> OLD.question_id');

    expect(() => h.services.training.answer(7, 'web', { questionId: question.id, answer: 'собака' })).toThrow('provoked failure');
    expect(recorded(h)).toEqual(before);
  });

  it('training.answer / reveal: the removal of an expired session is committed although the call throws no_session', () => {
    seedCards(h, 7, ['der Hund --- собака']);
    const question = ask(h, 7);
    h.clock.advance(TRAINING_IDLE_MS + 1);
    const error = expectAppError(() => h.services.training.reveal(7, 'web', { questionId: question.id }), 'no_session');
    expect(error.details).toEqual({ expired: true });
    expect(sessionRow(h, 7, 'web')).toBeUndefined();
    expect(h.db.inTransaction).toBe(false);
  });

  it('an AppError thrown in the middle of a method leaves no open transaction and no partial write', () => {
    const [card] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    expectAppError(() => h.services.cards.update(7, card!.id, { native: 'кішка', foreign: 'die Katze' }), 'duplicate');
    expectAppError(() => h.services.cards.undoAdd(7, 999), 'undo_unavailable');
    expectAppError(() => h.services.training.answer(7, 'web', { questionId: 'x', answer: 'y' }), 'no_session');
    expectAppError(() => h.services.auth.loginWithLinkToken('unknown'), 'unauthorized');
    expect(h.db.inTransaction).toBe(false);
    expect(h.services.cards.get(7, card!.id)).toEqual(card);
  });

  it('auth.loginWithLinkToken: when the session cannot be created, the link stays unused', () => {
    const link = h.services.auth.issueLoginLink(7);
    const restore = failOn('INSERT', 'auth_sessions');
    expect(() => h.services.auth.loginWithLinkToken(link.token, { timezone: 'Europe/Berlin' })).toThrow('provoked failure');
    expect(h.db.prepare('SELECT used_at FROM login_tokens').get()).toEqual({ used_at: null });
    expect(h.services.users.get(7).timezone).toBe('Europe/Kyiv');

    restore();
    expect(h.services.auth.loginWithLinkToken(link.token).user.id).toBe(7);
  });

  it('auth.loginWithInitData: when the session cannot be created, the user is not created either', () => {
    failOn('INSERT', 'auth_sessions');
    const initData = signInitData({ auth_date: String(h.clock.now() / 1000), user: '{"id":55,"first_name":"Нова"}' });
    expect(() => h.services.auth.loginWithInitData(initData)).toThrow('provoked failure');
    expectAppError(() => h.services.users.get(55), 'not_found');
  });

  it('auth.issueLoginLink: when the new link cannot be stored, the previous one stays valid', () => {
    const first = h.services.auth.issueLoginLink(7);
    const restore = failOn('INSERT', 'login_tokens');
    expect(() => h.services.auth.issueLoginLink(7)).toThrow('provoked failure');
    restore();
    expect(h.services.auth.loginWithLinkToken(first.token).user.id).toBe(7);
  });

  it('auth.revokeAll: sessions and login links go together or not at all', () => {
    const session = h.services.auth.loginWithLinkToken(h.services.auth.issueLoginLink(7).token);
    const link = h.services.auth.issueLoginLink(7);
    const restore = failOn('DELETE', 'auth_sessions');
    expect(() => h.services.auth.revokeAll(7)).toThrow('provoked failure');
    expect(rowCount(h, 'login_tokens')).toBe(1);

    restore();
    expect(h.services.auth.authenticate(session.token)).not.toBeNull();
    expect(h.services.auth.loginWithLinkToken(link.token).user.id).toBe(7);
  });

  it('services are synchronous: every method returns a plain value, never a thenable', () => {
    seedCards(h, 7, ['der Hund --- собака']);
    const values: unknown[] = [
      h.services.users.get(7),
      h.services.settings.setMode(7, 'random'),
      h.services.cards.list(7),
      h.services.training.start(7, 'web'),
      h.services.training.stop(7, 'web'),
      h.services.stats.get(7),
      h.services.auth.issueLoginLink(7),
      h.services.auth.purgeExpired(),
      h.services.botState.get(7),
    ];
    for (const value of values) expect(typeof (value as { then?: unknown } | null)?.then).toBe('undefined');
    expect(h.services.botState.setList(7, { ctx: 'aaaaaa', query: '', offset: 0 })).toBeUndefined();
    expect(h.services.auth.logout('nothing')).toBeUndefined();
  });
});
