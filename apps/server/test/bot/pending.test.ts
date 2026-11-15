// Pending input (the next text is the search query / the new text of a card) and its interplay with training:
// spec 9.4 pending-input transitions, the pending-prompt invariant (D24) and the expiry (D10).
import { PENDING_TTL_MS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { BTN, M } from '../../src/bot/messages';
import { USER_ID, answersOf, createSeededHarness, dataOf, messagesWithTrainingButtons, sessionOf, stateOf } from './support';
import type { BotHarness } from './support';

const CARDS = ['der Hund --- собака', 'die Katze --- кішка'];
const HUND = '🇩🇪 → 🇺🇦\n<b>der Hund</b>';
const card = (bh: BotHarness, id: number) => bh.h.services.cards.get(USER_ID, id);
const methods = (bh: BotHarness): string[] => bh.calls.map((call) => call.method);

/** A session asking card 1, the list open in message `listId`, and card 1 shown in it. */
async function trainingWithCardView(): Promise<{ bh: BotHarness; listId: number }> {
  const bh = createSeededHarness(CARDS, { mode: 'foreign_to_native' });
  await bh.command('train');
  await bh.command('words');
  const listId = bh.idOf('Мої слова');
  await bh.press('c:v:1', { messageId: listId });
  return { bh, listId };
}

describe('pending input during training', () => {
  it('editing during a session: the card view is NOT edited, the prompt is a new message with its own cancel button, and no message keeps the training buttons', async () => {
    const { bh, listId } = await trainingWithCardView();
    const livePrompt = stateOf(bh).promptMessageId;
    bh.clearCalls();

    await bh.press('c:f:1', { messageId: listId });

    expect(methods(bh)).toEqual(['editMessageReplyMarkup', 'sendMessage', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload).toEqual({ chat_id: USER_ID, message_id: livePrompt });
    expect(bh.api.callsOf('editMessageText')).toEqual([]);
    expect(bh.lastSent()).toBe(M.editPrompt('foreign', card(bh, 1)));
    expect(bh.lastSent()).toContain('Зараз: <b>der Hund</b>');
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.cancel, callback_data: 'p:d' }]]);
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
    expect(stateOf(bh)).toMatchObject({
      pending: { kind: 'edit_foreign', cardId: 1, messageId: bh.idOf('Надішли новий текст') },
      promptMessageId: null,
      promptQuestionId: 'q000000001',
    });
  });

  it('[P8] the next text edits the card — it is not graded — and afterwards the question is re-sent', async () => {
    const { bh, listId } = await trainingWithCardView();
    await bh.press('c:f:1', { messageId: listId });
    const promptId = stateOf(bh).pending?.messageId;
    bh.clearCalls();

    // "собака" would be the correct answer to the live question
    await bh.text('собака');

    expect(card(bh, 1)).toMatchObject({ foreign: 'собака', native: 'собака' });
    expect(answersOf(bh)).toBe(0);
    expect(methods(bh)).toEqual(['deleteMessage', 'sendMessage', 'sendMessage']);
    expect(bh.calls[0]?.payload).toEqual({ chat_id: USER_ID, message_id: promptId });
    expect(bh.sent()[0]).toBe(M.editSaved('der Hund', card(bh, 1), bh.h.services.users.get(USER_ID)));
    // the question was asked with the old text; it is shown again as it is stored now
    expect(bh.sent()[1]).toBe('🇩🇪 → 🇺🇦\n<b>собака</b>');
    expect(dataOf(bh.lastKeyboard())).toEqual([['t:i:q000000001', 't:s']]);
    expect(stateOf(bh).pending).toBeNull();
    expect(messagesWithTrainingButtons(bh)).toEqual([stateOf(bh).promptMessageId]);

    // and now a text is an answer again
    await bh.text('собака');
    expect(answersOf(bh)).toBe(1);
  });

  it.each([
    ['"don\'t know"', 't:i:q000000001'],
    ['the train button', 't:go'],
  ])('pending edit + %s: the step is cancelled, its prompt deleted, the card unchanged, and the next text is an answer', async (_name, data) => {
    const { bh, listId } = await trainingWithCardView();
    await bh.press('c:f:1', { messageId: listId });
    const promptId = stateOf(bh).pending?.messageId;
    bh.clearCalls();

    await bh.press(data, { messageId: 1001 });

    expect(stateOf(bh).pending).toBeNull();
    expect(bh.calls[0]).toEqual({ method: 'deleteMessage', payload: { chat_id: USER_ID, message_id: promptId } });
    expect(card(bh, 1).foreign).toBe('der Hund');
    expect(messagesWithTrainingButtons(bh)).toEqual([stateOf(bh).promptMessageId]);
    const answered = answersOf(bh);

    await bh.text('кішка');

    expect(card(bh, 1).foreign).toBe('der Hund');
    expect(card(bh, 2).foreign).toBe('die Katze');
    expect(answersOf(bh)).toBe(answered + 1);
  });

  it('the cancel button of an own-message prompt deletes it and the question is re-sent', async () => {
    const { bh, listId } = await trainingWithCardView();
    await bh.press('c:n:1', { messageId: listId });
    const promptId = stateOf(bh).pending?.messageId ?? 0;
    bh.clearCalls();

    await bh.press('p:d', { messageId: promptId });

    expect(methods(bh)).toEqual(['deleteMessage', 'answerCallbackQuery', 'sendMessage']);
    expect(bh.calls[0]?.payload).toEqual({ chat_id: USER_ID, message_id: promptId });
    expect(bh.sent()).toEqual([HUND]);
    expect(stateOf(bh).pending).toBeNull();
    expect(card(bh, 1).native).toBe('собака');
    expect(messagesWithTrainingButtons(bh)).toEqual([stateOf(bh).promptMessageId]);
  });

  it('/cancel during a session: the prompt is deleted, the cancellation confirmed, the question re-sent', async () => {
    const { bh, listId } = await trainingWithCardView();
    await bh.press('c:f:1', { messageId: listId });
    bh.clearCalls();
    await bh.command('cancel');
    expect(methods(bh)).toEqual(['deleteMessage', 'sendMessage', 'sendMessage']);
    expect(bh.sent()).toEqual([M.cancelled, HUND]);
  });

  it('a search started from the list during a session is an own message too', async () => {
    const { bh, listId } = await trainingWithCardView();
    await bh.press('l:b', { messageId: listId });
    bh.clearCalls();

    await bh.press('l:f', { messageId: listId });

    expect(bh.api.callsOf('editMessageText')).toEqual([]);
    expect(bh.lastSent()).toBe(M.searchPrompt);
    expect(dataOf(bh.lastKeyboard())).toEqual([['p:d']]);
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
  });

  it('a validation error keeps the step and sends no question: the next text is still the new text', async () => {
    const { bh, listId } = await trainingWithCardView();
    await bh.press('c:f:1', { messageId: listId });
    bh.clearCalls();

    await bh.text('???');
    expect(bh.sent()).toEqual([M.editEmpty]);
    expect(messagesWithTrainingButtons(bh)).toEqual([]);

    await bh.text('der Köter');
    expect(card(bh, 1).foreign).toBe('der Köter');
    expect(answersOf(bh)).toBe(0);
  });
});

