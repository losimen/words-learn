// The module words in the chat: the button of the module menu, the words message, «➕ Додати всі» (one add batch with
// its undo), the g: callbacks, and what the chat shows afterwards. The cards it makes are the user's own, as a typed add.
import { GRAMMAR_COPY, GRAMMAR_TOPICS, MODAL_WORDS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { encodeGrammarWordsAddGroup, parse } from '../../src/bot/callback-data';
import { M } from '../../src/bot/messages';
import { setProgress } from '../services/support';
import { USER_ID, createBotHarness, createSeededHarness, dataOf, keyboardOf } from './support';
import type { BotHarness } from './support';

const TOPIC = 'modal-verbs';
const WORDS_TITLE = GRAMMAR_COPY.wordsTitle;

/** The module menu opened from /modules, as the user sees it. */
async function openTopicMenu(bh: BotHarness): Promise<void> {
  await bh.command('modules');
  await bh.press(`g:t:${TOPIC}`, { messageId: bh.idOf(GRAMMAR_COPY.moduleLabel(1)) });
}

/** The words message: a new message, pressed from the topic menu. Returns its message id. */
async function openWords(bh: BotHarness): Promise<number> {
  await openTopicMenu(bh);
  bh.clearCalls();
  await bh.press(`g:v:${TOPIC}`);
  return bh.idOf(WORDS_TITLE);
}

/** The keyboard of the last message the bot SENT (not edited). */
function lastSentKeyboard(bh: BotHarness): string[] {
  const call = bh.api.callsOf('sendMessage').at(-1);
  return dataOf(keyboardOf(call)).flat().map((data) => data ?? '');
}

describe('module words in the chat', () => {
  it('the module menu has «📚 Слова модуля (49)»; its button sends every word, grouped, with «Додати всі» and a button per group', async () => {
    const bh = createBotHarness();
    await openTopicMenu(bh);
    expect(bh.buttons().map((b) => b.text)).toContain('📚 Слова модуля (49)');

    await openWords(bh);
    const sent = bh.lastSent();
    expect(sent).toContain(WORDS_TITLE);
    expect(sent).toContain('0 з 49 додано · 0 вивчено');
    expect(sent).toContain(`<b>${GRAMMAR_TOPICS[0]!.wordGroupLabels.verbs}</b>`);
    expect(sent).toContain(`<b>${GRAMMAR_TOPICS[0]!.wordGroupLabels.phrases}</b>`);
    expect(sent).toContain(`<b>${GRAMMAR_TOPICS[0]!.wordGroupLabels.words}</b>`);
    expect(sent).toContain('▫️ <b>können</b> — могти');
    expect(sent).toContain('▫️ <b>können</b> — вміти');
    expect(sent).toContain('▫️ <b>möchten</b> — хотіти б (ввічливо)');
    expect(sent).toContain('▫️ <b>Darf ich hier parken?</b> — Чи можна тут паркуватися?');
    expect(sent).not.toContain('у застосунку');
    // every word of the module is listed, one line each
    const marked = sent.split('\n').filter((line) => /^(▫️|✅|🟢) /.test(line));
    expect(marked).toHaveLength(49);

    expect(dataOf(bh.lastKeyboard())).toEqual([
      ['g:va:modal-verbs'],
      ['g:vg:modal-verbs:v', 'g:vg:modal-verbs:p', 'g:vg:modal-verbs:w'],
      ['g:t:modal-verbs'],
    ]);
    expect(bh.lastKeyboard()[0]![0]!.text).toBe('➕ Додати всі (49)');
    expect(bh.lastKeyboard()[1]!.map((b) => b.text)).toEqual(['➕ Дієслова (11)', '➕ Вирази (21)', '➕ Слова (17)']);
    expect(bh.lastKeyboard()[2]![0]!.text).toBe('‹ Модуль');
  });

  it('the words message of the module fits Telegram: every word listed, under 4096 characters', async () => {
    const bh = createBotHarness();
    await openWords(bh);
    expect(bh.lastSent().length).toBeLessThan(4096);

    const wordsId = bh.idOf(WORDS_TITLE);
    await bh.press(`g:va:${TOPIC}`, { messageId: wordsId });
    const edited = String(bh.api.callsOf('editMessageText').at(-1)!.payload.text);
    expect(edited.length).toBeLessThan(4096);
    expect(edited.split('\n').filter((line) => line.startsWith('✅ '))).toHaveLength(49);
  });

  it('«➕ Дієслова» adds only the verbs: the result has its undo, the words message shows the verbs as added and the other groups as they were', async () => {
    const bh = createBotHarness();
    const wordsId = await openWords(bh);
    bh.clearCalls();

    await bh.press(`g:vg:${TOPIC}:v`, { messageId: wordsId });

    expect(bh.h.services.cards.list(USER_ID).total).toBe(11);
    expect(bh.h.services.grammar.topic(USER_ID, TOPIC).words).toEqual({ total: 49, added: 11, learned: 0 });
    const batchId = bh.h.services.cards.getLastAdd(USER_ID)!.batchId;
    expect(bh.h.services.cards.getLastAdd(USER_ID)!.count).toBe(11);
    expect(bh.lastSent()).toBe('➕ Додано 11 слів у твої слова. Тренуй їх у 🎯');
    expect(lastSentKeyboard(bh)).toEqual([`a:u:${batchId}`, 't:go']);

    const edited = bh.api.callsOf('editMessageText').at(-1)!;
    expect(edited.payload).toMatchObject({ message_id: wordsId });
    const text = String(edited.payload.text);
    expect(text).toContain('11 з 49 додано · 0 вивчено');
    expect(text).toContain('✅ <b>können</b>');
    expect(text).toContain('▫️ <b>Darf ich hier parken?</b> — Чи можна тут паркуватися?');
    // the verbs group button is gone; the phrases and words buttons stay, with their counts
    expect(dataOf(keyboardOf(edited))).toEqual([
      ['g:va:modal-verbs'],
      ['g:vg:modal-verbs:p', 'g:vg:modal-verbs:w'],
      ['g:t:modal-verbs'],
    ]);
    expect(keyboardOf(edited)[0]![0]!.text).toBe('➕ Додати всі (38)');
  });

  it('the group buttons disappear one by one as each group is fully added; the last group leaves only «Додати всі» gone too', async () => {
    const bh = createBotHarness();
    let wordsId = await openWords(bh);
    for (const group of ['v', 'p', 'w']) {
      await bh.press(`g:vg:${TOPIC}:${group}`, { messageId: wordsId });
    }
    expect(bh.h.services.cards.list(USER_ID).total).toBe(49);
    const edited = bh.api.callsOf('editMessageText').at(-1)!;
    expect(dataOf(keyboardOf(edited))).toEqual([['g:t:modal-verbs']]);
    expect(String(edited.payload.text)).toContain('49 з 49 додано · 0 вивчено');
  });

  it('a group button of an old words message adds nothing once that group is the user’s, and says so', async () => {
    const bh = createBotHarness();
    const wordsId = await openWords(bh);
    await bh.press(`g:vg:${TOPIC}:p`, { messageId: wordsId });
    bh.clearCalls();

    await bh.press(`g:vg:${TOPIC}:p`, { messageId: wordsId });

    expect(bh.h.services.cards.list(USER_ID).total).toBe(21);
    expect(bh.lastSent()).toBe(GRAMMAR_COPY.wordsAllAdded);
  });

  it('a group add skips the words the user already has: a seeded phrase is not added again, the other phrases are', async () => {
    const bh = createSeededHarness(['ich darf --- мені можна']);
    const wordsId = await openWords(bh);
    expect(bh.lastKeyboard()[1]!.map((b) => b.text)).toEqual(['➕ Дієслова (11)', '➕ Вирази (20)', '➕ Слова (17)']);

    await bh.press(`g:vg:${TOPIC}:p`, { messageId: wordsId });

    expect(bh.h.services.cards.list(USER_ID).total).toBe(21);
    expect(bh.lastSent()).toBe('➕ Додано 20 слів у твої слова. Тренуй їх у 🎯');
    expect(bh.h.services.grammar.topic(USER_ID, TOPIC).words).toEqual({ total: 49, added: 21, learned: 0 });
  });

  it('an unknown topic is the stale toast, for both the list and the add, and adds nothing', async () => {
    const bh = createBotHarness();
    await bh.press('g:v:nope');
    await bh.press('g:va:nope');
    const answers = bh.api.callsOf('answerCallbackQuery');
    expect(answers.map((a) => a.payload.text)).toEqual([M.staleButton, M.staleButton]);
    expect(bh.h.services.cards.list(USER_ID).total).toBe(0);
  });

  it('the callback data of the words is parsed, and nothing else is', () => {
    expect(parse(`g:v:${TOPIC}`)).toEqual({ kind: 'grammar_words', topic: TOPIC });
    expect(parse(`g:va:${TOPIC}`)).toEqual({ kind: 'grammar_words_add', topic: TOPIC });
    expect(parse(`g:vg:${TOPIC}:v`)).toEqual({ kind: 'grammar_words_add_group', topic: TOPIC, group: 'verbs' });
    expect(parse(`g:vg:${TOPIC}:p`)).toEqual({ kind: 'grammar_words_add_group', topic: TOPIC, group: 'phrases' });
    expect(parse(`g:vg:${TOPIC}:w`)).toEqual({ kind: 'grammar_words_add_group', topic: TOPIC, group: 'words' });
    expect(parse(`g:vg:${TOPIC}:x`)).toBeNull();
    expect(parse(`g:vg:${TOPIC}`)).toBeNull();
    expect(parse('g:va:')).toBeNull();
    expect(parse('g:va:Modal Verbs')).toBeNull();
    expect(parse('g:v:modal-verbs:x')).toBeNull();
  });
});
