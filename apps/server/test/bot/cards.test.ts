// The card list with paging and search, the card view, editing a side and deleting (spec 9.8 "List", "Search",
// "Card", "Edit", "Delete", "Cancel"; parity rows 5-10).
import { describe, expect, it } from 'vitest';
import { BTN, M } from '../../src/bot/messages';
import { seedCards, seedUser } from '../helpers/harness';
import { USER_ID, createBotHarness, createSeededHarness, dataOf, stateOf } from './support';
import type { BotHarness } from './support';

const twenty = (): string[] => Array.from({ length: 20 }, (_, i) => `das Wort${i + 1} --- слово${i + 1}`);
const card = (bh: BotHarness, id: number, userId = USER_ID) => bh.h.services.cards.get(userId, id);
const lastEdit = (bh: BotHarness) => bh.calls.findLast((call) => call.method === 'editMessageText');
const lastAnswer = (bh: BotHarness) => bh.calls.findLast((call) => call.method === 'answerCallbackQuery')?.payload;

/** A list of the given cards open in message `listId`. */
async function withList(lines: string[]): Promise<{ bh: BotHarness; listId: number }> {
  const bh = createSeededHarness(lines);
  await bh.command('words');
  return { bh, listId: bh.idOf('Мої слова') };
}

describe('list', () => {
  it('/words without cards says how to add one, without buttons', async () => {
    const bh = createBotHarness();
    await bh.command('words');
    expect(bh.sent()).toEqual(['📚 Тут поки порожньо.\nНадішли слово у форматі:\n<code>der Hund, die Hunde --- собака</code>']);
    expect(bh.lastKeyboard()).toEqual([]);
  });

  it('[P5] /words lists the newest cards first, eight per page, with a stage dot per row and number buttons', async () => {
    const bh = createSeededHarness(twenty());
    // one card has progress: its dot differs
    bh.h.services.settings.setMode(USER_ID, 'foreign_to_native');
    bh.h.services.training.start(USER_ID, 'web');
    bh.h.services.training.answer(USER_ID, 'web', { questionId: 'q000000001', answer: 'слово1' });

    await bh.command('words');

    const rows = [20, 19, 18, 17, 16, 15, 14, 13].map((n, i) => `${i + 1}. ⚪️ das Wort${n} — слово${n}`);
    expect(bh.lastSent()).toBe(`📚 <b>Мої слова</b> · 20\n\n${rows.join('\n')}\n\nСторінка 1 з 3`);
    const ctx = stateOf(bh).list.ctx;
    expect(ctx).toMatch(/^[0-9a-f]{6}$/);
    expect(dataOf(bh.lastKeyboard())).toEqual([
      ['c:v:20', 'c:v:19', 'c:v:18', 'c:v:17'],
      ['c:v:16', 'c:v:15', 'c:v:14', 'c:v:13'],
      ['l:n', 'l:n', `l:p:${ctx}:8`],
      ['l:f'],
    ]);
    expect(bh.lastKeyboard()[2]?.map((button) => button.text)).toEqual([BTN.prev, '1/3', BTN.next]);

    // the last page holds the oldest cards; the answered one is "learning"
    await bh.press(`l:p:${ctx}:16`);
    expect(lastEdit(bh)?.payload.text).toBe(
      '📚 <b>Мої слова</b> · 20\n\n1. ⚪️ das Wort4 — слово4\n2. ⚪️ das Wort3 — слово3\n3. ⚪️ das Wort2 — слово2\n4. 🟡 das Wort1 — слово1\n\nСторінка 3 з 3',
    );
  });

  it('[P5] paging edits the list message in place; the bounds of the pager are inert', async () => {
    const { bh, listId } = await withList(twenty());
    const ctx = stateOf(bh).list.ctx;
    bh.clearCalls();

    await bh.press(`l:p:${ctx}:8`, { messageId: listId });

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload).toMatchObject({ chat_id: USER_ID, message_id: listId });
    expect(String(bh.calls[0]?.payload.text)).toContain('1. ⚪️ das Wort12 — слово12');
    expect(String(bh.calls[0]?.payload.text)).toContain('Сторінка 2 з 3');
    expect(dataOf(bh.lastKeyboard())[2]).toEqual([`l:p:${ctx}:0`, 'l:n', `l:p:${ctx}:16`]);
    expect(stateOf(bh).list).toEqual({ ctx, query: '', offset: 8 });

    await bh.press(`l:p:${ctx}:16`, { messageId: listId });
    expect(dataOf(bh.lastKeyboard())).toEqual([['c:v:4', 'c:v:3', 'c:v:2', 'c:v:1'], [`l:p:${ctx}:8`, 'l:n', 'l:n'], ['l:f']]);
    expect(bh.lastKeyboard()[1]?.[1]?.text).toBe('3/3');

    // the page indicator does nothing but answer
    bh.clearCalls();
    await bh.press('l:n', { messageId: listId });
    expect(bh.calls).toEqual([{ method: 'answerCallbackQuery', payload: { callback_query_id: `cb-${bh.updates.length}` } }]);
  });

  it('a page button of an older list message gets a toast and changes nothing', async () => {
    const { bh, listId } = await withList(twenty());
    const oldCtx = stateOf(bh).list.ctx;
    await bh.command('words');
    expect(stateOf(bh).list.ctx).not.toBe(oldCtx);
    bh.clearCalls();

    await bh.press(`l:p:${oldCtx}:8`, { messageId: listId });

    expect(bh.calls).toEqual([{ method: 'answerCallbackQuery', payload: { callback_query_id: `cb-${bh.updates.length}`, text: M.listStale } }]);
    expect(stateOf(bh).list.offset).toBe(0);
  });

  it('a page that disappeared becomes the last page', async () => {
    const { bh, listId } = await withList(twenty());
    const ctx = stateOf(bh).list.ctx;
    await bh.press(`l:p:${ctx}:16`, { messageId: listId });
    for (const id of [1, 2, 3, 4]) bh.h.services.cards.remove(USER_ID, id);
    bh.clearCalls();

    await bh.press('l:b', { messageId: listId });

    expect(String(lastEdit(bh)?.payload.text)).toContain('Сторінка 2 з 2');
    expect(stateOf(bh).list.offset).toBe(8);
  });

  it('the list button opens the list as a NEW message', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('start');
    bh.clearCalls();
    await bh.press('l:o');
    expect(bh.calls.map((call) => call.method)).toEqual(['sendMessage', 'answerCallbackQuery']);
    expect(bh.lastSent()).toBe('📚 <b>Мої слова</b> · 1\n\n1. ⚪️ der Hund — собака');
    expect(dataOf(bh.lastKeyboard())).toEqual([['c:v:1'], ['l:f']]);
  });
});

