// The grammar modules in the chat: the list, the topic menu, rounds (prompt, verdict, «Не знаю», stop, summary),
// the routing of typed answers, the exclusivity with words, and the separation of two users in one bot.
import { ANSWER_FORMS, GRAMMAR_COPY, GRAMMAR_TOPICS, MODAL_VERBS, countUk, formOf, formTranslationOf, getGrammarItem, getGrammarTopic } from '@words/core';
import type { GrammarRoundState } from '@words/core';
import { describe, expect, it } from 'vitest';
import { encodeGrammarExercise, encodeGrammarStart, parse } from '../../src/bot/callback-data';
import { M } from '../../src/bot/messages';
import type { ClockImageRenderer } from '../../src/contracts';
import { USER_ID, createBotHarness, createSeededHarness, dataOf, keyboardOf, sessionOf, stateOf } from './support';
import type { BotHarness } from './support';
import { escapeHtml } from '../../src/bot/format';

const OTHER = 8;

/** The item the chat is asking for this user (the bot's round, read from the service). */
function asking(bh: BotHarness, userId = USER_ID): string {
  const state: GrammarRoundState = bh.h.services.grammar.state(userId, 'bot');
  if (state.status !== 'active') throw new Error(`expected an active grammar round, got ${state.status}`);
  return state.current.itemId;
}

/** The contrast card the chat is asking for (the round, read from the service). */
function contrastOf(bh: BotHarness, userId = USER_ID) {
  const state: GrammarRoundState = bh.h.services.grammar.state(userId, 'bot');
  if (state.status !== 'active' || state.current.exercise !== 'contrast') throw new Error('expected a contrast round');
  return state.current;
}

/** The expected form of an item, from the content of its own topic (the API never sends it). */
function expectedOf(itemId: string): string {
  const item = getGrammarItem(itemId)!;
  const topic = GRAMMAR_TOPICS.find((t) => t.items.some((i) => i.id === itemId))!;
  return formOf(topic.verbs, item.verb, item.p);
}

/** Starts the sentences exercise of the module from the topic menu's button. */
async function startSentences(bh: BotHarness, userId = USER_ID): Promise<void> {
  await bh.press('g:x:modal-verbs:s', { userId });
}

