// Onboarding, help, and what the bot does outside the conversation: groups, edited messages, non-text messages,
// redelivered updates (spec 9.8 commands, 9.10).
import { ADD_FORMAT_EXAMPLE, HELP_SECTIONS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { BTN, M } from '../../src/bot/messages';
import { GROUP_CHAT_ID, USER_ID, answersOf, createBotHarness, createSeededHarness, dataOf, stateOf } from './support';

const userCount = (bh: ReturnType<typeof createBotHarness>): number =>
  (bh.h.db.prepare('SELECT count(*) AS n FROM users').get() as { n: number }).n;

describe('onboarding', () => {
  it('/start greets by name and shows the welcome keyboard with the Mini App row (public HTTPS URL)', async () => {
    const bh = createBotHarness();
    await bh.command('start');
    expect(bh.sent()).toEqual([M.start('Тест')]);
    expect(bh.lastSent()).toContain('Привіт, Тест!');
    expect(bh.lastKeyboard()).toEqual([
      [
        { text: BTN.train, callback_data: 't:go' },
        { text: BTN.words, callback_data: 'l:o' },
      ],
      [{ text: BTN.modules, callback_data: 'g:o' }],
      [{ text: BTN.openApp, web_app: { url: 'https://words.test/web/' } }],
    ]);
  });

  it('/start without a public HTTPS URL has no web_app button', async () => {
    const bh = createBotHarness({ config: { publicUrl: 'http://localhost:5173', publicUrlIsHttps: false } });
    await bh.command('start');
    expect(dataOf(bh.lastKeyboard())).toEqual([['t:go', 'l:o'], ['g:o']]);
    expect(bh.buttons().some((button) => button.web_app !== undefined)).toBe(false);
  });

  it('/start with an unknown payload is the plain greeting', async () => {
    const bh = createBotHarness();
    await bh.command('start', 'promo');
    expect(bh.sent()).toEqual([M.start('Тест')]);
  });

  it('the user row exists after the first update, with the Telegram profile', async () => {
    const bh = createBotHarness();
    expect(userCount(bh)).toBe(0);
    await bh.command('start');
    expect(bh.h.services.users.get(USER_ID)).toMatchObject({ id: USER_ID, firstName: 'Тест', username: 'tester', timezone: 'Europe/Kyiv' });
    expect(userCount(bh)).toBe(1);
  });

  it('[P19] /help shows the shared help sections and the command list', async () => {
    const bh = createBotHarness();
    await bh.command('help');
    expect(bh.sent()).toEqual([M.help()]);
    for (const section of HELP_SECTIONS) expect(bh.lastSent()).toContain(`<b>${section.title}</b>`);
    expect(bh.lastSent()).toContain('/logout');
    expect(bh.lastKeyboard()).toEqual([]);
  });

  it('/add explains the line format', async () => {
    const bh = createBotHarness();
    await bh.command('add');
    expect(bh.sent()).toEqual([M.addHowTo()]);
    expect(bh.lastSent()).toContain(`<code>${ADD_FORMAT_EXAMPLE}</code>`);
    expect(bh.h.services.cards.list(USER_ID).total).toBe(0);
  });

  it('an unknown command gets the "unknown command" reply — also a slash text without a command entity', async () => {
    const bh = createBotHarness();
    await bh.command('nonsense');
    await bh.text('/ще щось');
    expect(bh.sent()).toEqual([M.unknownCommand, M.unknownCommand]);
  });

  it('a command addressed to this bot works, one addressed to another bot is unknown', async () => {
    const bh = createBotHarness();
    await bh.command('help@words_test_bot');
    await bh.command('help@some_other_bot');
    expect(bh.sent()).toEqual([M.help(), M.unknownCommand]);
  });

  it('plain text without a session gets the hint', async () => {
    const bh = createBotHarness();
    await bh.text('привіт');
    expect(bh.sent()).toEqual([M.hint]);
    expect(answersOf(bh)).toBe(0);
  });

  it('updates sent by bots are dropped: no reply and no user row', async () => {
    const bh = createBotHarness();
    await bh.update({
      message: { message_id: 1, date: 0, chat: { id: 99, type: 'private', first_name: 'B' }, from: { id: 99, is_bot: true, first_name: 'B' }, text: 'hi' },
    });
    expect(bh.calls).toEqual([]);
    expect(userCount(bh)).toBe(0);
  });
});

describe('groups', () => {
  it('plain text, commands and media in a group are ignored: no call and no user row', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака', { chatType: 'group' });
    await bh.command('train', undefined, { chatType: 'group' });
    await bh.update({
      message: { message_id: 5, date: 0, chat: { id: GROUP_CHAT_ID, type: 'supergroup', title: 'G' }, from: { id: 8, is_bot: false, first_name: 'X' }, text: 'hello' },
    });
    await bh.update({
      message: {
        message_id: 6,
        date: 0,
        chat: { id: GROUP_CHAT_ID, type: 'group', title: 'G' },
        from: { id: 8, is_bot: false, first_name: 'X' },
        photo: [{ file_id: 'f', file_unique_id: 'u', width: 1, height: 1 }],
      },
    });
    await bh.update({ channel_post: { message_id: 7, date: 0, chat: { id: -100500, type: 'channel', title: 'C' }, text: '/start' } });
    expect(bh.calls).toEqual([]);
    expect(userCount(bh)).toBe(0);
  });

  it('/start in a group says where the bot works; so does a command addressed to the bot', async () => {
    const bh = createBotHarness();
    await bh.command('start', undefined, { chatType: 'group', userId: 8 });
    await bh.command('train@words_test_bot', undefined, { chatType: 'group', userId: 8 });
    await bh.command('start@some_other_bot', undefined, { chatType: 'group', userId: 8 });
    expect(bh.sent()).toEqual([M.groupOnly('words_test_bot'), M.groupOnly('words_test_bot')]);
    expect(bh.calls.map((call) => call.payload.chat_id)).toEqual([GROUP_CHAT_ID, GROUP_CHAT_ID]);
    // not even the Mini App button: web_app buttons exist only in private chats
    expect(bh.lastKeyboard()).toEqual([]);
    expect(userCount(bh)).toBe(0);
  });

  it('a command that is not at the very start of a group message does not address the bot', async () => {
    const bh = createBotHarness();
    await bh.message({ text: 'try /start', entities: [{ type: 'bot_command', offset: 4, length: 6 }] }, { chatType: 'group', userId: 8 });
    await bh.message(
      { text: 'ask /train@words_test_bot', entities: [{ type: 'bot_command', offset: 4, length: 21 }] },
      { chatType: 'group', userId: 8 },
    );
    // the characters 2…6 of the text spell "start", but the command is "/helpx" in the middle of it
    await bh.message({ text: 'Xstart /helpx', entities: [{ type: 'bot_command', offset: 7, length: 6 }] }, { chatType: 'group', userId: 8 });
    // a first entity of another kind at offset 0 is not a command either
    await bh.message({ text: '/start', entities: [{ type: 'bold', offset: 0, length: 6 }] }, { chatType: 'group', userId: 8 });
    expect(bh.calls).toEqual([]);
    expect(userCount(bh)).toBe(0);
  });

  it('a button pressed in a group is answered with an alert and does nothing', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.press('c:y:1', { chatType: 'group' });
    expect(bh.calls).toEqual([{ method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-1', text: M.groupOnlyShort, show_alert: true } }]);
    expect(bh.h.services.cards.list(USER_ID).total).toBe(1);
  });

  it('membership updates are ignored', async () => {
    const bh = createBotHarness();
    await bh.update({
      my_chat_member: {
        chat: { id: USER_ID, type: 'private', first_name: 'Тест' },
        from: { id: USER_ID, is_bot: false, first_name: 'Тест' },
        date: 0,
        old_chat_member: { status: 'member', user: { id: 42, is_bot: true, first_name: 'Words' } },
        new_chat_member: { status: 'kicked', user: { id: 42, is_bot: true, first_name: 'Words' }, until_date: 0 },
      },
    });
    expect(bh.calls).toEqual([]);
    expect(userCount(bh)).toBe(0);
  });
});

describe('edited messages', () => {
  const replyTo = (messageId: number) => ({ message_id: messageId, allow_sending_without_reply: true });

  it('an edited card line is answered once, as a reply, and the card is not changed', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака');
    const messageId = bh.updates[0]?.message?.message_id ?? 0;
    bh.clearCalls();

    await bh.edited('der Hund --- пес', { messageId });
    expect(bh.sent()).toEqual([M.editedCardLine]);
    expect(bh.calls[0]?.payload.reply_parameters).toEqual(replyTo(messageId));
    const page = bh.h.services.cards.list(USER_ID);
    expect(page.items.map((card) => card.native)).toEqual(['собака']);
  });

  it('an edited answer during a session is not re-checked; the prompt is sent again', async () => {
    const bh = createSeededHarness(['der Hund --- собака', 'die Katze --- кішка'], { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.text('пес');
    const answerId = bh.updates[1]?.message?.message_id ?? 0;
    const question = stateOf(bh).promptQuestionId;
    bh.clearCalls();

    await bh.edited('собака', { messageId: answerId });
    expect(bh.sent()[0]).toBe(M.editedAnswer);
    expect(bh.calls[0]?.payload.reply_parameters).toEqual(replyTo(answerId));
    expect(answersOf(bh)).toBe(1);
    expect(stateOf(bh).promptQuestionId).toBe(question);
    // the question is the newest message again
    expect(bh.sent()).toHaveLength(2);
    expect(bh.lastSent()).toContain('<b>die Katze</b>');
    expect(dataOf(bh.lastKeyboard())).toEqual([[`t:i:${question}`, 't:s']]);
  });

  it('any other edited text gets the neutral note', async () => {
    const bh = createBotHarness();
    await bh.text('привіт');
    bh.clearCalls();
    await bh.edited('привіт!');
    expect(bh.sent()).toEqual([M.editedOther]);
    expect(bh.calls[0]?.payload.reply_parameters).toMatchObject({ allow_sending_without_reply: true });
  });

  it('a second edit of the same message, an old edit and an edit without text produce no call at all', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.edited('перше', { messageId: 5000 });
    bh.clearCalls();

    await bh.edited('друге', { messageId: 5000 });
    await bh.edited('давнє', { messageId: 5001, editDate: Math.floor(Date.now() / 1000) - 120 });
    await bh.update({
      edited_message: {
        message_id: 5002,
        date: 0,
        edit_date: Math.floor(Date.now() / 1000),
        chat: { id: USER_ID, type: 'private', first_name: 'Тест' },
        from: { id: USER_ID, is_bot: false, first_name: 'Тест' },
        photo: [{ file_id: 'f', file_unique_id: 'u', width: 1, height: 1 }],
        caption: 'der Hund --- собака',
      },
    });
    expect(bh.calls).toEqual([]);
  });

  it('the same message id in another chat is another message', async () => {
    const bh = createBotHarness();
    await bh.edited('привіт', { messageId: 5000, userId: 7 });
    await bh.edited('привіт', { messageId: 5000, userId: 8 });
    expect(bh.sent()).toEqual([M.editedOther, M.editedOther]);
  });

  it('answered edits are remembered in an LRU of 200 messages', async () => {
    const bh = createBotHarness();
    for (let id = 1; id <= 200; id++) await bh.edited('привіт', { messageId: 5000 + id });
    expect(bh.sent()).toHaveLength(200);

    // a second edit of the oldest message is not answered — and makes it the most recently used one
    await bh.edited('привіт!', { messageId: 5001 });
    expect(bh.sent()).toHaveLength(200);

    // message 201 pushes out the least recently used message: 5002, not 5001
    await bh.edited('привіт', { messageId: 5201 });
    bh.clearCalls();
    await bh.edited('привіт!!', { messageId: 5001 });
    expect(bh.calls).toEqual([]);
    await bh.edited('привіт!', { messageId: 5002 });
    expect(bh.sent()).toEqual([M.editedOther]);
  });
});

describe('non-text messages and redelivery', () => {
  it('a photo, a sticker and a voice message get the "text only" reply', async () => {
    const bh = createBotHarness();
    await bh.media('photo');
    await bh.media('sticker');
    await bh.media('voice');
    expect(bh.sent()).toEqual([M.nonText, M.nonText, M.nonText]);
  });

  it.each([
    ['photo', [{ file_id: 'f', file_unique_id: 'u', width: 1, height: 1 }]],
    ['video', { file_id: 'f', file_unique_id: 'u', width: 1, height: 1, duration: 1 }],
    ['animation', { file_id: 'f', file_unique_id: 'u', width: 1, height: 1, duration: 1 }],
    ['audio', { file_id: 'f', file_unique_id: 'u', duration: 1 }],
    ['voice', { file_id: 'f', file_unique_id: 'u', duration: 1 }],
    ['video_note', { file_id: 'f', file_unique_id: 'u', length: 1, duration: 1 }],
    ['document', { file_id: 'f', file_unique_id: 'u' }],
    ['sticker', { file_id: 'f', file_unique_id: 'u', type: 'regular', width: 1, height: 1, is_animated: false, is_video: false }],
    ['location', { latitude: 50.45, longitude: 30.52 }],
    ['venue', { location: { latitude: 50.45, longitude: 30.52 }, title: 'Kyiv', address: 'Khreshchatyk' }],
    ['contact', { phone_number: '+380000000000', first_name: 'X' }],
    ['poll', { id: 'p', question: 'Q?', options: [], total_voter_count: 0, is_closed: false, is_anonymous: true, type: 'regular', allows_multiple_answers: false }],
    ['dice', { emoji: '🎲', value: 3 }],
  ])('a %s message gets the "text only" reply', async (kind, content) => {
    const bh = createBotHarness();
    await bh.message({ [kind]: content });
    expect(bh.sent()).toEqual([M.nonText]);
  });

  it('the caption of a photo is not parsed', async () => {
    const bh = createBotHarness();
    await bh.message({ photo: [{ file_id: 'f', file_unique_id: 'u', width: 1, height: 1 }], caption: 'der Hund --- собака' });
    expect(bh.sent()).toEqual([M.nonText]);
    expect(bh.h.services.cards.list(USER_ID).total).toBe(0);
  });

  it('service messages are ignored', async () => {
    const bh = createBotHarness();
    await bh.message({ pinned_message: { message_id: 1, date: 0, chat: { id: USER_ID, type: 'private', first_name: 'Тест' } } });
    expect(bh.calls).toEqual([]);
  });

  it('forwarded text is ordinary text', async () => {
    const bh = createBotHarness();
    await bh.message({ text: 'der Hund --- собака', forward_origin: { type: 'hidden_user', sender_user_name: 'X', date: 0 } });
    expect(bh.h.services.cards.list(USER_ID).total).toBe(1);
  });

  it('an update with the same update_id is processed once', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака');
    const first = bh.updates[0];
    expect(first).toBeDefined();
    bh.clearCalls();
    await bh.bot.handleUpdate(first!);
    await bh.bot.handleUpdate({ ...first!, update_id: first!.update_id });
    expect(bh.calls).toEqual([]);
    expect(bh.h.services.cards.list(USER_ID).total).toBe(1);
  });

  it('a redelivery is recognised among the last 1000 updates — and no longer after that', async () => {
    const bh = createBotHarness();
    await bh.command('help'); // update 1
    const first = bh.updates[0];
    expect(first).toBeDefined();
    // updates 2 … 1000: ignored at the private-chat gate, but processed
    for (let i = 2; i <= 1000; i++) await bh.text('просто текст', { chatType: 'group' });
    bh.clearCalls();

    await bh.bot.handleUpdate(first!);
    expect(bh.calls).toEqual([]);

    // update 1001 pushes update 1 out of the memory
    await bh.text('просто текст', { chatType: 'group' });
    await bh.bot.handleUpdate(first!);
    expect(bh.sent()).toEqual([M.help()]);
  });
});
