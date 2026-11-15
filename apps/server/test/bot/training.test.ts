// Training in the chat (spec 9.4 training transitions, 9.8 "Train", "Answer", "Don't know", "Stop"; parity rows 11-15, 20-22).
import { FEEDBACK_COPY, TRAINING_IDLE_MS, queueLine } from '@words/core';
import { describe, expect, it } from 'vitest';
import { BTN, M } from '../../src/bot/messages';
import { USER_ID, answersOf, createSeededHarness, dataOf, messagesWithTrainingButtons, sessionOf, stateOf } from './support';

const TWO_CARDS = ['der Hund --- собака', 'die Katze --- кішка'];
const methods = (bh: ReturnType<typeof createSeededHarness>): string[] => bh.calls.map((call) => call.method);

describe('starting', () => {
  it('/train without cards explains how to add one and starts nothing', async () => {
    const bh = createSeededHarness([]);
    await bh.command('train');
    expect(bh.sent()).toEqual([M.trainNoCards]);
    expect(bh.lastKeyboard()).toEqual([]);
    expect(sessionOf(bh).status).toBe('idle');
    expect(stateOf(bh).promptQuestionId).toBeNull();
  });

  it('[P11] [P22] /train sends the intro with what waits and the first question, in one message with the training buttons', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');

    const counts = { total: 2, due: 0, fresh: 2 };
    expect(bh.sent()).toEqual([`🎯 Пиши переклад повідомленням.\n${queueLine(counts)}\n\n🇩🇪 → 🇺🇦\n<b>der Hund</b>`]);
    expect(bh.lastSent()).toContain('На зараз: 2 нові запитання.');
    expect(bh.lastKeyboard()).toEqual([
      [
        { text: BTN.idk, callback_data: 't:i:q000000001' },
        { text: BTN.stop, callback_data: 't:s' },
      ],
    ]);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: 1001, promptQuestionId: 'q000000001', promptFirstMessageId: 1001 });
  });

  it('[P22] in the random mode every card is two questions, and reviews are counted apart from new questions', async () => {
    const bh = createSeededHarness(TWO_CARDS);
    await bh.command('train');
    expect(bh.lastSent()).toContain('На зараз: 4 нові запитання.');
    await bh.text('не знаю такого');
    await bh.command('stop');
    await bh.command('train');
    expect(bh.lastSent()).toContain('На зараз: 1 повторення і 3 нові запитання.');
  });

  it('[P11] /train during a session shows the current question again: same question, old buttons stripped', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();

    await bh.command('train');

    expect(methods(bh)).toEqual(['sendMessage', 'editMessageReplyMarkup']);
    expect(bh.lastSent()).toBe(`${M.trainIntro({ total: 2, due: 0, fresh: 2 })}\n\n🇩🇪 → 🇺🇦\n<b>der Hund</b>`);
    expect(bh.calls[1]?.payload).toEqual({ chat_id: USER_ID, message_id: 1001 });
    expect(stateOf(bh)).toMatchObject({ promptMessageId: 1003, promptQuestionId: 'q000000001', promptFirstMessageId: 1001 });
    expect(messagesWithTrainingButtons(bh)).toEqual([1003]);
  });

  it('[P11] the train button starts a session as /train does', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'native_to_foreign' });
    await bh.command('start');
    await bh.press('t:go');
    expect(bh.lastSent()).toBe(`${M.trainIntro({ total: 2, due: 0, fresh: 2 })}\n\n🇺🇦 → 🇩🇪\n<b>собака</b>`);
    expect(sessionOf(bh).status).toBe('asking');
    expect(bh.calls.at(-1)).toEqual({ method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-2' } });
  });

  it('[P11] a session left for four hours has ended: /train starts afresh with new counts and counters', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.text('собака');
    bh.h.clock.advance(TRAINING_IDLE_MS + 1);
    bh.clearCalls();

    await bh.command('train');

    expect(bh.lastSent()).toBe(`${M.trainIntro({ total: 2, due: 0, fresh: 1 })}\n\n🇩🇪 → 🇺🇦\n<b>die Katze</b>`);
    const session = sessionOf(bh);
    expect(session.status === 'asking' && session.session.answered).toBe(0);
    // the old prompt lost its buttons, the new one has them
    expect(bh.api.callsOf('editMessageReplyMarkup').map((call) => call.payload.message_id)).toEqual([1003]);
    expect(messagesWithTrainingButtons(bh)).toEqual([1005]);
  });
});

