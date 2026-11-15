// Hygiene of everything the bot sends, per-user ordering, and failures (spec 9.2, 9.5 rules 1-2, 9.6).
import { MAX_BULK_LINES } from '@words/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QUEUE_LIMIT } from '../../src/bot/bot';
import { M } from '../../src/bot/messages';
import { TEST_BOT_TOKEN, seedCards, seedUser } from '../helpers/harness';
import { USER_ID, answersOf, createBotHarness, createSeededHarness, sessionOf, stateOf } from './support';
import type { BotHarness } from './support';

/**
 * Length of a message as Telegram counts it: "1-4096 characters after entities parsing" — the bot's tags do not
 * count and an escaped character counts once.
 */
function parsedLength(html: string): number {
  return html
    .replace(/<\/?(b|i|s|code)>/g, '')
    .replace(/&(amp|lt|gt);/g, '_').length;
}

/** A walk through every flow of the bot: commands, buttons, training, pending steps, stale presses. */
async function tour(bh: BotHarness): Promise<void> {
  await bh.command('start');
  await bh.text('der <b>Hund</b> & Co --- собака <i>&</i>\ndie Katze --- кішка\nкрива лінія');
  await bh.command('words');
  const listId = bh.idOf('Мої слова');
  await bh.press('c:v:1', { messageId: listId });
  await bh.press('c:f:1', { messageId: listId });
  await bh.text('das <u>Tier</u> & mehr');
  await bh.press('l:o');
  await bh.press('l:f');
  await bh.text('<b>&');
  await bh.press('l:a');
  await bh.press('l:n');
  await bh.press('l:p:000000:8');
  await bh.command('train');
  await bh.text('<wrong> & "answer"');
  await bh.press(`t:i:${stateOf(bh).promptQuestionId}`);
  await bh.press('t:i:qold000000');
  await bh.command('mode');
  await bh.press('m:f');
  await bh.command('stats');
  await bh.command('find');
  await bh.press('p:d');
  await bh.press('c:d:2');
  await bh.press('c:y:2');
  await bh.press('c:v:999');
  await bh.press('a:u:1');
  await bh.press('a:u:1');
  await bh.press('t:s');
  await bh.press('t:s');
  await bh.press('t:go');
  await bh.command('app');
  await bh.command('undo');
  await bh.command('logout');
  await bh.command('help');
  await bh.press('garbage');
  await bh.press('p:x:1');
  await bh.press('l:b');
}

