// The chat on modules 3 and 4: the menus without a reference table for emotions, the picture prompt as text (emoji,
// Ukrainian description, the translation behind a spoiler), the two-gap hint, and no infinitive for a lexicon word.
import { GRAMMAR_COPY, getGrammarItem, gapCount } from '@words/core';
import type { GrammarRoundState } from '@words/core';
import { describe, expect, it } from 'vitest';
import { M } from '../../src/bot/messages';
import { USER_ID, createBotHarness, dataOf } from './support';

function activeOf(state: GrammarRoundState) {
  if (state.status !== 'active') throw new Error(`expected an active grammar round, got ${state.status}`);
  return state;
}

describe('grammar modules 3 and 4 in the chat', () => {
  it('/modules lists the four modules; the emotions menu has its two exercises, the words and no reference', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    const listId = bh.idOf(GRAMMAR_COPY.moduleLabel(4));
    bh.clearCalls();

    await bh.press('g:t:emotions', { messageId: listId });
    const topic = bh.h.services.grammar.topic(USER_ID, 'emotions');
    const edited = String(bh.api.callsOf('editMessageText')[0]!.payload.text);
    expect(bh.api.callsOf('editMessageText')[0]!.payload).toMatchObject({ message_id: listId, text: M.gTopic(topic) });
    expect(edited).not.toContain('Довідка');
    expect(edited).toContain('Речення · Картинки');
    expect(dataOf(bh.lastKeyboard())).toEqual([['g:e:emotions:s', 'g:e:emotions:p'], ['g:v:emotions'], ['g:w:emotions:s'], ['g:o']]);
  });

  it('the separable-verbs menu keeps the reference table: singular and plural buttons', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    const listId = bh.idOf(GRAMMAR_COPY.moduleLabel(3));
    bh.clearCalls();

    await bh.press('g:t:separable-verbs', { messageId: listId });
    expect(String(bh.api.callsOf('editMessageText')[0]!.payload.text)).toContain('Довідка — одним блоком.');
    expect(dataOf(bh.lastKeyboard())).toEqual([
      ['g:e:separable-verbs:s', 'g:e:separable-verbs:c'],
      ['g:e:separable-verbs:t', 'g:e:separable-verbs:f'],
      ['g:v:separable-verbs'],
      ['g:w:separable-verbs:f'],
      ['g:r:separable-verbs:s', 'g:r:separable-verbs:p'],
      ['g:o'],
    ]);
  });

  it('a picture round: the emoji and the description, the translation behind a spoiler, the question; «Не знаю» and «Стоп»', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:emotions:p');
    const state = activeOf(bh.h.services.grammar.state(USER_ID, 'bot'));
    if (state.current.exercise !== 'pictures') throw new Error('expected a pictures round');
    const text = bh.lastSent();
    expect(text).toContain(`${state.current.emoji} <b>${state.current.alt}</b>`);
    expect(text).toContain(`<tg-spoiler>${state.current.uk}</tg-spoiler>`);
    expect(text).toContain(GRAMMAR_COPY.picturesAsk);
    expect(text).not.toContain('<img');
    expect(dataOf(bh.lastKeyboard())).toEqual([[`g:i:${state.current.itemId}`, 'g:s']]);
  });

  it('a lexicon sentence shows no infinitive and no «Дієслово» line: the word is the answer itself', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:emotions:s');
    const state = activeOf(bh.h.services.grammar.state(USER_ID, 'bot'));
    expect(state.current).toMatchObject({ exercise: 'sentences', infinitive: null });
    expect(bh.lastSent()).not.toContain('Дієслово');
    const spoilers = [...bh.lastSent().matchAll(/<tg-spoiler>(.*?)<\/tg-spoiler>/gs)];
    expect(spoilers).toHaveLength(1);
  });

  it('a paradigm sentence names its verb; a sentence with two gaps says so, and the prompt keeps its infinitive', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:separable-verbs:s');
    const state = activeOf(bh.h.services.grammar.state(USER_ID, 'bot'));
    if (state.current.exercise !== 'sentences') throw new Error('expected a sentences round');
    const twoGaps = gapCount(state.current.de) === 2;
    expect(twoGaps).toBe(true);
    expect(bh.lastSent().includes(GRAMMAR_COPY.twoGapsHint)).toBe(twoGaps);
    expect(bh.lastSent()).toContain(`Дієслово: <tg-spoiler>${getGrammarItem(state.current.itemId)!.verb}</tg-spoiler>`);
  });

  it('the answer of a picture is judged by the word: the right word gets ✅ and the next prompt', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await bh.press('g:x:emotions:p');
    const state = activeOf(bh.h.services.grammar.state(USER_ID, 'bot'));
    const item = getGrammarItem(state.current.itemId)!;
    await bh.text(item.answer);
    expect(bh.sent().slice(-2)[0]).toBe('✅ <b>Правильно</b>');
    expect(bh.h.services.stats.get(USER_ID).today).toMatchObject({ answers: 1, correct: 1 });
  });
});