describe('pending input without a session', () => {
  it('editing without a session replaces the card view in place, with a cancel button that leads back to the card', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    await bh.press('c:v:1', { messageId: listId });
    bh.clearCalls();

    await bh.press('c:f:1', { messageId: listId });

    expect(methods(bh)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload).toMatchObject({ message_id: listId, text: M.editPrompt('foreign', card(bh, 1)) });
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.cancel, callback_data: 'p:x:1' }]]);
    expect(stateOf(bh).pending).toMatchObject({ kind: 'edit_foreign', cardId: 1, messageId: listId });
  });

  it('a search from the list without a session replaces the list in place; its cancel button leads back to the list', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    bh.clearCalls();

    await bh.press('l:f', { messageId: listId });
    expect(bh.calls[0]?.payload).toMatchObject({ message_id: listId, text: M.searchPrompt });
    expect(dataOf(bh.lastKeyboard())).toEqual([['p:x:0']]);
    expect(stateOf(bh).pending).toMatchObject({ kind: 'search_query', messageId: listId });

    await bh.press('p:x:0', { messageId: listId });
    expect(stateOf(bh).pending).toBeNull();
    expect(bh.calls.findLast((call) => call.method === 'editMessageText')?.payload.text).toContain('📚 <b>Мої слова</b> · 2');
  });

  it('a photo while a step is pending asks for text; the step stays', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find');
    bh.clearCalls();
    await bh.media('photo');
    expect(bh.sent()).toEqual([M.pendingNeedsText]);
    expect(stateOf(bh).pending).toMatchObject({ kind: 'search_query' });
  });

  it('/cancel reports what it did: cancelled, or nothing to cancel (with the way to stop a session)', async () => {
    const bh = createSeededHarness(CARDS, { mode: 'foreign_to_native' });
    await bh.command('cancel');
    expect(bh.lastSent()).toBe(M.nothingToCancel(false));

    await bh.command('find');
    const promptId = stateOf(bh).pending?.messageId;
    bh.clearCalls();
    await bh.command('cancel');
    expect(bh.calls[0]).toEqual({ method: 'deleteMessage', payload: { chat_id: USER_ID, message_id: promptId } });
    expect(bh.lastSent()).toBe(M.cancelled);
    expect(stateOf(bh).pending).toBeNull();

    await bh.command('train');
    bh.clearCalls();
    await bh.command('cancel');
    expect(bh.sent()[0]).toBe(M.nothingToCancel(true));
    expect(bh.sent()[0]).toContain('/stop');
    expect(sessionOf(bh).status).toBe('asking');
  });

  it('a new pending step replaces the previous one: its prompt is deleted', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find');
    const first = stateOf(bh).pending?.messageId;
    bh.clearCalls();
    await bh.command('find');
    expect(methods(bh)).toEqual(['deleteMessage', 'sendMessage']);
    expect(bh.calls[0]?.payload.message_id).toBe(first);
    expect(stateOf(bh).pending?.messageId).not.toBe(first);
  });

  it('any other button cancels the pending step first — but not the page indicator', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    await bh.command('find');
    const promptId = stateOf(bh).pending?.messageId;

    await bh.press('l:n', { messageId: listId });
    expect(stateOf(bh).pending).toMatchObject({ kind: 'search_query' });

    bh.clearCalls();
    await bh.press('c:v:2', { messageId: listId });
    expect(stateOf(bh).pending).toBeNull();
    expect(bh.calls[0]).toEqual({ method: 'deleteMessage', payload: { chat_id: USER_ID, message_id: promptId } });
    expect(bh.calls[1]?.payload.text).toContain('🗂 <b>die Katze</b>');
  });

  it('a button pressed on the very message that has just become the prompt cancels the step without deleting that message', async () => {
    // a double tap: "edit" and, before the client shows the new keyboard, "back to the list" on the same message
    const bh = createSeededHarness(CARDS);
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    await bh.press('c:v:1', { messageId: listId });
    await bh.press('c:f:1', { messageId: listId });
    expect(stateOf(bh).pending).toMatchObject({ messageId: listId });
    bh.clearCalls();

    await bh.press('l:b', { messageId: listId });

    expect(methods(bh)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload).toMatchObject({ message_id: listId });
    expect(String(bh.calls[0]?.payload.text)).toContain('📚 <b>Мої слова</b> · 2');
    expect(stateOf(bh).pending).toBeNull();
  });

  it('stale training buttons do not survive the start of a pending step', async () => {
    const bh = createSeededHarness(CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    // the session ends behind the chat's back
    bh.h.services.training.stop(USER_ID, 'bot');
    expect(messagesWithTrainingButtons(bh)).toEqual([1001]);
    await bh.command('find');
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null });
  });
});