describe('search', () => {
  const CARDS = ['der Hund --- собака', 'die Katze --- кішка', 'das Mädchen --- дівчина', 'schön --- гарний'];

  it('[P6] /find <text> opens a list of the matches, with the way back to all words', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find', 'hund');
    expect(bh.sent()).toEqual(['🔎 «hund» · знайдено: 1\n\n1. ⚪️ der Hund — собака']);
    expect(bh.lastKeyboard()).toEqual([
      [{ text: '1', callback_data: 'c:v:1' }],
      [
        { text: BTN.search, callback_data: 'l:f' },
        { text: BTN.allWords, callback_data: 'l:a' },
      ],
    ]);
    expect(stateOf(bh).list).toMatchObject({ query: 'hund', offset: 0 });
  });

  it('[P6] search matches either side, ignores case, and finds umlauts typed without a German keyboard', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find', 'КІШ');
    expect(bh.lastSent()).toContain('1. ⚪️ die Katze — кішка');
    await bh.command('find', 'madchen');
    expect(bh.lastSent()).toContain('1. ⚪️ das Mädchen — дівчина');
    await bh.command('find', 'schoen');
    expect(bh.lastSent()).toContain('1. ⚪️ schön — гарний');
  });

  it('[P6] /find without text asks for the query; the next text is searched for', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find');
    expect(bh.sent()).toEqual([M.searchPrompt]);
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.cancel, callback_data: 'p:d' }]]);
    const promptId = stateOf(bh).pending?.messageId;
    bh.clearCalls();

    await bh.text('katze');

    expect(bh.calls.map((call) => call.method)).toEqual(['deleteMessage', 'sendMessage']);
    expect(bh.calls[0]?.payload).toEqual({ chat_id: USER_ID, message_id: promptId });
    expect(bh.lastSent()).toBe('🔎 «katze» · знайдено: 1\n\n1. ⚪️ die Katze — кішка');
    expect(stateOf(bh).pending).toBeNull();
  });

  it('[P6] the search button of the list asks in place; the result is a new message with a fresh view', async () => {
    const { bh, listId } = await withList(CARDS);
    const ctxBefore = stateOf(bh).list.ctx;
    await bh.press('l:f', { messageId: listId });
    expect(lastEdit(bh)?.payload).toMatchObject({ message_id: listId, text: M.searchPrompt });
    bh.clearCalls();

    await bh.text('собака');

    expect(bh.calls.map((call) => call.method)).toEqual(['deleteMessage', 'sendMessage']);
    expect(bh.calls[0]?.payload.message_id).toBe(listId);
    expect(bh.lastSent()).toBe('🔎 «собака» · знайдено: 1\n\n1. ⚪️ der Hund — собака');
    expect(stateOf(bh).list.ctx).not.toBe(ctxBefore);
  });

  it('no results: the note and both ways out', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find', 'xyz');
    expect(bh.sent()).toEqual(['🔎 «xyz» — нічого не знайшов.']);
    expect(dataOf(bh.lastKeyboard())).toEqual([['l:a', 'l:f']]);
  });

  it('"all words" drops the search in place with a fresh view', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find', 'hund');
    const searchCtx = stateOf(bh).list.ctx;
    const listId = bh.idOf('знайдено');
    bh.clearCalls();

    await bh.press('l:a', { messageId: listId });

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload).toMatchObject({ message_id: listId });
    expect(String(bh.calls[0]?.payload.text)).toContain('📚 <b>Мої слова</b> · 4');
    expect(stateOf(bh).list).toMatchObject({ query: '', offset: 0 });
    expect(stateOf(bh).list.ctx).not.toBe(searchCtx);
    expect(dataOf(bh.lastKeyboard()).at(-1)).toEqual(['l:f']);
  });

  it('a query with HTML characters is escaped', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('find', '<b>hund</b> & co');
    expect(bh.lastSent()).toBe('🔎 «&lt;b&gt;hund&lt;/b&gt; &amp; co» — нічого не знайшов.');
  });

  it('paging keeps the query', async () => {
    const bh = createSeededHarness(twenty());
    await bh.command('find', 'wort');
    const ctx = stateOf(bh).list.ctx;
    await bh.press(`l:p:${ctx}:8`);
    expect(String(lastEdit(bh)?.payload.text)).toContain('🔎 «wort» · знайдено: 20');
    expect(String(lastEdit(bh)?.payload.text)).toContain('Сторінка 2 з 3');
    expect(dataOf(bh.lastKeyboard()).at(-1)).toEqual(['l:f', 'l:a']);
  });
});