describe('answers', () => {
  it('[P12] [P15] a correct answer: verdict, canonical answer, level change and the next prompt in ONE message; the previous prompt loses its buttons', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();

    await bh.text('Собака!');

    expect(bh.calls).toEqual([
      {
        method: 'sendMessage',
        payload: {
          chat_id: USER_ID,
          text: '✅ <b>Правильно!</b> der Hund — <b>собака</b>\n<i>Рівень 0 → 1 з 5</i>\n\n🇩🇪 → 🇺🇦\n<b>die Katze</b>',
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: { inline_keyboard: [[{ text: BTN.idk, callback_data: 't:i:q000000002' }, { text: BTN.stop, callback_data: 't:s' }]] },
        },
      },
      { method: 'editMessageReplyMarkup', payload: { chat_id: USER_ID, message_id: 1001 } },
    ]);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: 1003, promptQuestionId: 'q000000002', promptFirstMessageId: 1003 });
    expect(answersOf(bh)).toBe(1);
  });

  it('[P15] an almost answer names the reason, the canonical answer and what was typed', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'native_to_foreign' });
    await bh.command('train');
    await bh.text('Hund');
    expect(bh.lastSent()).toBe(
      ['🟡 <b>Майже!</b> Не вистачає артикля — спитаю ще раз.', 'Правильно: <b>der Hund</b>', 'Твоя відповідь: Hund', '', '🇺🇦 → 🇩🇪', '<b>кішка</b>'].join('\n'),
    );
  });

  it.each([
    ['a missing article', 'Hund'],
    ['another article', 'das Hund'],
  ])('[P15] %s cannot be overruled: the next prompt has no «Мій переклад» button', async (_name, typed) => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'native_to_foreign' });
    await bh.command('train');
    await bh.text(typed);
    const markup = (bh.calls.findLast((c) => c.method === 'sendMessage')?.payload as { reply_markup: unknown }).reply_markup;
    expect(JSON.stringify(markup)).not.toContain('t:a:');
  });

  it('[P15] a wrong translation can still be overruled: the next prompt has the «Мій переклад» button', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.text('пес');
    const markup = (bh.calls.findLast((c) => c.method === 'sendMessage')?.payload as { reply_markup: unknown }).reply_markup;
    expect(JSON.stringify(markup)).toContain('t:a:');
  });

  it('[P15] a form of the expected verb is almost: the note names the entry to type, the canonical answer is the whole entry', async () => {
    const bh = createSeededHarness(['müssen --- мусити'], { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.text('мушу');
    expect(bh.lastSent()).toContain(
      [
        '🟡 <b>Майже!</b> Це форма дієслова. Напиши початкову форму: мусити.',
        'Правильно: <b>мусити</b>',
        'Твоя відповідь: мушу',
        '<i>Рівень 0 → 1 з 5</i>',
      ].join('\n'),
    );
    expect(answersOf(bh)).toBe(1);
  });

  it('[P15] a wrong answer shows the canonical answer; no level line when the level did not change', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.text('кіт');
    expect(bh.lastSent()).toBe(`❌ <b>Неправильно.</b>\n${FEEDBACK_COPY.expectedLabel} <b>собака</b>\n\n🇩🇪 → 🇺🇦\n<b>die Katze</b>`);
    expect(bh.lastSent()).not.toContain('Рівень');
  });

  it('[P15] a wrong article is named; a wrong answer on a learned level shows the fall', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'native_to_foreign' });
    await bh.command('train');
    await bh.text('der Hund');
    // tomorrow the card is due at level 1 (and the session of today has ended); a wrong article then resets it
    bh.h.clock.advance(21 * 3_600_000);
    await bh.command('train');
    expect(bh.lastSent()).toContain('На зараз: 1 повторення.');
    await bh.text('die Hund');
    expect(bh.lastSent()).toContain('❌ <b>Неправильно.</b> Інший артикль.\nПравильно: <b>der Hund</b>\n<i>Рівень 1 → 0 з 5</i>');
  });

  it('[P15] an answer that is another card of the user is wrong, and the reply shows that card', async () => {
    const bh = createSeededHarness(['lieben --- любити', 'leben --- жити'], { mode: 'native_to_foreign' });
    await bh.command('train');
    expect(bh.lastSent()).toContain('<b>любити</b>');

    await bh.text('leben');

    expect(bh.lastSent()).toBe(
      ['❌ <b>Неправильно.</b>', 'Правильно: <b>lieben</b>', `${FEEDBACK_COPY.confusedLabel} <b>leben</b> — жити`, '', '🇺🇦 → 🇩🇪', '<b>жити</b>'].join('\n'),
    );
  });

  it('[P15] other accepted translations (synonym cards) are listed', async () => {
    const bh = createSeededHarness(['das Auto --- машина', 'der Wagen --- машина'], { mode: 'native_to_foreign' });
    await bh.command('train');
    await bh.text('der Wagen');
    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b> машина — <b>das Auto</b>');
    expect(bh.lastSent()).toContain(`${FEEDBACK_COPY.alsoAcceptedLabel} der Wagen`);
  });

  it('[P21] ae/oe/ue/ss typed for ä/ö/ü/ß is correct and carries the spelling reminder', async () => {
    const bh = createSeededHarness(['schön --- гарний', 'die Straße --- вулиця'], { mode: 'native_to_foreign' });
    await bh.command('train');
    await bh.text('schoen');
    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b> гарний — <b>schön</b>\n<i>Зверни увагу на написання з ä, ö, ü, ß.</i>\n<i>Рівень 0 → 1 з 5</i>');
    await bh.text('die Strasse');
    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b> вулиця — <b>die Straße</b>\n<i>Зверни увагу на написання з ä, ö, ü, ß.</i>');
    // the bare letters are not accepted as correct: the reply teaches the way around a missing keyboard
    await bh.text('schon');
    expect(bh.lastSent()).toContain('ae, oe, ue, ss');
    expect(bh.lastSent()).not.toContain('✅');
  });

  it('[P20] the free-practice note is rendered exactly when the question starts free practice', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await bh.command('train');
    expect(bh.lastSent()).not.toContain(FEEDBACK_COPY.practiceNote);

    await bh.text('собака');
    let session = sessionOf(bh);
    expect(session.status === 'asking' && session.question.practiceStarted).toBe(true);
    expect(bh.lastSent()).toBe(
      `✅ <b>Правильно!</b> der Hund — <b>собака</b>\n<i>Рівень 0 → 1 з 5</i>\n\n✨ <i>${FEEDBACK_COPY.practiceNote}</i>\n\n🇩🇪 → 🇺🇦\n<b>der Hund</b>`,
    );

    await bh.text('собака');
    session = sessionOf(bh);
    expect(session.status === 'asking' && session.question.practiceStarted).toBe(false);
    expect(bh.lastSent()).toBe('✅ <b>Правильно!</b> der Hund — <b>собака</b>\n\n🇩🇪 → 🇺🇦\n<b>der Hund</b>');
  });

  it('user text is escaped in the reply', async () => {
    const bh = createSeededHarness(['<b>fett</b> & so --- жирний', 'die Katze --- кішка'], { mode: 'native_to_foreign' });
    await bh.command('train');
    await bh.text('<i>fett</i> & <so>');
    expect(bh.lastSent()).toContain('Правильно: <b>&lt;b&gt;fett&lt;/b&gt; &amp; so</b>');
    expect(bh.lastSent()).not.toContain('<i>fett</i>');
  });

  it('the echo of the typed answer is escaped and cut', async () => {
    const bh = createSeededHarness(['der Hund --- собака', 'die Katze --- кішка'], { mode: 'native_to_foreign' });
    await bh.command('train');
    await bh.text('<Hund>');
    expect(bh.lastSent()).toContain('🟡 <b>Майже!</b> Не вистачає артикля — спитаю ще раз.\nПравильно: <b>der Hund</b>\nТвоя відповідь: &lt;Hund&gt;');
  });

  it('after a restart an answer is still checked against the persisted question', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.restart();
    bh.clearCalls();

    await bh.text('собака');

    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b> der Hund — <b>собака</b>');
    expect(bh.lastSent()).toContain('<b>die Katze</b>');
    expect(bh.api.callsOf('editMessageReplyMarkup').map((call) => call.payload.message_id)).toEqual([1001]);
  });
});

