// Record mode (режим запису): /record, the card input while it is on, the Stop button, /stop, expiry, pending input.
import { RECORD_TTL_MS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { BTN, M } from '../../src/bot/messages';
import { USER_ID, answersOf, createBotHarness, createSeededHarness, dataOf, sessionOf, stateOf } from './support';
import type { BotHarness } from './support';

const HOUR = 3_600_000;
const total = (bh: BotHarness): number => bh.h.services.cards.list(USER_ID).total;
const STOP = [['r:s']];

/** Starts the mode and returns the id of its prompt message. */
async function recording(bh: BotHarness): Promise<number> {
  await bh.command('record');
  return bh.idOf('Режим запису');
}

describe('record mode', () => {
  it('/record shows the prompt with the Stop button only, and turns the mode on', async () => {
    const bh = createBotHarness();
    await bh.command('record');
    expect(bh.sent()).toEqual([M.recordStart]);
    expect(bh.lastSent()).toContain('<code>scowled - нахмурився</code>');
    expect(dataOf(bh.lastKeyboard())).toEqual(STOP);
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.stop, callback_data: 'r:s' }]]);
    expect(stateOf(bh).recording).toBe(true);
  });

  it('/remember is a hidden alias of /record', async () => {
    const bh = createBotHarness();
    await bh.command('remember');
    expect(bh.sent()).toEqual([M.recordStart]);
    expect(stateOf(bh).recording).toBe(true);
  });

  it('one card line: "✅ Записав!" with Stop, and the card is added through the normal add path', async () => {
    const bh = createBotHarness();
    await recording(bh);
    await bh.text('scowled - нахмурився');
    expect(bh.lastSent()).toBe('✅ Записав!');
    expect(dataOf(bh.lastKeyboard())).toEqual(STOP);
    expect(bh.h.services.cards.list(USER_ID).items).toMatchObject([{ foreign: 'scowled', native: 'нахмурився' }]);
  });

  it('two card lines in one message: "✅ Записав: 2"', async () => {
    const bh = createBotHarness();
    await recording(bh);
    await bh.text('scowled - нахмурився\nglare --- гнівно дивитися');
    expect(bh.lastSent()).toBe('✅ Записав: 2');
    expect(total(bh)).toBe(2);
    expect(dataOf(bh.lastKeyboard())).toEqual(STOP);
  });

  it('a message with a duplicate: the add report, with undo for what was added and Stop', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await recording(bh);
    await bh.text('der Hund --- собака\ndas Haus --- дім');
    expect(bh.lastSent()).toBe(['➕ Додано: 1', '• <b>das Haus</b> — дім', '♻️ Уже є: 1', '• «der Hund --- собака»'].join('\n'));
    expect(dataOf(bh.lastKeyboard())).toEqual([[`a:u:${bh.h.services.cards.getLastAdd(USER_ID)?.batchId}`], ['r:s']]);
    expect(total(bh)).toBe(2);
  });

  it('a message with a problem line: the report keeps its line numbers and offers Stop', async () => {
    const bh = createBotHarness();
    await recording(bh);
    await bh.text('der Hund --- собака\nHund собака');
    expect(bh.lastSent()).toContain('• рядок 2: «Hund собака» — немає роздільника ---');
    expect(dataOf(bh.lastKeyboard()).at(-1)).toEqual(['r:s']);
  });

  it('a text without a card line gets the format hint and is never graded or answered', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await recording(bh);
    await bh.text('собака');
    expect(bh.lastSent()).toBe(M.recordHint);
    expect(bh.lastSent()).toBe('Не бачу «слово - переклад». Приклад: <code>scowled - нахмурився</code>');
    expect(dataOf(bh.lastKeyboard())).toEqual(STOP);
    expect(answersOf(bh)).toBe(0);
    expect(total(bh)).toBe(1);
  });

  it('a text in the mode is not graded, even when a training question was asked before /record', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await bh.command('train');
    await recording(bh);
    expect(sessionOf(bh).status).toBe('idle');
    await bh.text('собака');
    expect(answersOf(bh)).toBe(0);
    expect(bh.lastSent()).toBe(M.recordHint);
  });

  it('the Stop button: the summary with the count, the pressed message loses its keyboard, the mode is off', async () => {
    const bh = createBotHarness();
    const promptId = await recording(bh);
    await bh.text('scowled - нахмурився');
    await bh.text('glare --- гнівно дивитися\nwrong line');
    bh.clearCalls();

    await bh.press('r:s', { messageId: promptId });

    expect(bh.lastSent()).toBe('⏹ Запис зупинено. Записано: 2');
    expect(bh.api.keyboards.get(promptId)).toEqual([]);
    expect(bh.api.callsOf('answerCallbackQuery')).toHaveLength(1);
    expect(bh.api.callsOf('answerCallbackQuery')[0]?.payload).not.toHaveProperty('text');
    expect(stateOf(bh).recording).toBe(false);
  });

  it('after the Stop button a card line is the normal add again, not a record reply', async () => {
    const bh = createBotHarness();
    const promptId = await recording(bh);
    await bh.press('r:s', { messageId: promptId });
    await bh.text('scowled - нахмурився');
    expect(bh.lastSent()).toMatch(/^➕ Додав:/);
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.undo, callback_data: expect.stringMatching(/^a:u:/) }, { text: BTN.train, callback_data: 't:go' }]]);
  });

  it('a Stop button of an older record message stops the current mode', async () => {
    const bh = createBotHarness();
    const first = await recording(bh);
    await bh.command('record');
    await bh.text('scowled - нахмурився');
    await bh.press('r:s', { messageId: first });
    expect(bh.lastSent()).toBe('⏹ Запис зупинено. Записано: 1');
    expect(stateOf(bh).recording).toBe(false);
  });

  it('pressing Stop when the mode is not on: a toast, and the Stop button is removed from the pressed message', async () => {
    const bh = createBotHarness();
    const promptId = await recording(bh);
    await bh.press('r:s', { messageId: promptId });
    bh.clearCalls();
    await bh.press('r:s', { messageId: promptId });
    expect(bh.api.callsOf('answerCallbackQuery')[0]?.payload).toMatchObject({ text: 'Запис уже зупинено' });
    expect(bh.api.keyboards.get(promptId)).toEqual([]);
    expect(bh.sent()).toEqual([]);
  });

  it('/stop ends the mode with the summary; the count is what was added since /record', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await recording(bh);
    await bh.text('scowled - нахмурився');
    await bh.command('stop');
    expect(bh.lastSent()).toBe('⏹ Запис зупинено. Записано: 1');
    expect(stateOf(bh).recording).toBe(false);
    await bh.command('stop');
    expect(bh.lastSent()).toBe('Зараз тренування не йде. Почати — /train');
  });

  it('/cancel ends the mode with the same summary', async () => {
    const bh = createBotHarness();
    await recording(bh);
    await bh.command('cancel');
    expect(bh.lastSent()).toBe('⏹ Запис зупинено. Записано: 0');
    expect(stateOf(bh).recording).toBe(false);
  });

  it('/record during a training session ends the session silently, then records', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();
    await recording(bh);
    expect(sessionOf(bh).status).toBe('idle');
    expect(bh.sent()).toEqual([M.recordStart]);
    expect(stateOf(bh).promptMessageId).toBeNull();
  });

  it.each([
    ['/train', (bh: BotHarness) => bh.command('train')],
    ['/modules', (bh: BotHarness) => bh.command('modules')],
  ])('%s ends the mode silently before its usual reply', async (_name, run) => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await recording(bh);
    bh.clearCalls();
    await run(bh);
    expect(bh.sent().some((text) => text.includes('Запис зупинено'))).toBe(false);
    expect(stateOf(bh).recording).toBe(false);
  });

  it('the train button ends the mode as /train does', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await recording(bh);
    await bh.press('t:go');
    expect(stateOf(bh).recording).toBe(false);
    expect(bh.lastSent()).toContain('🎯 Пиши переклад повідомленням.');
  });

  it('a training answer after /train is graded again, because the mode is off', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await recording(bh);
    await bh.command('train');
    await bh.text('собака');
    expect(answersOf(bh)).toBe(1);
  });

  it('after six hours without a recorded message the mode is off and text is routed as today', async () => {
    const bh = createBotHarness();
    await recording(bh);
    bh.h.clock.advance(RECORD_TTL_MS);
    expect(stateOf(bh).recording).toBe(false);
    await bh.text('scowled - нахмурився');
    expect(bh.lastSent()).toBe('➕ Додав: <b>scowled</b> — нахмурився');
    await bh.text('просто текст');
    expect(bh.lastSent()).toBe(M.hint);
  });

  it('every recorded message extends the expiry', async () => {
    const bh = createBotHarness();
    await recording(bh);
    bh.h.clock.advance(5 * HOUR);
    await bh.text('scowled - нахмурився');
    bh.h.clock.advance(5 * HOUR);
    expect(stateOf(bh).recording).toBe(true);
    await bh.text('просто текст');
    expect(bh.lastSent()).toBe(M.recordHint);
    bh.h.clock.advance(RECORD_TTL_MS - 1);
    expect(stateOf(bh).recording).toBe(true);
    bh.h.clock.advance(1);
    expect(stateOf(bh).recording).toBe(false);
  });

  it('a pending search still wins over the mode: the text is the query, nothing is added', async () => {
    const bh = createBotHarness();
    await recording(bh);
    await bh.command('find');
    expect(stateOf(bh).pending).toMatchObject({ kind: 'search_query' });
    await bh.text('Hund');
    expect(bh.lastSent()).toContain('🔎 «Hund»');
    expect(total(bh)).toBe(0);
    expect(stateOf(bh).recording).toBe(true);
  });
});
