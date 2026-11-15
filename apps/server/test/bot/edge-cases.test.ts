// Edge cases of section 9 that the other files do not reach: commands in captions, state across a restart, double and
// racing presses, groups, pending steps meeting other kinds of updates.
import { PENDING_TTL_MS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { M } from '../../src/bot/messages';
import { GROUP_CHAT_ID, USER_ID, answersOf, createBotHarness, createSeededHarness, dataOf, messagesWithTrainingButtons, sessionOf, stateOf } from './support';
import type { BotHarness } from './support';

const THREE_CARDS = ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім'];
const PHOTO = [{ file_id: 'f', file_unique_id: 'u', width: 1, height: 1 }];

async function training(lines: string[] = THREE_CARDS): Promise<BotHarness> {
  const bh = createSeededHarness(lines, { mode: 'foreign_to_native' });
  await bh.command('train');
  return bh;
}

/** Lets everything that can run without a timer or an API answer run. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
};

const captionCommand = (bh: BotHarness, command: string): Promise<void> =>
  bh.message({ photo: PHOTO, caption: `/${command}`, caption_entities: [{ type: 'bot_command', offset: 0, length: command.length + 1 }] });

describe('captions are not parsed (9.10)', () => {
  it('a photo whose caption is /stop does not stop the session: it is a non-text message', async () => {
    const bh = await training();
    bh.clearCalls();

    await captionCommand(bh, 'stop');

    expect(sessionOf(bh).status).toBe('asking');
    expect(bh.sent()[0]).toBe(M.nonText);
    // the question is the newest message again
    expect(bh.sent()).toHaveLength(2);
    expect(bh.lastSent()).toContain('<b>der Hund</b>');
  });

  it('a photo whose caption is /logout revokes nothing', async () => {
    const bh = createSeededHarness([]);
    const link = bh.h.services.auth.issueLoginLink(USER_ID);
    const session = bh.h.services.auth.loginWithLinkToken(link.token);

    await captionCommand(bh, 'logout');

    expect(bh.sent()).toEqual([M.nonText]);
    expect(bh.h.services.auth.authenticate(session.token)).not.toBeNull();
  });

  it('a photo whose caption is a command does not cancel a pending step: the bot still waits for text', async () => {
    const bh = createSeededHarness(THREE_CARDS);
    await bh.command('find');
    bh.clearCalls();

    await captionCommand(bh, 'words');

    expect(bh.sent()).toEqual([M.pendingNeedsText]);
    expect(stateOf(bh).pending).toMatchObject({ kind: 'search_query' });
  });
});

describe('state survives a restart (9.4)', () => {
  it('a pending edit started before a restart takes the next text', async () => {
    const bh = createSeededHarness(THREE_CARDS);
    await bh.command('words');
    await bh.press('c:v:1');
    await bh.press('c:f:1');
    expect(stateOf(bh).pending).toMatchObject({ kind: 'edit_foreign', cardId: 1 });

    bh.restart();
    await bh.text('der Köter');

    expect(bh.h.services.cards.get(USER_ID, 1).foreign).toBe('der Köter');
    expect(stateOf(bh).pending).toBeNull();
  });

  it('the list view survives: a page button of the list sent before the restart still works', async () => {
    const lines = Array.from({ length: 20 }, (_, i) => `wort${i} --- слово${i}`);
    const bh = createSeededHarness(lines);
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    const { ctx } = stateOf(bh).list;

    bh.restart();
    bh.clearCalls();
    await bh.press(`l:p:${ctx}:8`, { messageId: listId });

    const edits = bh.api.callsOf('editMessageText');
    expect(edits).toHaveLength(1);
    expect(String(edits[0]!.payload.text)).toContain('Сторінка 2 з 3');
    expect(stateOf(bh).list).toMatchObject({ ctx, offset: 8 });
  });

  it('a session with a pending step survives: after the restart the text is the new card text, then the question returns', async () => {
    const bh = await training();
    await bh.command('words');
    await bh.press('c:v:3', { messageId: bh.idOf('Мої слова') });
    await bh.press('c:n:3', { messageId: bh.idOf('Мої слова') });
    expect(messagesWithTrainingButtons(bh)).toEqual([]);

    bh.restart();
    bh.clearCalls();
    await bh.text('пес');

    expect(bh.h.services.cards.get(USER_ID, 3).native).toBe('пес');
    expect(answersOf(bh)).toBe(0);
    expect(bh.lastSent()).toContain('<b>der Hund</b>');
    expect(messagesWithTrainingButtons(bh)).toEqual([stateOf(bh).promptMessageId]);
  });
});

describe('repeated and racing presses (9.5 rule 4, D3)', () => {
  it('a double press of "don\'t know": one answer recorded, one new prompt, both queries answered', async () => {
    const bh = await training();
    const promptId = stateOf(bh).promptMessageId!;
    bh.clearCalls();
    bh.api.delayMs = 3;

    await Promise.all([bh.press('t:i:q000000001', { messageId: promptId }), bh.press('t:i:q000000001', { messageId: promptId })]);

    expect(answersOf(bh)).toBe(1);
    expect(bh.sent()).toHaveLength(1);
    expect(bh.lastSent()).toContain('<b>Ось відповідь:</b>');
    const answers = bh.api.callsOf('answerCallbackQuery');
    expect(answers).toHaveLength(2);
    expect(answers[1]!.payload.text).toBe(M.staleButton);
    expect(messagesWithTrainingButtons(bh)).toEqual([stateOf(bh).promptMessageId]);
    expect(stateOf(bh).promptQuestionId).toBe('q000000002');
  });

  it('a typed answer and then "don\'t know" for the same question: the answer counts, the press is stale', async () => {
    const bh = await training();
    const promptId = stateOf(bh).promptMessageId!;
    bh.clearCalls();
    bh.api.delayMs = 3;

    await Promise.all([bh.text('собака'), bh.press('t:i:q000000001', { messageId: promptId })]);

    expect(bh.h.services.stats.get(USER_ID).allTime).toMatchObject({ answers: 1, correct: 1, wrong: 0 });
    expect(bh.sent()).toHaveLength(1);
    expect(bh.api.callsOf('answerCallbackQuery').at(-1)!.payload.text).toBe(M.staleButton);
    expect(messagesWithTrainingButtons(bh)).toEqual([stateOf(bh).promptMessageId]);
  });

  it('a double press of the stop button: one summary, then the "not training" toast', async () => {
    const bh = await training();
    const promptId = stateOf(bh).promptMessageId!;
    bh.clearCalls();
    bh.api.delayMs = 3;

    await Promise.all([bh.press('t:s', { messageId: promptId }), bh.press('t:s', { messageId: promptId })]);

    expect(bh.sent()).toEqual([M.stopSummary(null)]);
    expect(bh.api.callsOf('answerCallbackQuery').map((call) => call.payload.text)).toEqual([undefined, M.notTraining]);
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
  });

  it('a double press of "confirm delete": the card is deleted once, the second press finds it gone', async () => {
    const bh = createSeededHarness(THREE_CARDS);
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    await bh.press('c:d:2', { messageId: listId });
    bh.clearCalls();

    await Promise.all([bh.press('c:y:2', { messageId: listId }), bh.press('c:y:2', { messageId: listId })]);

    expect(bh.h.services.cards.list(USER_ID).total).toBe(2);
    expect(bh.api.callsOf('answerCallbackQuery').map((call) => call.payload.text)).toEqual([undefined, M.cardGone]);
  });

  it('a double press of an edit button during a session leaves ONE pending prompt in the chat', async () => {
    const bh = await training();
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    await bh.press('c:v:1', { messageId: listId });
    bh.clearCalls();

    await Promise.all([bh.press('c:f:1', { messageId: listId }), bh.press('c:f:1', { messageId: listId })]);

    const prompts = bh.api.sentMessages.filter((sent) => sent.text.startsWith('✏️'));
    const deleted = bh.api.callsOf('deleteMessage').map((call) => call.payload.message_id);
    const alive = prompts.filter((sent) => !deleted.includes(sent.messageId));
    expect(alive).toHaveLength(1);
    expect(stateOf(bh).pending).toMatchObject({ kind: 'edit_foreign', cardId: 1, messageId: alive[0]!.messageId });
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
  });
});

describe('groups never get keyboards or user rows (9.9, 9.10)', () => {
  it('/app addressed to the bot in a group: the "private only" note without any button, no login link issued', async () => {
    const bh = createBotHarness();
    const text = '/app@words_test_bot';
    await bh.message({ text, entities: [{ type: 'bot_command', offset: 0, length: text.length }] }, { chatType: 'group' });

    const sends = bh.api.callsOf('sendMessage');
    expect(sends).toHaveLength(1);
    expect(sends[0]!.payload).toMatchObject({ chat_id: GROUP_CHAT_ID, text: M.groupOnly('words_test_bot') });
    expect(sends[0]!.payload.reply_markup).toBeUndefined();
    expect(() => bh.h.services.users.get(USER_ID)).toThrow();
  });

  it('an edited message in a group is ignored', async () => {
    const bh = createBotHarness();
    await bh.update({
      edited_message: {
        message_id: 5,
        date: Math.floor(Date.now() / 1000) - 5,
        edit_date: Math.floor(Date.now() / 1000),
        chat: { id: GROUP_CHAT_ID, type: 'group', title: 'A group' },
        from: { id: USER_ID, is_bot: false, first_name: 'Тест' },
        text: 'der Hund --- собака',
      },
    });
    expect(bh.calls).toEqual([]);
  });
});

describe('pending steps and other updates', () => {
  it('an edited message while a step is pending is answered, and no question is sent', async () => {
    const bh = await training();
    await bh.command('find');
    bh.clearCalls();

    await bh.edited('щось інше');

    expect(bh.sent()).toEqual([M.editedAnswer]);
    expect(stateOf(bh).pending).toMatchObject({ kind: 'search_query' });
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
  });

  it('a query without letters or digits is a search without results, not an error', async () => {
    const bh = createSeededHarness(THREE_CARDS);
    await bh.command('find');
    bh.clearCalls();

    await bh.text('?!…');

    expect(bh.sent()).toEqual(['🔎 «?!…» — нічого не знайшов.']);
    expect(dataOf(bh.lastKeyboard())).toEqual([['l:a', 'l:f']]);
    expect(stateOf(bh).pending).toBeNull();
  });

  it('an expired step is not revived by a non-text message: the photo gets the plain note, the next text the expiry note', async () => {
    const bh = createSeededHarness(THREE_CARDS);
    await bh.command('find');
    bh.h.clock.advance(PENDING_TTL_MS);
    bh.clearCalls();

    await bh.media('photo');
    await bh.text('hund');

    expect(bh.sent()).toEqual([M.nonText, M.pendingExpired]);
    expect(stateOf(bh)).toMatchObject({ pending: null, expiredPending: null });
  });

  it('a lone slash is an unknown command', async () => {
    const bh = createSeededHarness([]);
    await bh.text('/');
    expect(bh.sent()).toEqual([M.unknownCommand]);
  });
});

describe('the error boundary sits inside the per-user queue (9.2)', () => {
  it('the apology of a failed update is sent while the slot of that user is still held: the next update waits for it', async () => {
    const bh = createSeededHarness([]);
    bh.failNext('sendMessage', 500, 'Internal Server Error');
    const releaseHelp = bh.api.hold('sendMessage');

    // both updates are handed over at once, as a webhook does; the reply to the first one hangs
    const both = Promise.all([bh.command('help'), bh.command('add')]);
    await settle();
    expect(bh.sent()).toEqual([M.help()]);

    // the reply fails; the apology hangs in turn
    releaseHelp();
    const releaseApology = bh.api.hold('sendMessage');
    await settle();
    // the second update has not been started: nothing of it is on its way
    expect(bh.sent()).toEqual([M.help(), M.error]);

    releaseApology();
    await both;
    expect(bh.sent()).toEqual([M.help(), M.error, M.addHowTo()]);
    expect(bh.logLines().filter((line) => line.level === 'error')).toEqual([
      expect.objectContaining({ where: 'handler', update_id: 1, method: 'sendMessage', error_code: 500 }),
    ]);
  });

  it('a failed update of one user does not hold up another user', async () => {
    const bh = createBotHarness();
    bh.api.delayMs = 5;
    bh.failNext('sendMessage', 500, 'Internal Server Error');

    await Promise.all([bh.command('help', undefined, { userId: USER_ID }), bh.command('help', undefined, { userId: 8 })]);

    const toUser8 = bh.api.callsOf('sendMessage').filter((call) => call.payload.chat_id === 8);
    expect(toUser8.map((call) => call.payload.text)).toEqual([M.help()]);
  });
});

describe('message sizes (9.6)', () => {
  it('the static messages are far below 4096 characters', () => {
    for (const text of [M.help(), M.addHowTo(), M.start('x'.repeat(64)), M.hint, M.dashAmbiguous]) expect(text.length).toBeLessThan(4096);
  });
});