describe('hygiene', () => {
  it('every callback query produces exactly one answerCallbackQuery — also when its handler throws', async () => {
    const bh = createBotHarness();
    await tour(bh);
    bh.failNext('editMessageText', 500, 'Internal Server Error');
    await bh.press('l:b');
    bh.failNext('sendMessage', 403, 'Forbidden: bot was blocked by the user');
    await bh.press('l:o');

    const pressed = bh.updates.flatMap((update) => (update.callback_query ? [update.callback_query.id] : []));
    const answered = bh.api.callsOf('answerCallbackQuery').map((call) => call.payload.callback_query_id);
    expect(pressed.length).toBeGreaterThan(20);
    expect([...answered].sort()).toEqual([...pressed].sort());
  });

  it('unknown or unparsable callback data gets the "stale button" toast and touches nothing', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('find');
    bh.clearCalls();

    for (const data of ['garbage', 'c:v:abc', 't:i:', 'x:y:z', 'toString']) await bh.press(data);
    await bh.update({ callback_query: { id: 'no-data', from: { id: USER_ID, is_bot: false, first_name: 'Тест' }, chat_instance: 'x', message: { message_id: 1, date: 0, chat: { id: USER_ID, type: 'private', first_name: 'Тест' } } } });

    expect(bh.calls).toHaveLength(6);
    for (const call of bh.calls) {
      expect(call.method).toBe('answerCallbackQuery');
      expect(call.payload.text).toBe(M.staleButton);
    }
    // not even the pending step is cancelled by a button this bot never made
    expect(stateOf(bh).pending).toMatchObject({ kind: 'search_query' });
  });

  it('every sendMessage and editMessageText has HTML parse mode and disabled link previews', async () => {
    const bh = createBotHarness();
    await tour(bh);
    const texts = bh.calls.filter((call) => call.method === 'sendMessage' || call.method === 'editMessageText');
    expect(texts.length).toBeGreaterThan(30);
    for (const call of texts) {
      expect(call.payload.parse_mode).toBe('HTML');
      expect(call.payload.link_preview_options).toEqual({ is_disabled: true });
      expect(String(call.payload.text).length).toBeGreaterThan(0);
      expect(String(call.payload.text).length).toBeLessThan(4096);
    }
  });

  it('user text arrives escaped everywhere: the only tags in a message are the ones the bot writes', async () => {
    const bh = createBotHarness();
    await tour(bh);
    const allowed = /<\/?(b|i|s|code)>/g;
    for (const call of bh.calls.filter((c) => c.method === 'sendMessage' || c.method === 'editMessageText')) {
      const text = String(call.payload.text);
      // after removing the bot's own tags no angle bracket may remain, and every ampersand is an entity
      expect(text.replace(allowed, '')).not.toMatch(/[<>]/);
      expect(text).not.toMatch(/&(?!amp;|lt;|gt;)/);
    }
    const everything = bh.calls.map((call) => String(call.payload.text ?? '')).join('\n');
    expect(everything).toContain('der &lt;b&gt;Hund&lt;/b&gt; &amp; Co');
    expect(everything).toContain('das &lt;u&gt;Tier&lt;/u&gt; &amp; mehr');
    expect(everything).toContain('«&lt;b&gt;&amp;»');
    expect(everything).toContain('Правильно: <b>собака &lt;i&gt;&amp;&lt;/i&gt;</b>');
  });

  it('no reply keyboard is ever sent: every reply_markup is an inline keyboard without empty rows', async () => {
    const bh = createBotHarness();
    await tour(bh);
    const markups = bh.calls.flatMap((call) => (call.payload.reply_markup === undefined ? [] : [call.payload.reply_markup as Record<string, unknown>]));
    expect(markups.length).toBeGreaterThan(15);
    for (const markup of markups) {
      expect(Object.keys(markup)).toEqual(['inline_keyboard']);
      for (const row of markup.inline_keyboard as unknown[][]) expect(row.length).toBeGreaterThan(0);
    }
  });

  it('a 200-line add report stays under 4096 characters, with its three lists capped', async () => {
    const existing = Array.from({ length: 40 }, (_, i) => `der ${'ö'.repeat(280)}${i} --- ${'я'.repeat(280)}${i}`);
    const bh = createSeededHarness(existing);
    const lines = [
      // 100 new cards with the longest sides, 40 duplicates, 60 lines without a separator; everything needs escaping
      ...Array.from({ length: 100 }, (_, i) => `das ${'<'.repeat(290)}${i} --- ${'&'.repeat(290)}${i}`),
      ...existing,
      ...Array.from({ length: 60 }, (_, i) => `${'<&>'.repeat(90)} ${i}`),
    ];
    expect(lines).toHaveLength(MAX_BULK_LINES);

    const result = bh.h.services.cards.add(USER_ID, { kind: 'text', text: lines.join('\n') });
    expect([result.added.length, result.duplicates.length, result.errors.length]).toEqual([100, 40, 60]);
    const report = M.addReport(result, true);

    expect(parsedLength(report)).toBeLessThan(4096);
    expect(report).toContain('➕ Додано: 100');
    expect(report).toContain('…і ще 90');
    expect(report).toContain('♻️ Уже є: 40');
    expect(report).toContain('…і ще 35');
    expect(report).toContain('⚠️ Не розібрано: 60');
    expect(report).toContain('…і ще 45');
    expect(report.split('\n')).toHaveLength(1 + 10 + 1 + 1 + 5 + 1 + 1 + 15 + 1 + 1 + 1);
    // user text never breaks the markup, however it is cut
    expect(report.replace(/<\/?(b|i)>/g, '')).not.toMatch(/[<>]/);
    expect(report).not.toMatch(/&(?!amp;|lt;|gt;)/);
  });

  it('a long paste arrives as several messages: each part gets its own report that fits', async () => {
    const bh = createBotHarness();
    const line = (i: number): string => `das Wort${i} ${'ö'.repeat(60)} --- слово${i} ${'я'.repeat(60)}`;
    const parts = [0, 1, 2].map((part) => Array.from({ length: 28 }, (_, i) => line(part * 28 + i)).join('\n'));
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(4096);
      await bh.text(part);
      expect(parsedLength(bh.lastSent())).toBeLessThan(4096);
      expect(bh.lastSent()).toContain('➕ Додано: 28');
    }
    // every part is its own batch with its own undo button
    expect(bh.calls.map((call) => (call.payload.reply_markup as { inline_keyboard: Array<Array<{ callback_data: string }>> }).inline_keyboard[0]?.[0]?.callback_data)).toEqual([
      'a:u:1',
      'a:u:2',
      'a:u:3',
    ]);
  });

  it('a full list page, a card view and an answer reply of the longest possible sides stay under 4096 characters', async () => {
    const bh = createSeededHarness(Array.from({ length: 9 }, (_, i) => `${'<'.repeat(290)} Wort${i} --- ${'&'.repeat(290)} слово${i}`));
    const lastEdited = (): string => String(bh.calls.findLast((call) => call.method === 'editMessageText')?.payload.text);

    await bh.command('words');
    expect(parsedLength(bh.lastSent())).toBeLessThan(4096);
    expect(bh.lastSent().length).toBeLessThan(4096);
    expect(bh.lastKeyboard().flat()).toHaveLength(8 + 3 + 1);

    await bh.press('c:v:1');
    expect(parsedLength(lastEdited())).toBeLessThan(4096);
    await bh.press('c:d:1');
    expect(parsedLength(lastEdited())).toBeLessThan(4096);
    await bh.press('c:f:1');
    expect(parsedLength(lastEdited())).toBeLessThan(4096);
    await bh.text('ґ'.repeat(4096));
    expect(bh.lastSent()).toBe(M.editTooLong);
    await bh.command('cancel');

    // answer replies: the canonical answer, the echo of a very long typed answer, the next prompt
    bh.h.services.settings.setMode(USER_ID, 'foreign_to_native');
    await bh.command('train');
    for (const answer of ['&'.repeat(4096), `${'&'.repeat(289)} слово8`, `${'&'.repeat(290)} слово8`]) {
      await bh.text(answer);
      expect(parsedLength(bh.lastSent())).toBeLessThan(4096);
    }
    await bh.press(`t:i:${stateOf(bh).promptQuestionId}`);
    expect(parsedLength(bh.lastSent())).toBeLessThan(4096);
  });
});

