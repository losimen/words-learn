// Binding of a text answer to the DELIVERED prompt, and the prompt-sync rule (spec 9.4, 9.8 "Answer", D11, D23, D25).
import { TRAINING_IDLE_MS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { BTN, M } from '../../src/bot/messages';
import { USER_ID, answersOf, createSeededHarness, dataOf, messagesWithTrainingButtons, sessionOf, stateOf } from './support';
import type { BotHarness } from './support';

const THREE_CARDS = ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім'];
const HUND = '🇩🇪 → 🇺🇦\n<b>der Hund</b>';
const KATZE = '🇩🇪 → 🇺🇦\n<b>die Katze</b>';
const HAUS = '🇩🇪 → 🇺🇦\n<b>das Haus</b>';

async function training(lines: string[] = THREE_CARDS): Promise<BotHarness> {
  const bh = createSeededHarness(lines, { mode: 'foreign_to_native' });
  await bh.command('train'); // the command is message 1000, the prompt of q000000001 is message 1001
  return bh;
}

const questionId = (bh: BotHarness): string | false => {
  const session = sessionOf(bh);
  return session.status === 'asking' && session.question.id;
};

describe('answer binding', () => {
  it('(a) two texts handed over before the first reply exists: the first is graded, the second is ignored', async () => {
    const bh = await training();
    bh.clearCalls();
    bh.api.delayMs = 5;

    const first = bh.text('собака'); // message 1002
    const second = bh.text('кішка'); // message 1003: typed before the reply (message 1004) showed the next question
    await Promise.all([first, second]);

    expect(bh.sent()).toEqual([`✅ <b>Правильно!</b> der Hund — <b>собака</b>\n<i>Рівень 0 → 1 з 5</i>\n\n${KATZE}`]);
    expect(answersOf(bh)).toBe(1);
    // nothing was recorded for the second question — although "кішка" would have been its correct answer
    expect(bh.h.services.cards.get(USER_ID, 2).progress.foreign_to_native).toBeNull();
    expect(questionId(bh)).toBe('q000000002');
    expect(stateOf(bh)).toMatchObject({ promptQuestionId: 'q000000002', promptFirstMessageId: 1004 });
    expect(bh.logLines().filter((line) => line.level === 'debug' && line.where === 'answer')).toHaveLength(1);
  });

  it('(b) a backlog of three texts: only the first is graded', async () => {
    const bh = await training();
    bh.clearCalls();

    await Promise.all([bh.text('пес'), bh.text('кішка'), bh.text('дім')]);

    expect(bh.sent()).toHaveLength(1);
    expect(bh.lastSent()).toContain('❌ <b>Неправильно.</b>\nПравильно: <b>собака</b>');
    expect(answersOf(bh)).toBe(1);
    expect(questionId(bh)).toBe('q000000002');
    // a text typed AFTER the reply is an answer again
    await bh.text('кішка');
    expect(answersOf(bh)).toBe(2);
    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b> die Katze — <b>кішка</b>');
  });

  it('(c) the answer reply is lost: the next text gets the RECORDED verdict and the next prompt, and is not graded against the unseen question', async () => {
    const bh = await training();
    bh.clearCalls();
    bh.failNext('sendMessage', 500, 'Internal Server Error');

    await bh.text('собака');

    // the update ends in the error boundary; the delivered question is still the answered one
    expect(bh.sent()).toEqual([expect.stringContaining('✅ <b>Правильно!</b>'), M.error]);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: 1001, promptQuestionId: 'q000000001' });
    expect(questionId(bh)).toBe('q000000002');
    expect(answersOf(bh)).toBe(1);
    bh.clearCalls();

    // the user repeats — or types something else entirely: the first answer counted
    await bh.text('зовсім інше');

    expect(bh.sent()).toEqual([`✅ <b>Правильно!</b> der Hund — <b>собака</b>\n<i>Рівень 0 → 1 з 5</i>\n\n${KATZE}`]);
    expect(dataOf(bh.lastKeyboard())).toEqual([['t:i:q000000002', 't:s']]);
    expect(answersOf(bh)).toBe(1);
    expect(bh.h.services.stats.get(USER_ID).allTime).toMatchObject({ answers: 1, correct: 1, wrong: 0 });
    expect(bh.h.services.cards.get(USER_ID, 2).progress.foreign_to_native).toBeNull();
    expect(stateOf(bh)).toMatchObject({ promptQuestionId: 'q000000002' });
    expect(messagesWithTrainingButtons(bh)).toEqual([stateOf(bh).promptMessageId]);

    // and now the answer to the question that was finally shown is graded
    await bh.text('кішка');
    expect(answersOf(bh)).toBe(2);
  });

  it('the answer reply is lost and the last card is deleted meanwhile: the recorded verdict is still shown, and the session is over', async () => {
    const bh = await training(['der Hund --- собака']);
    bh.failNext('sendMessage', 500, 'Internal Server Error');
    await bh.text('собака');
    expect(answersOf(bh)).toBe(1);
    bh.h.services.cards.remove(USER_ID, 1); // e.g. in the web app
    bh.clearCalls();

    await bh.text('собака');

    expect(bh.sent()).toEqual([`✅ <b>Правильно!</b> der Hund — <b>собака</b>\n<i>Рівень 0 → 1 з 5</i>\n\n${M.trainNoCards}`]);
    expect(bh.lastKeyboard()).toEqual([]);
    expect(answersOf(bh)).toBe(1);
    expect(sessionOf(bh).status).toBe('idle');
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null, promptFirstMessageId: null });
    // the next text is plain text without a session
    await bh.text('собака');
    expect(bh.lastSent()).toBe(M.hint);
  });

  it('the first prompt of a session is lost: the next text grades nothing and the question is delivered', async () => {
    const bh = createSeededHarness(THREE_CARDS, { mode: 'foreign_to_native' });
    bh.failNext('sendMessage', 500, 'Internal Server Error');
    await bh.command('train');
    expect(bh.sent().at(-1)).toBe(M.error);
    expect(stateOf(bh).promptQuestionId).toBeNull();
    expect(sessionOf(bh).status).toBe('asking');
    bh.clearCalls();

    await bh.text('собака');

    // no verdict, no "question changed": just the question the user has not seen yet
    expect(bh.sent()).toEqual([HUND]);
    expect(answersOf(bh)).toBe(0);
    expect(stateOf(bh)).toMatchObject({ promptQuestionId: 'q000000001' });
  });

  it('(d) the asked card is deleted elsewhere: the next text is not graded, the reply is the notice and the new prompt', async () => {
    const bh = await training();
    bh.h.services.cards.remove(USER_ID, 1); // e.g. in the web app
    bh.clearCalls();

    await bh.text('собака');

    expect(bh.sent()).toEqual([`${M.questionChanged}\n\n${KATZE}`]);
    expect(answersOf(bh)).toBe(0);
    expect(dataOf(bh.lastKeyboard())).toEqual([['t:i:q000000002', 't:s']]);
    expect(bh.api.callsOf('editMessageReplyMarkup').map((call) => call.payload.message_id)).toEqual([1001]);
    expect(stateOf(bh)).toMatchObject({ promptQuestionId: 'q000000002' });
  });

  it('(d) the asked card was the LAST one and is deleted elsewhere: the next text is not graded and still gets a reply', async () => {
    const bh = await training(['der Hund --- собака']);
    bh.h.services.cards.remove(USER_ID, 1); // e.g. in the web app
    bh.clearCalls();

    await bh.text('собака');

    // there is no question to move on to: the text must not vanish without any reply
    expect(bh.sent()).toEqual([M.trainNoCards]);
    expect(bh.lastKeyboard()).toEqual([]);
    expect(answersOf(bh)).toBe(0);
    expect(sessionOf(bh).status).toBe('idle');
    expect(bh.api.callsOf('editMessageReplyMarkup').map((call) => call.payload.message_id)).toEqual([1001]);
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null, promptFirstMessageId: null });
    // the next text is plain text without a session
    await bh.text('собака');
    expect(bh.lastSent()).toBe(M.hint);
  });

  it('(e) after four idle hours a text gets the pause notice with the resume button; nothing is graded and the old buttons go', async () => {
    const bh = await training();
    bh.h.clock.advance(TRAINING_IDLE_MS + 1);
    bh.clearCalls();

    await bh.text('собака');

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageReplyMarkup', 'sendMessage']);
    expect(bh.calls[0]?.payload).toEqual({ chat_id: USER_ID, message_id: 1001 });
    expect(bh.sent()).toEqual([M.sessionPaused]);
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.train, callback_data: 't:go' }]]);
    expect(answersOf(bh)).toBe(0);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null });
    // the next text is plain text without a session
    await bh.text('собака');
    expect(bh.lastSent()).toBe(M.hint);
  });

  it('(e) after four idle hours any other update just removes the old buttons: no prompt is sent', async () => {
    const bh = await training();
    bh.h.clock.advance(TRAINING_IDLE_MS + 1);
    bh.clearCalls();

    await bh.command('stats');

    expect(bh.calls.map((call) => call.method)).toEqual(['sendMessage', 'editMessageReplyMarkup']);
    expect(bh.sent()).toHaveLength(1);
    expect(bh.lastSent()).toContain('📊 <b>Статистика</b>');
    // no session any more, so the statistics offer to train
    expect(dataOf(bh.lastKeyboard())).toEqual([['t:go']]);
    expect(bh.calls[1]?.payload).toEqual({ chat_id: USER_ID, message_id: 1001 });
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null });
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
  });

  it('the session is gone without having expired (stopped elsewhere): a text gets the hint, the old buttons go, nothing is graded', async () => {
    const bh = await training();
    bh.h.services.training.stop(USER_ID, 'bot');
    bh.clearCalls();

    await bh.text('собака');

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageReplyMarkup', 'sendMessage']);
    expect(bh.calls[0]?.payload).toEqual({ chat_id: USER_ID, message_id: 1001 });
    expect(bh.sent()).toEqual([M.hint]);
    expect(bh.lastKeyboard()).toEqual([]);
    expect(answersOf(bh)).toBe(0);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null, promptFirstMessageId: null });
  });

  it('"don\'t know" after four idle hours: a toast, the buttons go once, and no question stays bound to the chat', async () => {
    const bh = await training();
    bh.h.clock.advance(TRAINING_IDLE_MS + 1);
    bh.clearCalls();

    await bh.press('t:i:q000000001', { messageId: 1001 });

    expect(bh.calls).toEqual([
      { method: 'editMessageReplyMarkup', payload: { chat_id: USER_ID, message_id: 1001 } },
      { method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-2', text: M.staleButton } },
    ]);
    expect(answersOf(bh)).toBe(0);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null, promptFirstMessageId: null });
    expect(sessionOf(bh).status).toBe('idle');
  });

  it('"don\'t know" on an older message after the session has ended: both that message and the last prompt lose their buttons', async () => {
    const bh = await training();
    await bh.command('help'); // the prompt is re-sent as message 1004; suppose 1001 kept its buttons
    bh.h.clock.advance(TRAINING_IDLE_MS + 1);
    bh.clearCalls();

    await bh.press('t:i:q000000001', { messageId: 1001 });

    expect(bh.api.callsOf('editMessageReplyMarkup').map((call) => call.payload.message_id)).toEqual([1004, 1001]);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null });
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
  });

  it('exactly four hours are not yet an expiry', async () => {
    const bh = await training();
    bh.h.clock.advance(TRAINING_IDLE_MS);
    await bh.text('собака');
    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b>');
  });
});

