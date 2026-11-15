// Adding cards, the add report and undo (spec 9.8 "Add", "Undo"; parity rows 1-4).
import { ADD_ERROR_COPY, ADD_REPORT_COPY, UNDO_WINDOW_MS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { BTN, M } from '../../src/bot/messages';
import { USER_ID, createBotHarness, createSeededHarness, dataOf, stateOf } from './support';

const total = (bh: ReturnType<typeof createBotHarness>, userId = USER_ID): number => bh.h.services.cards.list(userId).total;
const SPLIT_WARNING = '<i>Telegram ділить довгі повідомлення на частини — перевір останню картку цього списку й першу наступного.</i>';

describe('add', () => {
  it('[P1] one line adds one card; the report offers undo and training', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака');
    expect(bh.sent()).toEqual(['➕ Додав: <b>der Hund</b> — собака']);
    expect(bh.lastKeyboard()).toEqual([
      [
        { text: BTN.undo, callback_data: 'a:u:1' },
        { text: BTN.train, callback_data: 't:go' },
      ],
    ]);
    expect(bh.h.services.cards.list(USER_ID).items).toMatchObject([{ foreign: 'der Hund', native: 'собака', stage: 'new' }]);
  });

  it('the sides are swapped when the Ukrainian side comes first', async () => {
    const bh = createBotHarness();
    await bh.text('собака --- der Hund');
    expect(bh.sent()).toEqual(['➕ Додав: <b>der Hund</b> — собака']);
  });

  it('[P2] several lines in one message add several cards in one batch', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака\ndie Katze --- кішка\n\ndas Haus --- дім');
    expect(bh.sent()).toEqual(['➕ Додано: 3\n• <b>der Hund</b> — собака\n• <b>die Katze</b> — кішка\n• <b>das Haus</b> — дім']);
    expect(total(bh)).toBe(3);
    expect(dataOf(bh.lastKeyboard())).toEqual([['a:u:1', 't:go']]);
    expect(bh.h.services.cards.getLastAdd(USER_ID)).toMatchObject({ batchId: 1, count: 3 });
  });

  it('[P3] the report lists added pairs, duplicate lines and problem lines with their line numbers, and the four-hyphen tip', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.text(['die Katze <b> --- кішка & кіт', 'der Hund --- собака', 'das Haus --- дім', 'Hund собака', 'a --- b --- c'].join('\n'));
    expect(bh.lastSent()).toBe(
      [
        '➕ Додано: 2',
        '• <b>die Katze &lt;b&gt;</b> — кішка &amp; кіт',
        '• <b>das Haus</b> — дім',
        '♻️ Уже є: 1',
        '• «der Hund --- собака»',
        '⚠️ Не розібрано: 2',
        '• рядок 4: «Hund собака» — немає роздільника ---',
        '• рядок 5: «a --- b --- c» — зайвий роздільник ---',
        `<i>${ADD_REPORT_COPY.separatorTip}</i>`,
      ].join('\n'),
    );
    expect(total(bh)).toBe(3);
  });

  it('no tip when every problem line had a separator', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака\na --- b --- c');
    expect(bh.lastSent()).not.toContain(ADD_REPORT_COPY.separatorTip);
    expect(bh.lastSent()).toContain('• рядок 2: «a --- b --- c» — зайвий роздільник ---');
  });

  it('a single duplicate line shows the existing card and offers no undo', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.text('Der  hund! --- Собака');
    expect(bh.sent()).toEqual(['♻️ Така картка вже є: <b>der Hund</b> — собака']);
    expect(dataOf(bh.lastKeyboard())).toEqual([['t:go']]);
    expect(total(bh)).toBe(1);
  });

  it.each([
    ['--- собака', 'одна з частин порожня', true],
    ['a --- b --- c', 'зайвий роздільник ---', true],
    [`${'a'.repeat(301)} --- довго`, 'задовгий текст (максимум 300 символів)', false],
  ])('a single bad line %j: the reason, and the format reminder only when it helps', async (line, reason, withFormat) => {
    const bh = createBotHarness();
    await bh.text(line);
    const format = 'Формат: <code>слово --- переклад</code>';
    expect(bh.lastSent()).toBe(`⚠️ Не вийшло додати: ${reason}.${withFormat ? `\n${format}` : ''}`);
    expect(total(bh)).toBe(0);
    expect(dataOf(bh.lastKeyboard())).toEqual([['t:go']]);
  });

  it('a message of 4000 characters was probably cut by the client: the report ends with the split warning', async () => {
    const bh = createBotHarness();
    const lines: string[] = [];
    for (let i = 1; lines.join('\n').length < 4000; i++) lines.push(`das Wort${i} --- слово${i}`);
    const text = lines.join('\n').slice(0, 4000);
    expect(text.length).toBe(4000);

    await bh.text(text);
    expect(bh.lastSent().endsWith(SPLIT_WARNING)).toBe(true);

    await bh.text('der Hund --- собака');
    expect(bh.lastSent()).not.toContain('Telegram ділить');
  });

  it('a text of 3999 characters carries no split warning', async () => {
    const bh = createBotHarness();
    const text = `der Hund --- ${'я'.repeat(200)}\n`.repeat(30).slice(0, 3999);
    expect(text.length).toBe(3999);
    await bh.text(text);
    expect(bh.lastSent()).not.toContain('Telegram ділить');
  });

  it('a numbered list is added without the numbers', async () => {
    const bh = createBotHarness();
    await bh.text('1. der Hund - собака\n2. die Katze - кішка');
    expect(bh.h.services.cards.list(USER_ID).items.map((card) => card.foreign)).toEqual(['die Katze', 'der Hund']);
    expect(bh.lastSent()).toBe('➕ Додано: 2\n• <b>der Hund</b> — собака\n• <b>die Katze</b> — кішка');
  });

  it('the report after an add in the middle of a training session has no train button', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();
    await bh.text('die Katze --- кішка');
    const report = bh.calls.find((call) => call.method === 'sendMessage');
    expect(report?.payload.reply_markup).toMatchObject({ inline_keyboard: [[{ text: BTN.undo, callback_data: 'a:u:2' }]] });

    // nothing added during a session: no keyboard at all
    bh.clearCalls();
    await bh.text('die Katze --- кішка');
    expect(bh.calls[0]?.payload.reply_markup).toBeUndefined();
  });
});