describe('ordering', () => {
  it('two updates of one user handed over without awaiting are handled strictly in order', async () => {
    const bh = createSeededHarness(['der Hund --- собака', 'die Katze --- кішка'], { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();
    bh.api.delayMs = 5;

    const stats = bh.command('stats');
    const answer = bh.text('собака');
    await Promise.all([answer, stats]);

    // /stats completely first — its message and the prompt its sync re-sends — and only then the answer
    expect(bh.sent()).toEqual([
      expect.stringContaining('📊 <b>Статистика</b>'),
      '🇩🇪 → 🇺🇦\n<b>der Hund</b>',
      expect.stringContaining('✅ <b>Правильно!</b> der Hund — <b>собака</b>'),
    ]);
    // the statistics were rendered before the answer was recorded
    expect(bh.sent()[0]).toContain('<b>Сьогодні:</b> 0 відповідей');
    expect(answersOf(bh)).toBe(1);
  });

  it('updates of two users interleave', async () => {
    const bh = createBotHarness();
    bh.api.delayMs = 10;
    const order: string[] = [];
    const slow = bh.command('help', undefined, { userId: 7 }).then(() => order.push('7'));
    const other = bh.command('help', undefined, { userId: 8 }).then(() => order.push('8'));
    // both calls are in flight at the same time: user 8 did not wait for user 7
    await new Promise((resolve) => setTimeout(resolve, 2));
    expect(bh.calls.map((call) => call.payload.chat_id)).toEqual([7, 8]);
    await Promise.all([slow, other]);
    expect(order).toHaveLength(2);
  });

  it(`at most ${QUEUE_LIMIT} updates of one user may wait: the next one is dropped`, async () => {
    const bh = createBotHarness();
    bh.api.delayMs = 5;
    // 1 running + 20 waiting are accepted, the 22nd is dropped
    const all = Array.from({ length: QUEUE_LIMIT + 2 }, () => bh.command('help'));
    const otherUser = bh.command('help', undefined, { userId: 8 });
    await Promise.all([...all, otherUser]);

    expect(bh.sent().filter((text) => text === M.help())).toHaveLength(QUEUE_LIMIT + 1 + 1);
    expect(bh.calls.filter((call) => call.payload.chat_id === USER_ID)).toHaveLength(QUEUE_LIMIT + 1);
    const dropped = bh.logLines().filter((line) => line.where === 'queue');
    expect(dropped).toEqual([expect.objectContaining({ level: 'debug', update_id: QUEUE_LIMIT + 2 })]);
    // the queue is free again afterwards
    await bh.command('help');
    expect(bh.calls.filter((call) => call.payload.chat_id === USER_ID)).toHaveLength(QUEUE_LIMIT + 2);
  });
});

describe('failures', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('"message is not modified" is ignored', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('words');
    bh.clearCalls();
    bh.failNext('editMessageText', 400, 'Bad Request: message is not modified: specified new message content and reply markup are exactly the same as a current content and reply markup of the message');

    await bh.press('l:b');

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.logs()).toBe('');
  });

  it.each(['Bad Request: message to edit not found', "Bad Request: message can't be edited"])('"%s" falls back to a new message', async (description) => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('words');
    bh.clearCalls();
    bh.failNext('editMessageText', 400, description);

    await bh.press('c:v:1');

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'sendMessage', 'answerCallbackQuery']);
    expect(bh.lastSent()).toContain('🗂 <b>der Hund</b>');
    // the new message carries the same keyboard
    expect(bh.buttons().map((button) => button.callback_data)).toEqual(['c:f:1', 'c:n:1', 'c:d:1', 'l:b']);
    expect(bh.logs()).toBe('');
  });

  it('any other failure of an edit rejects: the update ends in the error boundary', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('words');
    bh.clearCalls();
    bh.failNext('editMessageText', 400, 'Bad Request: chat not found');

    await expect(bh.press('c:v:1')).resolves.toBeUndefined();

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'answerCallbackQuery', 'sendMessage']);
    expect(bh.lastSent()).toBe(M.error);
    expect(bh.logLines()).toEqual([expect.objectContaining({ level: 'error', where: 'handler', method: 'editMessageText', error_code: 400 })]);
  });

  it('best-effort calls never fail an update: stripping a keyboard, deleting a message, answering a query', async () => {
    const bh = createSeededHarness(['der Hund --- собака', 'die Katze --- кішка'], { mode: 'foreign_to_native' });
    await bh.command('train');

    // the previous prompt is gone: its keyboard cannot be stripped
    bh.failNext('editMessageReplyMarkup', 400, 'Bad Request: message to edit not found');
    await bh.text('собака');
    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b>');
    expect(stateOf(bh).promptQuestionId).toBe('q000000002');

    // the prompt of a pending step is older than 48 hours: it cannot be deleted
    await bh.command('find');
    bh.failNext('deleteMessage', 400, "Bad Request: message can't be deleted for everyone");
    await bh.text('hund');
    expect(bh.sent().at(-2)).toContain('🔎 «hund» · знайдено: 1');
    expect(stateOf(bh).pending).toBeNull();

    // the query is too old to be answered
    bh.failNext('answerCallbackQuery', 400, 'Bad Request: query is too old and response timeout expired or query ID is invalid');
    await expect(bh.press('l:n')).resolves.toBeUndefined();

    expect(bh.sent()).not.toContain(M.error);
    expect(bh.logs()).toBe('');
  });

  it('an in-place pending prompt that had to become a new message is the message the step remembers', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('words');
    bh.failNext('editMessageText', 400, 'Bad Request: message to edit not found');
    await bh.press('c:f:1');
    expect(stateOf(bh).pending?.messageId).toBe(bh.idOf('Надішли новий текст'));
  });

  it('a handler exception — through bot.handleUpdate, i.e. without bot.catch — sends the apology, resolves, and the next update works', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    const original = bh.h.services.stats.get;
    bh.h.services.stats.get = () => {
      throw new Error('the database is on fire');
    };

    await expect(bh.command('stats')).resolves.toBeUndefined();

    expect(bh.sent()).toEqual([M.error]);
    expect(bh.logLines()).toEqual([
      expect.objectContaining({ level: 'error', where: 'handler', update_id: 1, name: 'Error', message: 'the database is on fire' }),
    ]);

    bh.h.services.stats.get = original;
    await bh.command('stats');
    expect(bh.lastSent()).toContain('📊 <b>Статистика</b>');
  });

  it('an exception in a callback handler: the query is answered, the apology sent', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    bh.h.services.cards.get = () => {
      throw new Error('boom');
    };
    await expect(bh.press('c:v:1')).resolves.toBeUndefined();
    expect(bh.calls.map((call) => call.method)).toEqual(['answerCallbackQuery', 'sendMessage']);
    expect(bh.lastSent()).toBe(M.error);
  });

  it('when even the apology cannot be sent, handleUpdate still resolves', async () => {
    const bh = createBotHarness();
    bh.failNext('sendMessage', 500, 'Internal Server Error');
    bh.failNext('sendMessage', 500, 'Internal Server Error');
    await expect(bh.command('help')).resolves.toBeUndefined();
    expect(bh.api.callsOf('sendMessage')).toHaveLength(2);
    await bh.command('help');
    expect(bh.lastSent()).toBe(M.help());
  });

  it('a failure in a group is logged, but no apology is sent there', async () => {
    const bh = createBotHarness();
    bh.failNext('sendMessage', 500, 'Internal Server Error');

    await expect(bh.command('start', undefined, { chatType: 'group' })).resolves.toBeUndefined();

    expect(bh.api.callsOf('sendMessage')).toHaveLength(1);
    expect(bh.logLines()).toEqual([expect.objectContaining({ level: 'error', where: 'handler', method: 'sendMessage', error_code: 500 })]);
  });

  it('the user blocked the bot (403): nothing more is sent, a debug log line', async () => {
    const bh = createBotHarness();
    bh.failNext('sendMessage', 403, 'Forbidden: bot was blocked by the user');

    await expect(bh.command('help')).resolves.toBeUndefined();

    expect(bh.api.callsOf('sendMessage')).toHaveLength(1);
    expect(bh.logLines()).toEqual([
      expect.objectContaining({ level: 'debug', where: 'handler', name: 'GrammyError', method: 'sendMessage', error_code: 403 }),
    ]);
  });

  it('a 429 with a short retry_after is retried once after that many seconds', async () => {
    vi.useFakeTimers();
    const bh = createBotHarness();
    bh.failNext('sendMessage', 429, 'Too Many Requests: retry after 2', { retry_after: 2 });

    const done = bh.command('help');
    await vi.advanceTimersByTimeAsync(1900);
    expect(bh.api.callsOf('sendMessage')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(200);
    await done;

    expect(bh.sent()).toEqual([M.help(), M.help()]);
    expect(bh.logs()).toBe('');
  });

  it('a 429 that asks to wait longer than 5 seconds — or fails twice — ends the update in the error boundary', async () => {
    vi.useFakeTimers();
    const bh = createBotHarness();
    bh.failNext('sendMessage', 429, 'Too Many Requests: retry after 30', { retry_after: 30 });
    await bh.command('help');
    expect(bh.sent()).toEqual([M.help(), M.error]);

    bh.clearCalls();
    bh.failNext('sendMessage', 429, 'Too Many Requests: retry after 1', { retry_after: 1 });
    bh.failNext('sendMessage', 429, 'Too Many Requests: retry after 1', { retry_after: 1 });
    const done = bh.command('help');
    await vi.advanceTimersByTimeAsync(1100);
    await done;
    expect(bh.sent()).toEqual([M.help(), M.help(), M.error]);
  });

  it('secrets stay out of the log: not the bot token, not the text of the message, not the login token', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    seedUser(bh.h, 8);
    seedCards(bh.h, 8, ['das Haus --- дім']);
    const secretText = 'мій таємний текст 4242';

    // a handler exception while the user's text is being processed
    bh.h.services.cards.add = () => {
      throw new Error('insert failed');
    };
    await bh.text(`${secretText} --- geheim`);

    // a Telegram error whose payload holds the text of the reply and of the user's answer
    await bh.command('train');
    bh.failNext('sendMessage', 400, "Bad Request: can't parse entities");
    await bh.text(secretText);

    // /app: the payload of the failed call holds the one-time login link
    bh.failNext('sendMessage', 429, 'Too Many Requests: retry after 100', { retry_after: 100 });
    await bh.command('app');
    const loginToken = /token=([A-Za-z0-9_-]+)/.exec(String(bh.api.callsOf('sendMessage').find((call) => String(call.payload.text).includes('login#token='))?.payload.text))?.[1];
    expect(loginToken).toBeDefined();

    const logs = bh.logs();
    expect(bh.logLines().filter((line) => line.level === 'error')).toHaveLength(3);
    expect(logs).toContain('insert failed');
    expect(logs).toContain("can't parse entities");
    expect(logs).not.toContain(TEST_BOT_TOKEN);
    expect(logs).not.toContain(secretText);
    expect(logs).not.toContain('таємний');
    expect(logs).not.toContain(String(loginToken));
    expect(logs).not.toContain('login#token');
    for (const line of bh.logLines()) {
      expect(Object.keys(line).sort()).toEqual(
        line.name === 'GrammyError'
          ? ['description', 'error_code', 'level', 'method', 'msg', 'name', 'update_id', 'where']
          : ['level', 'message', 'msg', 'name', 'stack', 'update_id', 'where'],
      );
    }
    expect(sessionOf(bh).status).toBe('asking');
  });
});
