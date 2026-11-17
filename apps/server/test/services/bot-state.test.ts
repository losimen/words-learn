import { PENDING_TTL_MS, RECORD_TTL_MS } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, seedUser, TEST_NOW } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { MINUTE, expectAppError, rowCount } from './support';

const DEFAULTS = {
  pending: null,
  expiredPending: null,
  list: { ctx: '', query: '', offset: 0 },
  promptMessageId: null,
  promptQuestionId: null,
  promptFirstMessageId: null,
  grammarItemId: null,
  grammarMessageId: null,
  recording: false,
};

describe('botState', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
    seedUser(h, 7);
    seedUser(h, 8);
  });
  afterEach(() => h.close());

  const botState = () => h.services.botState;

  it('returns the defaults for a user without a row and never writes on get', () => {
    expect(botState().get(7)).toEqual(DEFAULTS);
    expect(botState().get(404)).toEqual(DEFAULTS);
    expect(rowCount(h, 'bot_state')).toBe(0);
  });

  describe('pending input', () => {
    it('sets and clears a pending search', () => {
      botState().setPending(7, { kind: 'search_query', messageId: 55 });
      expect(botState().get(7)).toEqual({
        ...DEFAULTS,
        pending: { kind: 'search_query', messageId: 55, expiresAt: TEST_NOW + 10 * MINUTE },
      });

      botState().clearPending(7);
      expect(botState().get(7)).toEqual(DEFAULTS);
      expect(h.db.prepare('SELECT pending_kind, pending_card_id, pending_message_id, pending_expires_at FROM bot_state WHERE user_id = 7').get()).toEqual({
        pending_kind: null,
        pending_card_id: null,
        pending_message_id: null,
        pending_expires_at: null,
      });
    });

    it.each(['edit_foreign', 'edit_native'] as const)('sets a pending %s with its card and message', (kind) => {
      botState().setPending(7, { kind, cardId: 12, messageId: null });
      expect(botState().get(7).pending).toEqual({ kind, cardId: 12, messageId: null, expiresAt: TEST_NOW + PENDING_TTL_MS });
      botState().setPending(7, { kind, cardId: 13, messageId: 77 });
      expect(botState().get(7).pending).toEqual({ kind, cardId: 13, messageId: 77, expiresAt: TEST_NOW + PENDING_TTL_MS });
    });

    it('a new pending step replaces the previous one completely', () => {
      botState().setPending(7, { kind: 'edit_native', cardId: 12, messageId: 77 });
      h.clock.advance(MINUTE);
      botState().setPending(7, { kind: 'search_query', messageId: null });
      expect(botState().get(7).pending).toEqual({ kind: 'search_query', messageId: null, expiresAt: TEST_NOW + MINUTE + 10 * MINUTE });
      expect(h.db.prepare('SELECT pending_card_id FROM bot_state WHERE user_id = 7').get()).toEqual({ pending_card_id: null });
    });

    it('after ten minutes the step is reported as expired, not as pending', () => {
      botState().setPending(7, { kind: 'edit_foreign', cardId: 12, messageId: 77 });

      h.clock.advance(10 * MINUTE - 1);
      expect(botState().get(7)).toMatchObject({ pending: { kind: 'edit_foreign', cardId: 12, messageId: 77 }, expiredPending: null });

      h.clock.advance(1);
      expect(botState().get(7)).toMatchObject({ pending: null, expiredPending: { kind: 'edit_foreign', cardId: 12, messageId: 77 } });

      h.clock.advance(1);
      const state = botState().get(7);
      expect(state.pending).toBeNull();
      expect(state.expiredPending).toEqual({ kind: 'edit_foreign', cardId: 12, messageId: 77 });
      // get() only reports: the columns are still set.
      expect(h.db.prepare('SELECT pending_kind FROM bot_state WHERE user_id = 7').get()).toEqual({ pending_kind: 'edit_foreign' });
    });

    it('an expired search step carries its message id', () => {
      botState().setPending(7, { kind: 'search_query', messageId: 31 });
      h.clock.advance(10 * MINUTE + 1);
      expect(botState().get(7)).toMatchObject({ pending: null, expiredPending: { kind: 'search_query', messageId: 31 } });
    });

    it('clearPending empties an expired step as well', () => {
      botState().setPending(7, { kind: 'edit_native', cardId: 12, messageId: 77 });
      h.clock.advance(10 * MINUTE + 1);
      botState().clearPending(7);
      expect(botState().get(7)).toEqual(DEFAULTS);
    });

    it('setPending replaces an expired step', () => {
      botState().setPending(7, { kind: 'edit_native', cardId: 12, messageId: 77 });
      h.clock.advance(10 * MINUTE + 1);
      botState().setPending(7, { kind: 'search_query', messageId: 90 });
      expect(botState().get(7)).toMatchObject({
        pending: { kind: 'search_query', messageId: 90, expiresAt: h.clock.now() + 10 * MINUTE },
        expiredPending: null,
        grammarItemId: null,
        grammarMessageId: null,
      });
    });

    it('clearPending without a row creates it with nothing pending', () => {
      botState().clearPending(7);
      expect(rowCount(h, 'bot_state', 'user_id = 7')).toBe(1);
      expect(botState().get(7)).toEqual(DEFAULTS);
    });
  });

  describe('list view', () => {
    it('setList round-trips', () => {
      botState().setList(7, { ctx: 'a1b2c3', query: 'Hund <b>', offset: 16 });
      expect(botState().get(7).list).toEqual({ ctx: 'a1b2c3', query: 'Hund <b>', offset: 16 });
      botState().setList(7, { ctx: 'ffffff', query: '', offset: 0 });
      expect(botState().get(7).list).toEqual({ ctx: 'ffffff', query: '', offset: 0 });
    });

    it('does not touch the pending step or the prompt', () => {
      botState().setPending(7, { kind: 'search_query', messageId: 5 });
      botState().setPrompt(7, 10, 'q1');
      botState().setList(7, { ctx: 'a1b2c3', query: 'x', offset: 8 });
      expect(botState().get(7)).toEqual({
        pending: { kind: 'search_query', messageId: 5, expiresAt: TEST_NOW + 10 * MINUTE },
        expiredPending: null,
        grammarItemId: null,
        grammarMessageId: null,
        list: { ctx: 'a1b2c3', query: 'x', offset: 8 },
        promptMessageId: 10,
        promptQuestionId: 'q1',
        promptFirstMessageId: 10,
        recording: false,
      });
    });
  });

  describe('training prompt', () => {
    it('binds the first message of a question and keeps it when the prompt is re-sent', () => {
      botState().setPrompt(7, 10, 'q1');
      expect(botState().get(7)).toMatchObject({ promptMessageId: 10, promptQuestionId: 'q1', promptFirstMessageId: 10 });

      botState().setPrompt(7, 15, 'q1');
      expect(botState().get(7)).toMatchObject({ promptMessageId: 15, promptQuestionId: 'q1', promptFirstMessageId: 10 });

      botState().setPrompt(7, 20, 'q2');
      expect(botState().get(7)).toMatchObject({ promptMessageId: 20, promptQuestionId: 'q2', promptFirstMessageId: 20 });
    });

    it("clearPrompt('buttons') nulls only the message id", () => {
      botState().setPrompt(7, 10, 'q1');
      botState().setPrompt(7, 15, 'q1');
      botState().clearPrompt(7, 'buttons');
      expect(botState().get(7)).toMatchObject({ promptMessageId: null, promptQuestionId: 'q1', promptFirstMessageId: 10 });

      // The same question is shown again: its first message stays the first.
      botState().setPrompt(7, 30, 'q1');
      expect(botState().get(7)).toMatchObject({ promptMessageId: 30, promptQuestionId: 'q1', promptFirstMessageId: 10 });
    });

    it("clearPrompt('all') nulls all three and the next prompt starts afresh", () => {
      botState().setPrompt(7, 10, 'q1');
      botState().clearPrompt(7, 'all');
      expect(botState().get(7)).toMatchObject({ promptMessageId: null, promptQuestionId: null, promptFirstMessageId: null });

      botState().setPrompt(7, 40, 'q1');
      expect(botState().get(7)).toMatchObject({ promptMessageId: 40, promptQuestionId: 'q1', promptFirstMessageId: 40 });
    });

    it('clearPrompt keeps the pending step and the list view', () => {
      botState().setPending(7, { kind: 'edit_foreign', cardId: 3, messageId: 9 });
      botState().setList(7, { ctx: 'a1b2c3', query: 'q', offset: 8 });
      botState().setPrompt(7, 10, 'q1');
      botState().clearPrompt(7, 'all');
      expect(botState().get(7)).toMatchObject({
        pending: { kind: 'edit_foreign', cardId: 3, messageId: 9 },
        list: { ctx: 'a1b2c3', query: 'q', offset: 8 },
      });
    });

    it('clearPrompt without a row creates it with the defaults', () => {
      botState().clearPrompt(7, 'buttons');
      botState().clearPrompt(8, 'all');
      expect(rowCount(h, 'bot_state')).toBe(2);
      expect(botState().get(7)).toEqual(DEFAULTS);
      expect(botState().get(8)).toEqual(DEFAULTS);
    });
  });

  describe('record mode', () => {
    it('startRecording turns it on for RECORD_TTL_MS with an empty count', () => {
      botState().startRecording(7);
      expect(botState().get(7)).toMatchObject({ recording: true, pending: null });
      expect(h.db.prepare('SELECT record_until, record_count FROM bot_state WHERE user_id = 7').get()).toEqual({
        record_until: TEST_NOW + RECORD_TTL_MS,
        record_count: 0,
      });
    });

    it('recordAdded adds to the count and extends the expiry, also with 0', () => {
      botState().startRecording(7);
      h.clock.advance(MINUTE);
      botState().recordAdded(7, 2);
      h.clock.advance(MINUTE);
      botState().recordAdded(7, 0);
      h.clock.advance(MINUTE);
      botState().recordAdded(7, 1);
      expect(h.db.prepare('SELECT record_until, record_count FROM bot_state WHERE user_id = 7').get()).toEqual({
        record_until: TEST_NOW + 3 * MINUTE + RECORD_TTL_MS,
        record_count: 3,
      });
    });

    it('the mode is off after RECORD_TTL_MS without a recorded message', () => {
      botState().startRecording(7);
      h.clock.advance(RECORD_TTL_MS - 1);
      expect(botState().get(7).recording).toBe(true);
      h.clock.advance(1);
      expect(botState().get(7).recording).toBe(false);
    });

    it('stopRecording returns the count and turns the mode off; a second stop returns null', () => {
      botState().startRecording(7);
      botState().recordAdded(7, 2);
      expect(botState().stopRecording(7)).toBe(2);
      expect(botState().get(7).recording).toBe(false);
      expect(botState().stopRecording(7)).toBeNull();
    });

    it('stopRecording of an expired mode returns null and changes nothing', () => {
      botState().startRecording(7);
      botState().recordAdded(7, 4);
      h.clock.advance(RECORD_TTL_MS);
      expect(botState().stopRecording(7)).toBeNull();
      expect(h.db.prepare('SELECT record_count FROM bot_state WHERE user_id = 7').get()).toEqual({ record_count: 4 });
    });

    it('stopRecording without a row returns null and creates nothing', () => {
      expect(botState().stopRecording(8)).toBeNull();
      expect(rowCount(h, 'bot_state')).toBe(0);
    });

    it('a new start resets the count', () => {
      botState().startRecording(7);
      botState().recordAdded(7, 5);
      botState().stopRecording(7);
      botState().startRecording(7);
      expect(botState().get(7).recording).toBe(true);
      expect(botState().stopRecording(7)).toBe(0);
    });

    it('recordAdded creates the row for a user without one', () => {
      botState().recordAdded(8, 1);
      expect(botState().get(8).recording).toBe(true);
      expect(botState().stopRecording(8)).toBe(1);
    });

    it('does not touch the pending step or the training prompt', () => {
      botState().setPending(7, { kind: 'search_query', messageId: 5 });
      botState().setPrompt(7, 10, 'q1');
      botState().startRecording(7);
      botState().stopRecording(7);
      expect(botState().get(7)).toMatchObject({
        pending: { kind: 'search_query', messageId: 5, expiresAt: TEST_NOW + 10 * MINUTE },
        promptMessageId: 10,
        promptQuestionId: 'q1',
      });
    });

    it('writers for a user that does not exist are not_found', () => {
      expectAppError(() => botState().startRecording(404), 'not_found');
      expectAppError(() => botState().recordAdded(404, 1), 'not_found');
      expect(rowCount(h, 'bot_state')).toBe(0);
    });
  });

  it('rows are per user', () => {
    botState().setPending(7, { kind: 'edit_native', cardId: 1, messageId: 2 });
    botState().setList(7, { ctx: 'aaaaaa', query: 'x', offset: 8 });
    botState().setPrompt(7, 10, 'q1');
    expect(botState().get(8)).toEqual(DEFAULTS);

    botState().setPrompt(8, 99, 'q9');
    botState().clearPending(8);
    botState().clearPrompt(8, 'all');
    expect(botState().get(7)).toEqual({
      pending: { kind: 'edit_native', cardId: 1, messageId: 2, expiresAt: TEST_NOW + 10 * MINUTE },
      expiredPending: null,
      grammarItemId: null,
      grammarMessageId: null,
      list: { ctx: 'aaaaaa', query: 'x', offset: 8 },
      promptMessageId: 10,
      promptQuestionId: 'q1',
      promptFirstMessageId: 10,
      recording: false,
    });
    expect(rowCount(h, 'bot_state')).toBe(2);
  });

  it('every writer keeps exactly one row per user and stamps updated_at', () => {
    botState().setList(7, { ctx: 'aaaaaa', query: '', offset: 0 });
    h.clock.advance(MINUTE);
    botState().setPending(7, { kind: 'search_query', messageId: null });
    botState().setPrompt(7, 1, 'q1');
    botState().clearPrompt(7, 'buttons');
    botState().clearPending(7);
    expect(h.db.prepare('SELECT user_id, updated_at FROM bot_state').all()).toEqual([{ user_id: 7, updated_at: TEST_NOW + MINUTE }]);
  });

  it('a writer for a user that does not exist is not_found and creates nothing', () => {
    expectAppError(() => botState().setPending(404, { kind: 'search_query', messageId: null }), 'not_found');
    expectAppError(() => botState().clearPending(404), 'not_found');
    expectAppError(() => botState().setList(404, { ctx: 'aaaaaa', query: '', offset: 0 }), 'not_found');
    expectAppError(() => botState().setPrompt(404, 1, 'q1'), 'not_found');
    expectAppError(() => botState().clearPrompt(404, 'all'), 'not_found');
    expect(rowCount(h, 'bot_state')).toBe(0);
  });
});