describe('undo', () => {
  it('[P4] the undo button removes exactly that batch and turns the report into the confirmation', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака\ndie Katze --- кішка');
    const reportId = bh.idOf('Додано: 2');
    bh.clearCalls();

    await bh.press('a:u:1', { messageId: reportId });

    expect(total(bh)).toBe(0);
    expect(bh.calls).toEqual([
      {
        method: 'editMessageText',
        payload: { chat_id: USER_ID, message_id: reportId, text: M.undoDone(2), parse_mode: 'HTML', link_preview_options: { is_disabled: true } },
      },
      { method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-2' } },
    ]);
    expect(M.undoDone(2)).toBe('↩️ Скасував додавання (2 картки).');
  });

  it('pressing undo again is answered with an alert and changes nothing', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака');
    await bh.press('a:u:1');
    await bh.text('die Katze --- кішка');
    bh.clearCalls();

    await bh.press('a:u:1', { messageId: 1001 });

    expect(bh.calls).toEqual([
      { method: 'editMessageReplyMarkup', payload: { chat_id: USER_ID, message_id: 1001 } },
      { method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-4', text: M.undoUnavailable, show_alert: true } },
    ]);
    expect(total(bh)).toBe(1);
  });

  it('two adds in a row: the undo button of the FIRST report still works', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака');
    const firstReport = bh.idOf('der Hund');
    await bh.text('die Katze --- кішка');
    bh.clearCalls();

    await bh.press('a:u:1', { messageId: firstReport });

    expect(bh.h.services.cards.list(USER_ID).items.map((card) => card.foreign)).toEqual(['die Katze']);
    expect(bh.calls[0]).toMatchObject({ method: 'editMessageText', payload: { message_id: firstReport, text: M.undoDone(1) } });
    // the second batch is still undoable
    await bh.press('a:u:2');
    expect(total(bh)).toBe(0);
  });

  it('the undo button stops working after 15 minutes', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака');
    bh.h.clock.advance(UNDO_WINDOW_MS + 1);
    bh.clearCalls();
    await bh.press('a:u:1');
    expect(bh.calls.at(-1)?.payload).toMatchObject({ text: M.undoUnavailable, show_alert: true });
    expect(total(bh)).toBe(1);
  });

  it('[P4] /undo removes the latest batch; a second /undo has nothing to undo', async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака');
    await bh.text('die Katze --- кішка\ndas Haus --- дім');
    bh.clearCalls();

    await bh.command('undo');
    expect(bh.sent()).toEqual([M.undoDone(2)]);
    expect(bh.h.services.cards.list(USER_ID).items.map((card) => card.foreign)).toEqual(['der Hund']);

    // /undo addresses the latest batch only: it is undone now, the older one is not offered
    await bh.command('undo');
    expect(bh.lastSent()).toBe(M.undoNothing);
    expect(total(bh)).toBe(1);
  });

  it('/undo without any add, and after the window has passed', async () => {
    const bh = createBotHarness();
    await bh.command('undo');
    expect(bh.sent()).toEqual([M.undoNothing]);

    await bh.text('der Hund --- собака');
    bh.h.clock.advance(UNDO_WINDOW_MS + 1);
    await bh.command('undo');
    expect(bh.lastSent()).toBe(M.undoNothing);
    expect(total(bh)).toBe(1);
  });

  it("IDOR: another user's undo button gets the alert and the cards stay", async () => {
    const bh = createBotHarness();
    await bh.text('der Hund --- собака', { userId: 7 });
    bh.clearCalls();

    await bh.press('a:u:1', { userId: 8 });

    expect(bh.calls.at(-1)?.payload).toMatchObject({ text: M.undoUnavailable, show_alert: true });
    expect(total(bh, 7)).toBe(1);
    expect(stateOf(bh, 8).pending).toBeNull();
  });
});