describe("don't know", () => {
  it('[P13] the pressed message keeps its text and loses its buttons; ONE new message holds the answer and the next prompt', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();

    await bh.press('t:i:q000000001', { messageId: 1001 });

    expect(bh.calls).toEqual([
      { method: 'editMessageReplyMarkup', payload: { chat_id: USER_ID, message_id: 1001 } },
      {
        method: 'sendMessage',
        payload: {
          chat_id: USER_ID,
          text: '💡 <b>Ось відповідь:</b> der Hund — <b>собака</b>\n\n🇩🇪 → 🇺🇦\n<b>die Katze</b>',
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: { inline_keyboard: [[{ text: BTN.idk, callback_data: 't:i:q000000002' }, { text: BTN.stop, callback_data: 't:s' }]] },
        },
      },
      { method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-2' } },
    ]);
    expect(methods(bh)).not.toContain('editMessageText');
    // it counts as a wrong answer
    expect(bh.h.services.stats.get(USER_ID).allTime).toMatchObject({ answers: 1, wrong: 1 });
    expect(stateOf(bh)).toMatchObject({ promptMessageId: 1002, promptQuestionId: 'q000000002', promptFirstMessageId: 1002 });
    expect(messagesWithTrainingButtons(bh)).toEqual([1002]);
  });

  it('[P13] [P15] the reveal reply shows the fall of a learned card', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.text('собака');
    bh.h.clock.advance(21 * 3_600_000);
    await bh.command('train');
    await bh.press(`t:i:${stateOf(bh).promptQuestionId}`);
    expect(bh.lastSent()).toContain('💡 <b>Ось відповідь:</b> der Hund — <b>собака</b>\n<i>Рівень 1 → 0 з 5</i>');
  });

  it('a stale "don\'t know" button on an old message: a toast, that keyboard stripped, nothing recorded, no new prompt', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.text('собака');
    bh.clearCalls();

    // the button of the first prompt (its keyboard removal may have failed); q1 was answered by text
    await bh.press('t:i:q000000001', { messageId: 1001 });

    expect(bh.calls).toEqual([
      { method: 'editMessageReplyMarkup', payload: { chat_id: USER_ID, message_id: 1001 } },
      { method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-3', text: M.staleButton } },
    ]);
    expect(answersOf(bh)).toBe(1);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: 1003, promptQuestionId: 'q000000002' });
  });

  it('a stale button with an unknown question id on the live prompt: toast, then the current question again', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();

    await bh.press('t:i:qzzzzzzzzz', { messageId: 1001 });

    expect(methods(bh)).toEqual(['editMessageReplyMarkup', 'answerCallbackQuery', 'sendMessage']);
    expect(bh.calls[1]?.payload).toMatchObject({ text: M.staleButton });
    expect(bh.lastSent()).toBe('🇩🇪 → 🇺🇦\n<b>der Hund</b>');
    expect(answersOf(bh)).toBe(0);
    expect(stateOf(bh)).toMatchObject({ promptMessageId: 1002, promptQuestionId: 'q000000001', promptFirstMessageId: 1001 });
    expect(messagesWithTrainingButtons(bh)).toEqual([1002]);
  });

  it('"don\'t know" without a session: toast, keyboard stripped, nothing sent', async () => {
    const bh = createSeededHarness(TWO_CARDS);
    await bh.press('t:i:q000000001', { messageId: 900 });
    expect(bh.calls).toEqual([
      { method: 'editMessageReplyMarkup', payload: { chat_id: USER_ID, message_id: 900 } },
      { method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-1', text: M.staleButton } },
    ]);
  });
});