describe('card view', () => {
  it('[P7] a number button shows the card: both sides, the level per direction and the date', async () => {
    const bh = createSeededHarness(['der Hund --- собака', 'die Katze --- кішка'], { mode: 'foreign_to_native' });
    bh.h.services.training.start(USER_ID, 'web');
    bh.h.services.training.answer(USER_ID, 'web', { questionId: 'q000000001', answer: 'собака' });
    await bh.command('words');
    const listId = bh.idOf('Мої слова');
    bh.clearCalls();

    await bh.press('c:v:1', { messageId: listId });

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload).toMatchObject({
      message_id: listId,
      text: '🗂 <b>der Hund</b>\nсобака\n\n🇩🇪 → 🇺🇦: рівень 1/5 · 🇺🇦 → 🇩🇪: ще не було\nДодано 15.11.2023',
    });
    expect(bh.lastKeyboard()).toEqual([
      [
        { text: BTN.editForeign, callback_data: 'c:f:1' },
        { text: BTN.editNative, callback_data: 'c:n:1' },
      ],
      [{ text: BTN.remove, callback_data: 'c:d:1' }],
      [{ text: BTN.backToList, callback_data: 'l:b' }],
    ]);
  });

  it('"back to the list" returns to the page the user came from', async () => {
    const { bh, listId } = await withList(twenty());
    const ctx = stateOf(bh).list.ctx;
    await bh.press(`l:p:${ctx}:8`, { messageId: listId });
    await bh.press('c:v:12', { messageId: listId });
    await bh.press('l:b', { messageId: listId });
    expect(String(lastEdit(bh)?.payload.text)).toContain('Сторінка 2 з 3');
    expect(dataOf(bh.lastKeyboard())[2]).toEqual([`l:p:${ctx}:0`, 'l:n', `l:p:${ctx}:16`]);
  });

  it('"back to the list" for a user who never opened one shows a fresh list', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.press('l:b', { messageId: 900 });
    expect(String(lastEdit(bh)?.payload.text)).toBe('📚 <b>Мої слова</b> · 1\n\n1. ⚪️ der Hund — собака');
    expect(stateOf(bh).list.ctx).toMatch(/^[0-9a-f]{6}$/);
  });
});