describe('the plural rule', () => {
  it('a noun without its plural is refused with the format; with the plural, (Sg.) or (Pl.) it is added', async () => {
    const bh = createBotHarness({ pluralRequired: true });
    await bh.text('der Hund --- собака');
    expect(bh.sent()).toEqual([`⚠️ Не вийшло додати: ${ADD_ERROR_COPY.plural_missing}.\nПриклад: <code>der Hund, die Hunde --- собака</code>`]);
    expect(total(bh)).toBe(0);

    bh.clearCalls();
    await bh.text('der Hund, die Hunde --- собака\ndie Musik (Sg.) --- музика\ndie Eltern (Pl.) --- батьки\nlaufen --- бігти');
    expect(bh.h.services.cards.list(USER_ID).items.map((c) => c.foreign).sort()).toEqual(['der Hund, die Hunde', 'die Eltern (Pl.)', 'die Musik (Sg.)', 'laufen']);
  });

  it('an edit of the German side to a bare noun is refused', async () => {
    const bh = createBotHarness({ pluralRequired: true });
    await bh.text('der Hund, die Hunde --- собака');
    expect(() => bh.h.services.cards.update(USER_ID, 1, { foreign: 'der Köter' })).toThrow(/plural_missing/);
    expect(bh.h.services.cards.update(USER_ID, 1, { foreign: 'der Köter, die Köter' }).foreign).toBe('der Köter, die Köter');
    expect(M.editPluralMissing).toContain('der Hund, die Hunde');
  });
});