describe('stop', () => {
  it('[P14] /stop ends the session with the summary; the prompt loses its buttons', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.text('собака');
    await bh.text('пес');
    bh.clearCalls();

    await bh.command('stop');

    expect(methods(bh)).toEqual(['editMessageReplyMarkup', 'sendMessage']);
    expect(bh.calls[0]?.payload).toEqual({ chat_id: USER_ID, message_id: 1005 });
    expect(bh.lastSent()).toBe('⏹ Тренування зупинено.\n2 відповіді: ✅ 1 · 🟡 0 · ❌ 1');
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.trainAgain, callback_data: 't:go' }]]);
    expect(sessionOf(bh).status).toBe('idle');
    expect(stateOf(bh)).toMatchObject({ promptMessageId: null, promptQuestionId: null, promptFirstMessageId: null });
    expect(messagesWithTrainingButtons(bh)).toEqual([]);
  });

  it('[P14] the stop button does the same; a session without answers has a short summary', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();

    await bh.press('t:s', { messageId: 1001 });

    expect(bh.calls).toEqual([
      { method: 'editMessageReplyMarkup', payload: { chat_id: USER_ID, message_id: 1001 } },
      expect.objectContaining({ method: 'sendMessage', payload: expect.objectContaining({ text: '⏹ Тренування зупинено.' }) }),
      { method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-2' } },
    ]);
    expect(sessionOf(bh).status).toBe('idle');
    // the next text is not an answer any more
    await bh.text('собака');
    expect(bh.lastSent()).toBe(M.hint);
  });

  it('the stop button without a session: a toast and the keyboard is removed', async () => {
    const bh = createSeededHarness(TWO_CARDS);
    await bh.press('t:s', { messageId: 900 });
    expect(bh.calls).toEqual([
      { method: 'editMessageReplyMarkup', payload: { chat_id: USER_ID, message_id: 900 } },
      { method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-1', text: M.notTraining } },
    ]);
  });

  it('/stop without a session says so', async () => {
    const bh = createSeededHarness(TWO_CARDS);
    await bh.command('stop');
    expect(bh.sent()).toEqual([M.notTraining]);
  });

  it('[P14] "train again" under the summary starts a new session', async () => {
    const bh = createSeededHarness(TWO_CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.command('stop');
    await bh.press('t:go');
    expect(sessionOf(bh).status).toBe('asking');
    expect(bh.lastSent()).toContain(M.trainIntro({ total: 2, due: 0, fresh: 2 }));
  });
});