describe('pending expiry', () => {
  it('a text after the step has expired is not processed at all: card unchanged, nothing graded, the stale prompt deleted, the question re-sent', async () => {
    const { bh, listId } = await trainingWithCardView();
    await bh.press('c:f:1', { messageId: listId });
    const promptId = stateOf(bh).pending?.messageId;
    bh.h.clock.advance(PENDING_TTL_MS + 1);
    expect(stateOf(bh)).toMatchObject({ pending: null, expiredPending: { kind: 'edit_foreign', cardId: 1 } });
    bh.clearCalls();

    await bh.text('собака');

    expect(card(bh, 1).foreign).toBe('der Hund');
    expect(answersOf(bh)).toBe(0);
    expect(methods(bh)).toEqual(['deleteMessage', 'sendMessage', 'sendMessage']);
    expect(bh.calls[0]?.payload).toEqual({ chat_id: USER_ID, message_id: promptId });
    expect(bh.sent()).toEqual([M.pendingExpired, HUND]);
    expect(stateOf(bh)).toMatchObject({ pending: null, expiredPending: null });
    bh.clearCalls();

    // the same text again is routed normally: now it is the answer
    await bh.text('собака');
    expect(answersOf(bh)).toBe(1);
    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b>');
    expect(card(bh, 1).foreign).toBe('der Hund');
  });

  it('a card line after the step has expired is not processed either: nothing is added until it is sent again', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find');
    const promptId = stateOf(bh).pending?.messageId;
    bh.h.clock.advance(PENDING_TTL_MS + 1);
    bh.clearCalls();

    await bh.text('das Haus --- дім');

    expect(methods(bh)).toEqual(['deleteMessage', 'sendMessage']);
    expect(bh.calls[0]?.payload).toEqual({ chat_id: USER_ID, message_id: promptId });
    expect(bh.sent()).toEqual([M.pendingExpired]);
    expect(bh.h.services.cards.list(USER_ID).total).toBe(2);

    await bh.text('das Haus --- дім');
    expect(bh.h.services.cards.list(USER_ID).total).toBe(3);
  });

  it('a text with a spaced dash after the step has expired gets the expiry note, not the dash question', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find');
    bh.h.clock.advance(PENDING_TTL_MS + 1);
    await bh.text('Знання — сила');
    expect(bh.lastSent()).toBe(M.pendingExpired);
  });

  it('exactly at the limit the step has expired; one millisecond earlier it is still active', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find');
    bh.h.clock.advance(PENDING_TTL_MS - 1);
    expect(stateOf(bh).pending).not.toBeNull();
    bh.h.clock.advance(1);
    expect(stateOf(bh).pending).toBeNull();
    await bh.text('hund');
    expect(bh.lastSent()).toBe(M.pendingExpired);
  });

  it('a validation error does not extend the expiry', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('words');
    await bh.press('c:f:1');
    const expiresAt = stateOf(bh).pending?.expiresAt;
    bh.h.clock.advance(60_000);
    await bh.text('???');
    expect(stateOf(bh).pending?.expiresAt).toBe(expiresAt);
  });

  it('an expired step is cleared silently by a command: no "cancelled", nothing deleted', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find');
    bh.h.clock.advance(PENDING_TTL_MS + 1);
    bh.clearCalls();

    await bh.command('cancel');

    expect(methods(bh)).toEqual(['sendMessage']);
    expect(bh.lastSent()).toBe(M.nothingToCancel(false));
    expect(stateOf(bh)).toMatchObject({ pending: null, expiredPending: null });
    // afterwards a text is ordinary text again
    await bh.text('hund');
    expect(bh.lastSent()).toBe(M.hint);
  });

  it('an expired step is cleared silently by a button; the cancel button of the old prompt still works as "back"', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    await bh.press('c:v:1', { messageId: listId });
    await bh.press('c:f:1', { messageId: listId });
    bh.h.clock.advance(PENDING_TTL_MS + 1);
    bh.clearCalls();

    await bh.press('p:x:1', { messageId: listId });

    expect(methods(bh)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload.text).toContain('🗂 <b>der Hund</b>');
    expect(stateOf(bh)).toMatchObject({ pending: null, expiredPending: null });

    await bh.press('c:n:1', { messageId: listId });
    bh.h.clock.advance(PENDING_TTL_MS + 1);
    bh.clearCalls();
    await bh.press('l:o');
    expect(methods(bh)).toEqual(['sendMessage', 'answerCallbackQuery']);
    expect(stateOf(bh).expiredPending).toBeNull();
  });

  it('the cancel button of an OLD in-place prompt only clears and goes back: it is not "pending first", no other message is deleted', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    await bh.press('c:v:1', { messageId: listId });
    await bh.press('c:f:1', { messageId: listId }); // the list message is the edit prompt now
    bh.h.clock.advance(PENDING_TTL_MS + 1);
    await bh.command('find'); // clears the expired step silently; a new step with its own prompt message
    expect(stateOf(bh).pending).toMatchObject({ kind: 'search_query' });
    bh.clearCalls();

    await bh.press('p:x:1', { messageId: listId });

    expect(methods(bh)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload).toMatchObject({ message_id: listId });
    expect(String(bh.calls[0]?.payload.text)).toContain('🗂 <b>der Hund</b>');
    expect(stateOf(bh)).toMatchObject({ pending: null, expiredPending: null });
  });
});