describe('edit', () => {
  it('[P8] editing the foreign side: the prompt, then the confirmation with the old text and the card view; the list reflects it', async () => {
    const { bh, listId } = await withList(['der Hund --- собака', 'die Katze --- кішка']);
    await bh.press('c:v:1', { messageId: listId });
    await bh.press('c:f:1', { messageId: listId });
    expect(lastEdit(bh)?.payload.text).toBe('✏️ Надішли новий текст для слова.\nЗараз: <b>der Hund</b>\n\nЩоб скасувати — /cancel');
    bh.clearCalls();

    await bh.text('  der   Köter ');

    expect(bh.calls.map((call) => call.method)).toEqual(['deleteMessage', 'sendMessage']);
    expect(bh.calls[0]?.payload.message_id).toBe(listId);
    expect(bh.lastSent()).toBe(
      '✅ Збережено. Було: <s>der Hund</s>\n\n🗂 <b>der Köter</b>\nсобака\n\n🇩🇪 → 🇺🇦: ще не було · 🇺🇦 → 🇩🇪: ще не було\nДодано 15.11.2023',
    );
    expect(dataOf(bh.lastKeyboard())).toEqual([['c:f:1', 'c:n:1'], ['c:d:1'], ['l:b']]);
    expect(card(bh, 1)).toMatchObject({ foreign: 'der Köter', native: 'собака' });
    expect(stateOf(bh).pending).toBeNull();

    await bh.press('l:b');
    expect(String(lastEdit(bh)?.payload.text)).toContain('2. ⚪️ der Köter — собака');
  });

  it('[P9] editing the native side', async () => {
    const { bh, listId } = await withList(['der Hund --- собака']);
    await bh.press('c:v:1', { messageId: listId });
    await bh.press('c:n:1', { messageId: listId });
    expect(lastEdit(bh)?.payload.text).toBe('✏️ Надішли новий текст для перекладу.\nЗараз: <b>собака</b>\n\nЩоб скасувати — /cancel');
    expect(stateOf(bh).pending).toMatchObject({ kind: 'edit_native', cardId: 1 });

    await bh.text('пес');

    expect(bh.lastSent()).toContain('✅ Збережено. Було: <s>собака</s>\n\n🗂 <b>der Hund</b>\nпес');
    expect(card(bh, 1)).toMatchObject({ foreign: 'der Hund', native: 'пес' });
  });

  it('editing keeps the progress of the card', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    bh.h.services.training.start(USER_ID, 'web');
    bh.h.services.training.answer(USER_ID, 'web', { questionId: 'q000000001', answer: 'собака' });
    await bh.command('words');
    await bh.press('c:v:1');
    await bh.press('c:n:1');
    await bh.text('пес');
    expect(card(bh, 1).progress.foreign_to_native).toMatchObject({ box: 1, seen: 1 });
  });

  it('an unchanged text is saved without the "was" note', async () => {
    const { bh, listId } = await withList(['der Hund --- собака']);
    await bh.press('c:f:1', { messageId: listId });
    await bh.text('der Hund');
    expect(bh.lastSent()).toBe('✅ Збережено.\n\n🗂 <b>der Hund</b>\nсобака\n\n🇩🇪 → 🇺🇦: ще не було · 🇺🇦 → 🇩🇪: ще не було\nДодано 15.11.2023');
    expect(stateOf(bh).pending).toBeNull();
  });

  it.each([
    ['an empty text', '?!', M.editEmpty],
    ['a text that is too long', 'a'.repeat(301), M.editTooLong],
    ['a text with a separator', 'der Hund --- пес', M.editHasSeparator],
    ['a text that would duplicate another card', 'die Katze', M.editDuplicate],
  ])('%s is refused and the pending step stays', async (_name, input, reply) => {
    const { bh, listId } = await withList(['der Hund --- собака', 'die Katze --- собака']);
    await bh.press('c:f:1', { messageId: listId });
    bh.clearCalls();

    await bh.text(input);

    expect(bh.sent()).toEqual([reply]);
    expect(bh.api.callsOf('deleteMessage')).toEqual([]);
    expect(card(bh, 1)).toMatchObject({ foreign: 'der Hund', native: 'собака' });
    expect(stateOf(bh).pending).toMatchObject({ kind: 'edit_foreign', cardId: 1, messageId: listId });
    expect(bh.h.services.cards.list(USER_ID).total).toBe(2);

    // a valid text afterwards is saved
    await bh.text('der Köter');
    expect(card(bh, 1).foreign).toBe('der Köter');
  });

  it('the cancel button of an in-place prompt returns to the card view', async () => {
    const { bh, listId } = await withList(['der Hund --- собака']);
    await bh.press('c:v:1', { messageId: listId });
    await bh.press('c:f:1', { messageId: listId });
    bh.clearCalls();

    await bh.press('p:x:1', { messageId: listId });

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload).toMatchObject({ message_id: listId, text: M.cardView(card(bh, 1), bh.h.services.users.get(USER_ID)) });
    expect(dataOf(bh.lastKeyboard())).toEqual([['c:f:1', 'c:n:1'], ['c:d:1'], ['l:b']]);
    expect(stateOf(bh).pending).toBeNull();
    // the next text is not the new text of the card
    await bh.text('der Köter');
    expect(card(bh, 1).foreign).toBe('der Hund');
  });

  it('the card is deleted while its edit is pending: the text is not saved anywhere', async () => {
    const { bh, listId } = await withList(['der Hund --- собака']);
    await bh.press('c:f:1', { messageId: listId });
    bh.h.services.cards.remove(USER_ID, 1);
    bh.clearCalls();

    await bh.text('der Köter');

    expect(bh.calls.map((call) => call.method)).toEqual(['deleteMessage', 'sendMessage']);
    expect(bh.sent()).toEqual([M.cardGone]);
    expect(stateOf(bh).pending).toBeNull();

    // and the cancel button of such a prompt leads to the list
    await bh.press('p:x:1', { messageId: listId });
    expect(String(lastEdit(bh)?.payload.text)).toContain('Тут поки порожньо');
  });
});