describe('prompt sync', () => {
  const lastIsPrompt = (bh: BotHarness, prompt: string, question: string): void => {
    expect(bh.lastSent()).toBe(prompt);
    expect(dataOf(bh.lastKeyboard())).toEqual([[`t:i:${question}`, 't:s']]);
    expect(messagesWithTrainingButtons(bh)).toEqual([stateOf(bh).promptMessageId]);
    expect(questionId(bh)).toBe(question);
  };

  it.each([
    ['/stats', (bh: BotHarness) => bh.command('stats')],
    ['/help', (bh: BotHarness) => bh.command('help')],
    ['/words', (bh: BotHarness) => bh.command('words')],
    ['/mode', (bh: BotHarness) => bh.command('mode')],
    ['/app', (bh: BotHarness) => bh.command('app')],
    ['/start', (bh: BotHarness) => bh.command('start')],
    ['/logout', (bh: BotHarness) => bh.command('logout')],
    ['/cancel', (bh: BotHarness) => bh.command('cancel')],
    ['an unknown command', (bh: BotHarness) => bh.command('nonsense')],
    ['an add', (bh: BotHarness) => bh.text('das Auto --- машина')],
    ['an ambiguous dash', (bh: BotHarness) => bh.text('кіт — кішка')],
    ['a media message', (bh: BotHarness) => bh.media('sticker')],
    ['an edited message', (bh: BotHarness) => bh.edited('щось інше')],
    ['the list button', (bh: BotHarness) => bh.press('l:o')],
  ])('after %s during a session the last sent message is the current prompt', async (_name, act) => {
    const bh = await training();
    bh.clearCalls();

    await act(bh);

    // the handler's own message first, then the question again — the same question, not a new one
    expect(bh.sent()).toHaveLength(2);
    lastIsPrompt(bh, HUND, 'q000000001');
    expect(stateOf(bh).promptFirstMessageId).toBe(1001);
    expect(answersOf(bh)).toBe(0);
  });

  it('/stats during a session has no train button', async () => {
    const bh = await training();
    bh.clearCalls();
    await bh.command('stats');
    expect(bh.calls[0]?.payload.reply_markup).toBeUndefined();
  });

  it('handlers that only edit a message leave the live prompt alone', async () => {
    const bh = await training();
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    bh.clearCalls();

    await bh.press('c:v:1', { messageId: listId });
    await bh.press('l:b', { messageId: listId });
    await bh.press('l:n', { messageId: listId });
    await bh.press('c:d:2', { messageId: listId });
    await bh.press('c:v:2', { messageId: listId });

    expect(bh.sent()).toEqual([]);
    expect(bh.api.callsOf('editMessageReplyMarkup')).toEqual([]);
    expect(bh.api.callsOf('editMessageText')).toHaveLength(4);
    expect(messagesWithTrainingButtons(bh)).toEqual([stateOf(bh).promptMessageId]);
  });

  it('after /find the pending prompt is the last message — not the question; after the search completes the question is back', async () => {
    const bh = await training();
    bh.clearCalls();

    await bh.command('find');

    expect(bh.sent()).toEqual([M.searchPrompt]);
    expect(dataOf(bh.lastKeyboard())).toEqual([['p:d']]);
    // while the step is pending no message carries the training buttons
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: 'q000000001' });
    bh.clearCalls();

    await bh.text('hund');

    expect(bh.sent()).toEqual(['🔎 «hund» · знайдено: 1\n\n1. ⚪️ der Hund — собака', HUND]);
    lastIsPrompt(bh, HUND, 'q000000001');
    expect(answersOf(bh)).toBe(0);
  });

  it('deleting the asked card with the button: the notice and a new prompt in the same update', async () => {
    const bh = await training();
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    await bh.press('c:d:1', { messageId: listId });
    bh.clearCalls();

    await bh.press('c:y:1', { messageId: listId });

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'answerCallbackQuery', 'sendMessage', 'editMessageReplyMarkup']);
    expect(bh.calls[0]?.payload.text).toBe('🗑 Видалено: <b>der Hund</b> — собака');
    expect(bh.sent()).toEqual([`${M.questionChanged}\n\n${KATZE}`]);
    lastIsPrompt(bh, `${M.questionChanged}\n\n${KATZE}`, 'q000000002');
  });

  it('deleting a card that is NOT being asked sends nothing', async () => {
    const bh = await training();
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    bh.clearCalls();
    await bh.press('c:y:3', { messageId: listId });
    expect(bh.sent()).toEqual([]);
    expect(questionId(bh)).toBe('q000000001');
  });

  it('undoing the batch of the asked card with the button: the notice and a new prompt', async () => {
    const bh = createSeededHarness(['das Haus --- дім'], { mode: 'foreign_to_native' });
    await bh.text('der Hund --- собака'); // batch 2: the newest batch is asked first
    const reportId = bh.idOf('Додав');
    await bh.command('train');
    expect(bh.lastSent()).toContain(HUND);
    bh.clearCalls();

    await bh.press('a:u:2', { messageId: reportId });

    expect(bh.calls[0]).toMatchObject({ method: 'editMessageText', payload: { message_id: reportId, text: M.undoDone(1) } });
    expect(bh.sent()).toEqual([`${M.questionChanged}\n\n${HAUS}`]);
    lastIsPrompt(bh, `${M.questionChanged}\n\n${HAUS}`, 'q000000002');
  });

  it('/undo of the batch of the asked card: the confirmation, then the notice and a new prompt', async () => {
    const bh = createSeededHarness(['das Haus --- дім'], { mode: 'foreign_to_native' });
    await bh.text('der Hund --- собака');
    await bh.command('train');
    bh.clearCalls();
    await bh.command('undo');
    expect(bh.sent()).toEqual([M.undoDone(1), `${M.questionChanged}\n\n${HAUS}`]);
  });

  it('when no card is left the old buttons are stripped and nothing is sent', async () => {
    const bh = await training(['der Hund --- собака']);
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    const promptId = stateOf(bh).promptMessageId;
    bh.clearCalls();

    await bh.press('c:y:1', { messageId: listId });

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'answerCallbackQuery', 'editMessageReplyMarkup']);
    expect(bh.calls[2]?.payload).toEqual({ chat_id: USER_ID, message_id: promptId });
    expect(bh.sent()).toEqual([]);
    expect(sessionOf(bh).status).toBe('idle');
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null });
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
  });

  it('"don\'t know" on the live prompt of a vanished card: a toast, then the current prompt', async () => {
    const bh = await training();
    bh.h.services.cards.remove(USER_ID, 1);
    bh.clearCalls();

    await bh.press('t:i:q000000001', { messageId: 1001 });

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageReplyMarkup', 'answerCallbackQuery', 'sendMessage']);
    expect(bh.calls[1]?.payload).toEqual({ callback_query_id: 'cb-2', text: M.staleButton });
    expect(answersOf(bh)).toBe(0);
    lastIsPrompt(bh, `${M.questionChanged}\n\n${KATZE}`, 'q000000002');
  });

  it('a handler that throws skips the sync: the delivered question stays what the user really saw', async () => {
    const bh = await training();
    bh.h.services.cards.remove(USER_ID, 1);
    bh.failNext('sendMessage', 500, 'Internal Server Error');
    bh.clearCalls();

    await bh.command('help');

    expect(bh.sent()).toEqual([M.help(), M.error]);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: 1001, promptQuestionId: 'q000000001' });
    // the next update repairs the chat
    await bh.command('help');
    expect(bh.lastSent()).toBe(`${M.questionChanged}\n\n${KATZE}`);
  });

  it('nothing is synced for a user without a session', async () => {
    const bh = createSeededHarness(THREE_CARDS);
    await bh.command('help');
    await bh.command('words');
    await bh.press('c:v:1');
    expect(bh.sent()).toHaveLength(2);
    expect(bh.api.callsOf('editMessageReplyMarkup')).toEqual([]);
  });
});
