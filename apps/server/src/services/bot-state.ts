// BotStateService: the bot's per-user conversation state (pending input, list view, delivered training prompt).
// One row per user, created lazily by every writer; the bot is the only caller.
import { PENDING_TTL_MS, RECORD_TTL_MS } from '@words/core';
import type { BotStateService, ServiceDeps } from '../contracts';
import { AppError } from '../errors';
import { toBotState } from './rows';
import type { BotStateRow } from './rows';

export function createBotStateService(deps: ServiceDeps): BotStateService {
  const { db, clock } = deps;

  const select = db.prepare<{ userId: number }, BotStateRow>('SELECT * FROM bot_state WHERE user_id = @userId');

  // Every writer is an upsert whose INSERT part selects from `users`: the row is created when missing, and a user id
  // that does not exist changes nothing (reported as not_found by `write`).
  const upsertPending = db.prepare<{
    userId: number;
    kind: string | null;
    cardId: number | null;
    messageId: number | null;
    expiresAt: number | null;
    now: number;
  }>(`
    INSERT INTO bot_state (user_id, pending_kind, pending_card_id, pending_message_id, pending_expires_at, updated_at)
    SELECT u.id, @kind, @cardId, @messageId, @expiresAt, @now FROM users u WHERE u.id = @userId
    ON CONFLICT(user_id) DO UPDATE SET
      pending_kind = excluded.pending_kind,
      pending_card_id = excluded.pending_card_id,
      pending_message_id = excluded.pending_message_id,
      pending_expires_at = excluded.pending_expires_at,
      updated_at = excluded.updated_at`);
  const upsertList = db.prepare<{ userId: number; ctx: string; query: string; offset: number; now: number }>(`
    INSERT INTO bot_state (user_id, list_ctx, list_query, list_offset, updated_at)
    SELECT u.id, @ctx, @query, @offset, @now FROM users u WHERE u.id = @userId
    ON CONFLICT(user_id) DO UPDATE SET
      list_ctx = excluded.list_ctx,
      list_query = excluded.list_query,
      list_offset = excluded.list_offset,
      updated_at = excluded.updated_at`);
  // A re-sent prompt of the same question keeps the id of the first message that showed it.
  const upsertPrompt = db.prepare<{ userId: number; messageId: number; questionId: string; now: number }>(`
    INSERT INTO bot_state (user_id, prompt_message_id, prompt_question_id, prompt_first_message_id, updated_at)
    SELECT u.id, @messageId, @questionId, @messageId, @now FROM users u WHERE u.id = @userId
    ON CONFLICT(user_id) DO UPDATE SET
      prompt_first_message_id = CASE
        WHEN bot_state.prompt_question_id IS excluded.prompt_question_id
          THEN coalesce(bot_state.prompt_first_message_id, excluded.prompt_message_id)
        ELSE excluded.prompt_message_id
      END,
      prompt_question_id = excluded.prompt_question_id,
      prompt_message_id = excluded.prompt_message_id,
      updated_at = excluded.updated_at`);
  const clearPromptButtons = db.prepare<{ userId: number; now: number }>(`
    INSERT INTO bot_state (user_id, updated_at)
    SELECT u.id, @now FROM users u WHERE u.id = @userId
    ON CONFLICT(user_id) DO UPDATE SET prompt_message_id = NULL, updated_at = excluded.updated_at`);
  const upsertGrammar = db.prepare<{ userId: number; itemId: string | null; messageId: number | null; now: number }>(`
    INSERT INTO bot_state (user_id, grammar_item_id, grammar_message_id, updated_at)
    SELECT u.id, @itemId, @messageId, @now FROM users u WHERE u.id = @userId
    ON CONFLICT(user_id) DO UPDATE SET
      grammar_item_id = excluded.grammar_item_id,
      grammar_message_id = excluded.grammar_message_id,
      updated_at = excluded.updated_at`);
  // The record mode: a start resets the count, a recorded message adds to it (the INSERT part takes `added` as the
  // first count), both move the expiry.
  const upsertRecordStart = db.prepare<{ userId: number; until: number; now: number }>(`
    INSERT INTO bot_state (user_id, record_until, record_count, updated_at)
    SELECT u.id, @until, 0, @now FROM users u WHERE u.id = @userId
    ON CONFLICT(user_id) DO UPDATE SET
      record_until = excluded.record_until,
      record_count = 0,
      updated_at = excluded.updated_at`);
  const upsertRecordAdded = db.prepare<{ userId: number; until: number; added: number; now: number }>(`
    INSERT INTO bot_state (user_id, record_until, record_count, updated_at)
    SELECT u.id, @until, @added, @now FROM users u WHERE u.id = @userId
    ON CONFLICT(user_id) DO UPDATE SET
      record_until = excluded.record_until,
      record_count = bot_state.record_count + excluded.record_count,
      updated_at = excluded.updated_at`);
  const clearRecord = db.prepare<{ userId: number; now: number }>(`
    UPDATE bot_state SET record_until = NULL, updated_at = @now WHERE user_id = @userId`);
  const clearPromptAll = db.prepare<{ userId: number; now: number }>(`
    INSERT INTO bot_state (user_id, updated_at)
    SELECT u.id, @now FROM users u WHERE u.id = @userId
    ON CONFLICT(user_id) DO UPDATE SET
      prompt_message_id = NULL, prompt_question_id = NULL, prompt_first_message_id = NULL, updated_at = excluded.updated_at`);

  /** One BEGIN IMMEDIATE transaction around a single upsert. */
  const write = (userId: number, upsert: () => { changes: number }): void => {
    db.transaction(() => {
      if (upsert().changes === 0) throw new AppError('not_found', `user ${userId} not found`);
    }).immediate();
  };

  return {
    // Never writes: an expired pending step is only reported, the bot decides when to clear it.
    get: (userId) => toBotState(select.get({ userId }), clock.now()),

    setPending(userId, pending) {
      const now = clock.now();
      const cardId = pending.kind === 'search_query' ? null : pending.cardId;
      write(userId, () =>
        upsertPending.run({ userId, kind: pending.kind, cardId, messageId: pending.messageId, expiresAt: now + PENDING_TTL_MS, now }),
      );
    },

    clearPending(userId) {
      const now = clock.now();
      write(userId, () => upsertPending.run({ userId, kind: null, cardId: null, messageId: null, expiresAt: null, now }));
    },

    setList(userId, list) {
      const now = clock.now();
      write(userId, () => upsertList.run({ userId, ctx: list.ctx, query: list.query, offset: list.offset, now }));
    },

    setPrompt(userId, messageId, questionId) {
      const now = clock.now();
      write(userId, () => upsertPrompt.run({ userId, messageId, questionId, now }));
    },

    clearPrompt(userId, scope) {
      const now = clock.now();
      write(userId, () => (scope === 'all' ? clearPromptAll : clearPromptButtons).run({ userId, now }));
    },

    setGrammarPrompt(userId, itemId, messageId) {
      const now = clock.now();
      write(userId, () => upsertGrammar.run({ userId, itemId, messageId, now }));
    },

    startRecording(userId) {
      const now = clock.now();
      write(userId, () => upsertRecordStart.run({ userId, until: now + RECORD_TTL_MS, now }));
    },

    recordAdded(userId, added) {
      const now = clock.now();
      write(userId, () => upsertRecordAdded.run({ userId, until: now + RECORD_TTL_MS, added, now }));
    },

    stopRecording(userId) {
      const now = clock.now();
      let count: number | null = null;
      db.transaction(() => {
        const row = select.get({ userId });
        if (row?.record_until == null || row.record_until <= now) return;
        count = row.record_count;
        if (clearRecord.run({ userId, now }).changes === 0) throw new AppError('not_found', `user ${userId} not found`);
      }).immediate();
      return count;
    },
  };
}