describe('delete', () => {
  it('[P10] delete asks for confirmation, then deletes and offers the way back', async () => {
    const { bh, listId } = await withList(['der Hund --- собака', 'die Katze --- кішка']);
    await bh.press('c:v:1', { messageId: listId });
    bh.clearCalls();

    await bh.press('c:d:1', { messageId: listId });

    expect(bh.calls[0]?.payload).toMatchObject({
      message_id: listId,
      text: '🗑 Видалити цю картку?\n\n<b>der Hund</b> — собака\n\nПрогрес теж зникне.',
    });
    expect(bh.lastKeyboard()).toEqual([
      [
        { text: BTN.confirmDelete, callback_data: 'c:y:1' },
        { text: BTN.keep, callback_data: 'c:v:1' },
      ],
    ]);
    expect(bh.h.services.cards.list(USER_ID).total).toBe(2);

    await bh.press('c:y:1', { messageId: listId });

    expect(lastEdit(bh)?.payload).toMatchObject({ message_id: listId, text: '🗑 Видалено: <b>der Hund</b> — собака' });
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.backToList, callback_data: 'l:b' }]]);
    expect(bh.h.services.cards.list(USER_ID).items.map((c) => c.id)).toEqual([2]);

    await bh.press('l:b', { messageId: listId });
    expect(lastEdit(bh)?.payload.text).toBe('📚 <b>Мої слова</b> · 1\n\n1. ⚪️ die Katze — кішка');
  });

  it('"no, keep it" returns to the card view and deletes nothing', async () => {
    const { bh, listId } = await withList(['der Hund --- собака']);
    await bh.press('c:d:1', { messageId: listId });
    await bh.press('c:v:1', { messageId: listId });
    expect(String(lastEdit(bh)?.payload.text)).toContain('🗂 <b>der Hund</b>');
    expect(bh.h.services.cards.list(USER_ID).total).toBe(1);
  });

  it.each(['c:v:1', 'c:f:1', 'c:n:1', 'c:d:1', 'c:y:1'])('%s for a card that no longer exists: a toast, and the message becomes the list', async (data) => {
    const { bh, listId } = await withList(['der Hund --- собака', 'die Katze --- кішка']);
    bh.h.services.cards.remove(USER_ID, 1);
    bh.clearCalls();

    await bh.press(data, { messageId: listId });

    expect(bh.calls.map((call) => call.method)).toEqual(['editMessageText', 'answerCallbackQuery']);
    expect(bh.calls[0]?.payload).toMatchObject({ message_id: listId, text: '📚 <b>Мої слова</b> · 1\n\n1. ⚪️ die Katze — кішка' });
    expect(lastAnswer(bh)).toEqual({ callback_query_id: `cb-${bh.updates.length}`, text: M.cardGone });
    expect(stateOf(bh).pending).toBeNull();
  });
});