describe('grammar modules in the chat', () => {
  it('/modules lists the modules with their progress; each button opens its topic menu', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    const { topics } = bh.h.services.grammar.topics(USER_ID);
    expect(bh.lastSent()).toBe(M.gList(topics));
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.moduleLabel(1)} · Модальні дієслова`);
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.moduleLabel(2)} · haben і sein`);
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.moduleLabel(3)} · Відокремлювані дієслова`);
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.moduleLabel(4)} · Емоції та стани`);
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.moduleLabel(5)} · Години`);
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.moduleLabel(6)} · Імператив`);
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.moduleLabel(9)} · Відмінки`);
    expect(bh.lastSent()).toContain(`${GRAMMAR_COPY.moduleLabel(10)} · Wo чи Wohin?`);
    expect(dataOf(bh.lastKeyboard())).toEqual([
      ['g:t:modal-verbs'], ['g:t:haben-sein'], ['g:t:separable-verbs'], ['g:t:emotions'], ['g:t:clock'], ['g:t:imperative'], ['g:t:prepositions'], ['g:t:comparison'],
      ['g:t:cases'], ['g:t:two-way'],
    ]);
  });

  it('module 2 in the chat: its menu replaces the list, its forms round judges a verb of its own, and the hint names the other verb', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    const listId = bh.idOf(GRAMMAR_COPY.moduleLabel(2));
    bh.clearCalls();

    await bh.press('g:t:haben-sein', { messageId: listId });
    expect(dataOf(bh.lastKeyboard())).toEqual([
      ['g:e:haben-sein:s', 'g:e:haben-sein:c'],
      ['g:e:haben-sein:t', 'g:e:haben-sein:f'],
      ['g:v:haben-sein'],
      ['g:w:haben-sein:f'],
      ['g:r:haben-sein:s', 'g:r:haben-sein:p'],
      ['g:o'],
    ]);

    await bh.press('g:x:haben-sein:f');
    const first = asking(bh);
    const item = getGrammarItem(first)!;
    expect(item.id.startsWith('hs-f-')).toBe(true);
    const topic = getGrammarTopic('haben-sein')!;
    const other = topic.verbs.find((v) => v.inf !== item.verb)!;
    await bh.text(other.forms[item.p]!);
    const verdict = bh.sent().at(-2)!;
    expect(verdict).toContain('❌ <b>Неправильно.</b>');
    expect(verdict).toContain(escapeHtml(`Це форма дієслова ${other.inf}. Для ${topic.pronounLabels[item.p]} — ${expectedOf(first)}.`));
    expect(bh.h.db.prepare('SELECT DISTINCT topic FROM grammar_attempts').all()).toEqual([{ topic: 'haben-sein' }]);
  });

  it('the topic menu replaces the pressed list message: the exercises, the weak forms, the reference and back', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    const listId = bh.idOf(GRAMMAR_COPY.moduleLabel(1));
    bh.clearCalls();

    await bh.press('g:t:modal-verbs', { messageId: listId });
    const edit = bh.api.callsOf('editMessageText')[0]!;
    expect(edit.payload).toMatchObject({ message_id: listId, text: M.gTopic(bh.h.services.grammar.topic(USER_ID, 'modal-verbs')) });
    expect(dataOf(bh.lastKeyboard())).toEqual([
      ['g:e:modal-verbs:s', 'g:e:modal-verbs:c'],
      ['g:e:modal-verbs:t', 'g:e:modal-verbs:f'],
      ['g:v:modal-verbs'],
      ['g:w:modal-verbs:f'],
      ['g:r:modal-verbs:s', 'g:r:modal-verbs:p'],
      ['g:o'],
    ]);
  });

  it('the sentence prompt: the translation and the infinitive are two spoilers, the translation first', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await startSentences(bh);
    const state = bh.h.services.grammar.state(USER_ID, 'bot');
    if (state.status !== 'active' || state.current.exercise !== 'sentences') throw new Error('expected a sentences round');
    const text = bh.lastSent();
    const spoilers = [...text.matchAll(/<tg-spoiler>(.*?)<\/tg-spoiler>/gs)].map((m) => m[1]);
    expect(spoilers).toHaveLength(2);
    expect(spoilers[0]).toContain(state.current.uk);
    expect(spoilers[1]).toBe(state.current.infinitive);
    expect(text.indexOf(spoilers[0]!)).toBeLessThan(text.indexOf(`Дієслово: <tg-spoiler>${state.current.infinitive}</tg-spoiler>`));
  });

  it('a round: the prompt with «Не знаю» and «Стоп»; a right typed answer gets ✅ and the next prompt, the old prompt loses its buttons', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    await startSentences(bh);
    const first = asking(bh);
    const firstPrompt = bh.api.lastMessageId(USER_ID)!;
    expect(dataOf(bh.lastKeyboard())).toEqual([[`g:i:${first}`, 'g:s']]);
    const state = bh.h.services.grammar.state(USER_ID, 'bot');
    if (state.status !== 'active') throw new Error('expected an active round');
    expect(bh.lastSent()).toBe(M.gPrompt(state, M.gExerciseTitle('modal-verbs', 'sentences')));

    await bh.text(expectedOf(first));
    // the sentences exercise shows «Чому» only after a wrong answer
    expect(bh.sent().slice(-2)[0]).toBe(`✅ <b>Правильно</b>`);
    expect(bh.sent().at(-1)).toContain('1 з 20');
    expect(bh.api.keyboards.get(firstPrompt)).toEqual([]);
    expect(bh.h.services.stats.get(USER_ID).today).toMatchObject({ answers: 1, correct: 1 });
  });

  it('a wrong typed answer gets ❌, the expected form and «Чому»; the next prompt follows', async () => {
    const bh = createBotHarness();
    await startSentences(bh);
    const first = asking(bh);
    await bh.text('zzzz');
    const verdict = bh.sent().at(-2)!;
    expect(verdict).toContain('❌ <b>Неправильно.</b>');
    expect(verdict).toContain(`Правильно: <b>${expectedOf(first)}</b>`);
    expect(verdict).toContain(`${GRAMMAR_COPY.why}:</i>`);
    expect(asking(bh)).not.toBe(first); // the re-queued item comes back later, the next one is asked
  });

  it('«Не знаю» is a revealed wrong answer: 🤷 with the expected form', async () => {
    const bh = createBotHarness();
    await startSentences(bh);
    const first = asking(bh);
    await bh.press(`g:i:${first}`);
    expect(bh.sent().at(-2)).toContain(`🤷 <b>Правильно: ${expectedOf(first)}</b>`);
    expect(bh.h.services.grammar.state(USER_ID, 'bot')).toMatchObject({ status: 'active' });
    expect(bh.h.db.prepare('SELECT verdict, revealed FROM grammar_attempts').all()).toEqual([{ verdict: 'wrong', revealed: 1 }]);
  });

  it('a press on the «Не знаю» of an old prompt is a stale button: a toast, nothing graded', async () => {
    const bh = createBotHarness();
    await startSentences(bh);
    const first = asking(bh);
    await bh.text(expectedOf(first));
    bh.clearCalls();
    await bh.press(`g:i:${first}`);
    expect(bh.api.callsOf('answerCallbackQuery').at(-1)?.payload).toMatchObject({ text: M.staleButton });
    expect(bh.h.db.prepare('SELECT count(*) AS n FROM grammar_attempts').get()).toEqual({ n: 1 });
  });

  it('stop ends the round with its summary and offers the same exercise again and the list', async () => {
    const bh = createBotHarness();
    await startSentences(bh);
    await bh.text(expectedOf(asking(bh)));
    await bh.press('g:s');
    expect(bh.lastSent()).toContain(`⏹ ${GRAMMAR_COPY.roundDone}.`);
    expect(bh.lastSent()).toContain(GRAMMAR_COPY.roundLine(1, 20));
    expect(dataOf(bh.lastKeyboard())).toEqual([['g:x:modal-verbs:s'], ['g:o']]);
    expect(bh.h.services.grammar.state(USER_ID, 'bot')).toEqual({ status: 'idle' });

    await bh.text('zzzz'); // no round and no words: the text is the usual hint
    expect(bh.lastSent()).toBe(M.hint);
  });

  it('a table round ends with «Наступна таблиця» (the next verb), and the other exercises keep «Ще раунд»', async () => {
    const bh = createBotHarness();
    await bh.press('g:x:modal-verbs:t');
    await bh.press('g:s');
    expect(bh.lastSent()).toContain(`⏹ ${GRAMMAR_COPY.roundDone}.`);
    expect(bh.buttons()[0]!.text).toBe(`🎯 ${GRAMMAR_COPY.nextTable}`);
    expect(dataOf(bh.lastKeyboard())).toEqual([['g:x:modal-verbs:t'], ['g:o']]);

    await startSentences(bh);
    await bh.press('g:s');
    expect(bh.buttons()[0]!.text).toBe('🎯 Ще раунд');
    expect(dataOf(bh.lastKeyboard())).toEqual([['g:x:modal-verbs:s'], ['g:o']]);
  });

  it('a stop without a round says so; a stop button with no round is a toast', async () => {
    const bh = createBotHarness();
    await bh.press('g:s');
    expect(bh.api.callsOf('answerCallbackQuery').at(-1)?.payload).toMatchObject({ text: M.gNotRunning });
    expect(bh.sent()).toEqual([]);
  });

  it('the weak-forms round without weak forms says so and starts nothing', async () => {
    const bh = createBotHarness();
    await bh.press('g:w:modal-verbs:f');
    expect(bh.lastSent()).toBe(GRAMMAR_COPY.noWeak);
    expect(bh.h.services.grammar.state(USER_ID, 'bot')).toEqual({ status: 'idle' });
  });

  it('the reference table is a <pre> block: singular, and plural with four forms', async () => {
    const bh = createBotHarness();
    await bh.press('g:r:modal-verbs:p');
    const text = bh.lastSent();
    expect(text).toContain('<pre>');
    expect(text).toContain('Множина');
    expect(text).toContain('wir');
    expect(text).toContain('müssen');
    expect(text).toContain('ihr');
    expect(dataOf(bh.lastKeyboard())).toEqual([['g:t:modal-verbs']]);
  });

  it('a grammar round ends the words session of the chat, with the words summary first', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('train');
    expect(sessionOf(bh).status).toBe('asking');

    await startSentences(bh);
    expect(sessionOf(bh).status).toBe('idle');
    // the words session ended with its own summary (no answers in it)
    expect(bh.sent()).toContain(M.stopSummary(null));
    expect(bh.sent()).toContain('⏹ Тренування зупинено.');
    expect(asking(bh)).toBeDefined();
  });

  it('starting words ends the grammar round: its prompt loses its buttons, and a text is a word answer again', async () => {
    const bh = createBotHarness();
    await startSentences(bh);
    const prompt = bh.api.lastMessageId(USER_ID)!;
    await bh.command('train');
    expect(bh.h.services.grammar.state(USER_ID, 'bot')).toEqual({ status: 'idle' });
    expect(bh.api.keyboards.get(prompt)).toEqual([]);
    expect(bh.h.services.botState.get(USER_ID).grammarItemId).toBeNull();
  });

  it('/stats adds the grammar line after the words totals, once there are grammar answers', async () => {
    const bh = createBotHarness();
    await bh.command('stats');
    expect(bh.sent().at(-1)).not.toContain('Модулі:');

    await startSentences(bh);
    await bh.text(expectedOf(asking(bh)));
    await bh.command('stats');
    expect(bh.sent().at(-1)).toContain(`Модулі: ${countUk(1, ANSWER_FORMS)}, точність 100%`);
  });

  describe('two users in one bot', () => {
    it('each user has a round of their own: the other one\'s prompt, stop and text reach nothing', async () => {
      const bh = createBotHarness();
      await bh.command('modules');
      await startSentences(bh, USER_ID);
      const mine = asking(bh, USER_ID);
      const before = bh.h.services.grammar.state(USER_ID, 'bot');

      // the other user presses a button of the first user's prompt
      await bh.press(`g:i:${mine}`, { userId: OTHER });
      expect(bh.api.callsOf('answerCallbackQuery').at(-1)?.payload).toMatchObject({ text: M.staleButton });
      // stop of the other user has nothing to stop
      await bh.press('g:s', { userId: OTHER });
      expect(bh.api.callsOf('answerCallbackQuery').at(-1)?.payload).toMatchObject({ text: M.gNotRunning });
      // a text of the other user is not an answer to the first user's prompt
      await bh.text(expectedOf(mine), { userId: OTHER });
      expect(bh.lastSent()).toBe(M.hint);

      expect(bh.h.services.grammar.state(USER_ID, 'bot')).toEqual(before);
      expect(bh.h.services.stats.get(USER_ID).today.answers).toBe(0);
      expect(bh.h.services.stats.get(OTHER).today.answers).toBe(0);
    });

    it('the other user\'s round and answers are their own: the first user keeps asking the same item', async () => {
      const bh = createBotHarness();
      await startSentences(bh, USER_ID);
      const mine = asking(bh, USER_ID);

      await bh.press('g:x:modal-verbs:f', { userId: OTHER }); // a round of forms for the other user
      await bh.text(expectedOf(asking(bh, OTHER)), { userId: OTHER });
      expect(bh.h.services.grammar.state(USER_ID, 'bot')).toMatchObject({ status: 'active', current: { itemId: mine } });
      expect(bh.h.services.grammar.topics(USER_ID).topics[0]!.progress.answered).toBe(0);
      expect(bh.h.services.grammar.topics(OTHER).topics[0]!.progress.answered).toBe(1);

      // the first user's text goes to the first user's round
      await bh.text(expectedOf(mine));
      expect(bh.h.services.grammar.topics(USER_ID).topics[0]!.progress.answered).toBe(1);
      expect(bh.h.services.grammar.topics(OTHER).topics[0]!.progress.answered).toBe(1);
    });
  });

  it('the module of the content carries its title', () => {
    expect(getGrammarTopic('modal-verbs')?.title).toBe('Модальні дієслова');
  });
});

/** A renderer that counts its calls and returns a few PNG bytes (the drawing goes as a photo). */
function stubRenderer(): ClockImageRenderer & { renders: number } {
  const stub = {
    renders: 0,
    render(svg: string): Uint8Array {
      expect(svg).toMatch(/^<svg /);
      stub.renders += 1;
      return new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    },
  };
  return stub;
}

describe('module 10 («Wo чи Wohin?») in the chat', () => {
  it('a contrast round: the card with the ▶ line; answered, the line shows its answer and its question with ✅', async () => {
    const bh = createBotHarness();
    await bh.press('g:x:two-way:q');
    const card = contrastOf(bh);
    const current = card.lines.find((line) => line.state === 'current')!;
    expect(bh.lastSent()).toContain(`<b>${escapeHtml(card.cue)}</b>`);
    expect(bh.lastSent()).toContain(`▶ <b>${escapeHtml(current.de)}</b>`);

    const answer = getGrammarItem(current.itemId)!.answer;
    await bh.text(answer);
    const answered = contrastOf(bh).lines.find((line) => line.itemId === current.itemId)!;
    expect(answered).toMatchObject({ state: 'done', answer });
    expect(bh.lastSent()).toContain(`✅ ${escapeHtml(current.de.replace('___', answer))} <i>${escapeHtml(answered.label!)}</i>`);
  });

  it('a place round with a renderer: the drawing as a photo with the prompt as its caption, the same path as a scene', async () => {
    const renderer = stubRenderer();
    const bh = createBotHarness({ clockImage: renderer });
    await bh.command('modules');
    bh.clearCalls();
    await bh.press('g:x:two-way:l');
    const state = bh.h.services.grammar.state(USER_ID, 'bot');
    if (state.status !== 'active' || state.current.exercise !== 'place') throw new Error('expected a place round');
    const photos = bh.api.callsOf('sendPhoto');
    expect(photos).toHaveLength(1);
    const caption = String(photos[0]!.payload.caption);
    expect(caption).toContain(`<b>${escapeHtml(state.current.de)}</b>`);
    expect(caption).toContain(escapeHtml(state.current.noun));
    expect(caption).toContain(`<tg-spoiler>${escapeHtml(state.current.uk)}</tg-spoiler>`);
    expect(dataOf(keyboardOf(photos[0]))).toEqual([[`g:i:${state.current.itemId}`, 'g:s']]);
    expect(stateOf(bh).grammarItemId).toBe(state.current.itemId);
    expect(renderer.renders).toBe(1);
  });

  it.each([['contrast', 'q'], ['place', 'l']] as const)('%s: the callback data of its buttons round-trips (the letter %s)', (exercise, letter) => {
    expect(encodeGrammarExercise('two-way', exercise)).toBe(`g:e:two-way:${letter}`);
    expect(parse(encodeGrammarExercise('two-way', exercise))).toEqual({ kind: 'grammar_exercise', topic: 'two-way', exercise });
    expect(parse(encodeGrammarStart('two-way', exercise))).toEqual({ kind: 'grammar_start', topic: 'two-way', exercise });
    expect(parse(`g:m:two-way:${letter}`)).toEqual({ kind: 'grammar_mistakes', topic: 'two-way', exercise });
    expect(parse(`g:p:two-way:${letter}`)).toEqual({ kind: 'grammar_resume', topic: 'two-way', exercise });
  });
});

describe('grammar exercise menu in the chat (continue, mistakes, resume)', () => {
  const TOPIC = 'modal-verbs';

  /** Plays one wrong forms answer and stops the round: one mistake in «Форми» of the module. */
  async function oneMistakeInForms(bh: BotHarness): Promise<string> {
    await bh.press(`g:x:${TOPIC}:f`);
    const item = asking(bh);
    await bh.text('zzzz');
    await bh.press('g:s');
    return item;
  }

  it('an exercise is a menu that replaces the topic message: the progress and «Зробити вправу», «‹ Модуль» — no mistakes button at 0', async () => {
    const bh = createBotHarness();
    await bh.command('modules');
    const topicId = bh.idOf(GRAMMAR_COPY.moduleLabel(1));
    await bh.press(`g:t:${TOPIC}`, { messageId: topicId });
    bh.clearCalls();

    await bh.press(`g:e:${TOPIC}:f`, { messageId: topicId });
    const edit = bh.api.callsOf('editMessageText')[0]!;
    const detail = bh.h.services.grammar.topic(USER_ID, TOPIC);
    const forms = detail.exercises.find((e) => e.kind === 'forms')!;
    expect(edit.payload).toMatchObject({ message_id: topicId, text: M.gExercise(detail, forms) });
    expect(M.gExercise(detail, forms)).toContain(GRAMMAR_COPY.doneLine(0, 49));
    expect(dataOf(bh.lastKeyboard())).toEqual([[`g:x:${TOPIC}:f`], [`g:t:${TOPIC}`]]);
  });

  it('the exercise menu lists «Повторити помилки (N)» with the number of the exercise\'s wrong items', async () => {
    const bh = createBotHarness();
    await oneMistakeInForms(bh);
    await bh.press(`g:e:${TOPIC}:f`);
    expect(dataOf(bh.lastKeyboard())).toEqual([[`g:x:${TOPIC}:f`], [`g:m:${TOPIC}:f`], [`g:t:${TOPIC}`]]);
    expect(bh.lastKeyboard().flat().map((b) => b.text)).toContain(GRAMMAR_COPY.mistakesRound(1));
  });

  it('«Повторити помилки» is a round of exactly the wrong item of this exercise', async () => {
    const bh = createBotHarness();
    const wrong = await oneMistakeInForms(bh);
    await bh.press(`g:m:${TOPIC}:f`);
    expect(asking(bh)).toBe(wrong);
    const state = bh.h.services.grammar.state(USER_ID, 'bot');
    expect(state).toMatchObject({ status: 'active', mode: 'mistakes', progress: { total: 1 } });
  });

  it('an empty mistakes round says so and starts nothing', async () => {
    const bh = createBotHarness();
    await bh.press(`g:m:${TOPIC}:f`);
    expect(bh.lastSent()).toBe(GRAMMAR_COPY.noMistakes);
    expect(bh.h.services.grammar.state(USER_ID, 'bot')).toEqual({ status: 'idle' });
  });

  it('while a round of the exercise is open, its menu starts with «Продовжити (n з N)» and resumes the same item', async () => {
    const bh = createBotHarness();
    await bh.press(`g:x:${TOPIC}:f`);
    const item = asking(bh);
    await bh.press(`g:e:${TOPIC}:f`);
    expect(dataOf(bh.lastKeyboard())[0]).toEqual([`g:p:${TOPIC}:f`]);
    expect(bh.lastKeyboard()[0]![0]!.text).toBe(GRAMMAR_COPY.resumeRound(0, 20));

    await bh.press(`g:p:${TOPIC}:f`);
    expect(asking(bh)).toBe(item);
    expect(bh.lastSent()).toBe(M.gPrompt(bh.h.services.grammar.state(USER_ID, 'bot') as Extract<GrammarRoundState, { status: 'active' }>, M.gExerciseTitle(TOPIC, 'forms')));
  });

  it('«Зробити вправу» while a round is open replaces it: nothing is asked for, the answers stay', async () => {
    const bh = createBotHarness();
    await bh.press(`g:x:${TOPIC}:f`);
    await bh.text(expectedOf(asking(bh)));
    await bh.press(`g:x:${TOPIC}:f`);
    expect(bh.h.services.grammar.state(USER_ID, 'bot')).toMatchObject({ status: 'active', progress: { answered: 0, total: 20 } });
    expect(bh.h.db.prepare('SELECT count(*) AS n FROM grammar_attempts').get()).toEqual({ n: 1 });
  });

  it('a form verdict shows the form translation after the verdict: «ihr möchtet — ви хотіли б»', async () => {
    const bh = createBotHarness();
    await bh.press(`g:x:${TOPIC}:f`);
    const item = asking(bh);
    const topic = getGrammarTopic(TOPIC)!;
    const translation = formTranslationOf(topic, getGrammarItem(item)!)!;
    expect(translation).toMatch(/ — /);
    await bh.text(expectedOf(item));
    expect(bh.sent().at(-2)).toBe(`✅ <b>Правильно</b>\n<i>${escapeHtml(translation)}</i>`);
  });
});