describe('IDOR', () => {
  it.each(['c:v:1', 'c:f:1', 'c:n:1', 'c:d:1', 'c:y:1'])("user B pressing %s with A's card id gets \"card gone\"; A's card is untouched", async (data) => {
    const bh = createSeededHarness(['der Hund --- собака']);
    seedUser(bh.h, 8);
    seedCards(bh.h, 8, ['das Haus --- дім']);
    expect(card(bh, 2, 8).foreign).toBe('das Haus');

    await bh.press(data, { userId: 8, messageId: 900 });

    expect(lastAnswer(bh)).toMatchObject({ text: M.cardGone });
    // B sees B's own list, never A's card
    expect(lastEdit(bh)?.payload).toMatchObject({ chat_id: 8, text: '📚 <b>Мої слова</b> · 1\n\n1. ⚪️ das Haus — дім' });
    expect(card(bh, 1)).toMatchObject({ foreign: 'der Hund', native: 'собака' });
    expect(bh.h.services.cards.list(USER_ID).total).toBe(1);
    expect(stateOf(bh, 8).pending).toBeNull();
  });

  it("a pending edit that points at A's card cannot change it", async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    seedUser(bh.h, 8);
    bh.h.services.botState.setPending(8, { kind: 'edit_foreign', cardId: 1, messageId: null });

    await bh.text('gestohlen', { userId: 8 });

    expect(bh.sent()).toEqual([M.cardGone]);
    expect(card(bh, 1).foreign).toBe('der Hund');
  });
});
