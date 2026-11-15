// Cross-surface scenarios (12.6): ONE harness, the real buildApp and the real createBot on the same services.
// In-process and without a network: the HTTP side is driven with app.inject(), the chat side with bot.handleUpdate()
// against the fake Bot API of the bot tests. Whatever one surface does must be what the other surface sees.
import {
  ADD_ERROR_COPY,
  ADD_REPORT_COPY,
  ANSWER_FORMS,
  AddCardsResultSchema,
  AnswerResultSchema,
  AuthResultSchema,
  CardPageSchema,
  CardResponseSchema,
  GrammarAnswerResultSchema,
  GRAMMAR_COPY,
  GrammarRoundStateSchema,
  GrammarTopicDetailSchema,
  LIST_PAGE_SIZE_BOT,
  LastAddResponseSchema,
  MeResponseSchema,
  SettingsResponseSchema,
  StatsSchema,
  TrainingStateSchema,
  UndoAddResultSchema,
  countUk,
  MODAL_VERBS,
  formOf,
  getGrammarItem,
  queueLine,
  type CardDto,
  type GrammarRoundState,
  type Question,
  type TrainingState,
} from '@words/core';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import { M } from '../../src/bot/messages';
import { USER_ID, createBotHarness, dataOf, sessionOf, stateOf, type BotHarness } from '../bot/support';
import { encodeGrammarExercise } from '../../src/bot/callback-data';
import { bearer, createTestApp, fail, noContent, ok, type Res } from '../http/support';

const OTHER_USER_ID = 8;
/** Grades as `wrong` against every card of these tests and is the text of none of them. */
const WRONG_ANSWER = 'zzzzzzzz';

interface World {
  bh: BotHarness;
  app: FastifyInstance;
  /** One request to the API; the body of every 2xx answer is checked against its schema by the HTTP test support. */
  call(method: string, url: string, opts?: { token?: string; body?: unknown }): Promise<Res>;
  get<T>(url: string, schema: ZodType<T>, token: string): Promise<T>;
  post<T>(url: string, schema: ZodType<T>, token: string, body?: unknown): Promise<T>;
  /** The whole browser login as a user does it: `/app` in the chat, then the one-time link is redeemed by the web app. */
  webLogin(userId?: number): Promise<string>;
  /** The login link of the latest `/app` message, read from its copy button. */
  linkToken(): string;
  close(): Promise<void>;
}

const worlds: World[] = [];

async function createWorld(): Promise<World> {
  const bh = createBotHarness();
  const { app, close } = await createTestApp({ harness: bh.h });

  const call: World['call'] = (method, url, opts = {}) =>
    app.inject({
      method: method as 'GET',
      url,
      headers: opts.token === undefined ? {} : bearer(opts.token),
      ...(opts.body === undefined ? {} : { payload: opts.body as object }),
    });

  const linkToken = (): string => {
    const url = bh.buttons().find((button) => button.copy_text !== undefined)?.copy_text?.text;
    if (url === undefined) throw new Error('the last bot message has no login link');
    const fragment = new URL(url).hash;
    expect(fragment.startsWith('#token=')).toBe(true);
    return fragment.slice('#token='.length);
  };

  const world: World = {
    bh,
    app,
    call,
    get: async (url, schema, token) => ok(await call('GET', url, { token }), schema),
    post: async (url, schema, token, body) => ok(await call('POST', url, body === undefined ? { token } : { token, body }), schema),
    async webLogin(userId = USER_ID) {
      await bh.command('app', undefined, { userId });
      return ok(await call('POST', '/api/auth/link', { body: { token: linkToken() } }), AuthResultSchema).token;
    },
    linkToken,
    close,
  };
  worlds.push(world);
  return world;
}

afterEach(async () => {
  for (const world of worlds.splice(0)) await world.close();
});

/** The question the chat shows now: the bold last line of the newest bot message and the id in its "don't know" button. */
function botQuestion(bh: BotHarness): { prompt: string; questionId: string } {
  const prompt = /<b>([^<]*)<\/b>$/.exec(bh.lastSent())?.[1];
  const questionId = bh
    .buttons()
    .find((button) => button.callback_data?.startsWith('t:i:'))
    ?.callback_data?.slice('t:i:'.length);
  if (prompt === undefined || questionId === undefined) throw new Error(`the last bot message is not a training prompt: ${bh.lastSent()}`);
  return { prompt, questionId };
}

/** The other side of the card that has `prompt` on one side. */
function otherSide(cards: CardDto[], prompt: string): string {
  const card = cards.find((c) => c.foreign === prompt || c.native === prompt);
  if (card === undefined) throw new Error(`no card with the side "${prompt}"`);
  return card.foreign === prompt ? card.native : card.foreign;
}

function asking(state: TrainingState): Question {
  if (state.status !== 'asking') throw new Error('expected an asking state');
  return state.question;
}

const pairsOf = (cards: CardDto[]): string[] => cards.map((card) => `${card.foreign} | ${card.native}`);

/** The item an active grammar round is asking. */
function activeItem(state: GrammarRoundState): string {
  if (state.status !== 'active') throw new Error(`expected an active grammar round, got ${state.status}`);
  return state.current.itemId;
}

/** The right answer to a grammar item: the content's answer (the form of its verb, or the word of a lexicon item). */
function expectedOf(itemId: string): string {
  const item = getGrammarItem(itemId);
  if (item === null) throw new Error(`no grammar item ${itemId}`);
  return item.answer;
}

describe('one product, two surfaces', () => {
  it('1. a card added in the chat is in the API list, and a card added through the API is in /words', async () => {
    const w = await createWorld();
    await w.bh.text('der Hund --- собака');
    const token = await w.webLogin();

    const afterBot = await w.get('/api/cards', CardPageSchema, token);
    expect(pairsOf(afterBot.items)).toEqual(['der Hund | собака']);

    const added = await w.post('/api/cards', AddCardsResultSchema, token, { foreign: 'die Katze', native: 'кішка' });
    expect(added.added).toHaveLength(1);

    await w.bh.command('words');
    // The chat list is rendered from the very page the API returns (newest first, the bot's page size).
    const page = await w.get(`/api/cards?limit=${LIST_PAGE_SIZE_BOT}`, CardPageSchema, token);
    expect(pairsOf(page.items)).toEqual(['die Katze | кішка', 'der Hund | собака']);
    expect(w.bh.lastSent()).toBe(M.list(page, LIST_PAGE_SIZE_BOT));
  });

  it('2. an add made in the chat is undone through the API, and an add made through the API is undone by /undo', async () => {
    const w = await createWorld();
    await w.bh.text('das Haus --- дім');
    const undoButton = w.bh.buttons().find((button) => button.callback_data?.startsWith('a:u:'))?.callback_data;
    const token = await w.webLogin();

    // The web undo banner addresses the batch the chat button addresses.
    const { lastAdd } = await w.get('/api/cards/last-add', LastAddResponseSchema, token);
    expect(lastAdd).toMatchObject({ count: 1 });
    expect(undoButton).toBe(`a:u:${lastAdd?.batchId}`);

    expect(await w.post('/api/cards/undo', UndoAddResultSchema, token, { batchId: lastAdd?.batchId })).toEqual({ removed: 1 });
    await w.bh.command('words');
    expect(w.bh.lastSent()).toBe(M.list(await w.get('/api/cards', CardPageSchema, token), LIST_PAGE_SIZE_BOT));
    expect((await w.get('/api/cards', CardPageSchema, token)).total).toBe(0);
    // The chat button of that batch knows it as well: a batch is undone once.
    await w.bh.press(undoButton ?? '');
    expect(w.bh.api.callsOf('answerCallbackQuery').at(-1)?.payload).toMatchObject({ text: M.undoUnavailable });

    const viaApi = await w.post('/api/cards', AddCardsResultSchema, token, { text: 'der Baum --- дерево\ndie Blume --- квітка' });
    expect(viaApi.added).toHaveLength(2);
    await w.bh.command('undo');
    expect(w.bh.lastSent()).toBe(M.undoDone(2));
    expect((await w.get('/api/cards', CardPageSchema, token)).total).toBe(0);
    expect((await w.get('/api/cards/last-add', LastAddResponseSchema, token)).lastAdd).toBeNull();
    fail(await w.call('POST', '/api/cards/undo', { token, body: { batchId: viaApi.batchId } }), 409, 'undo_unavailable');
  });

  it('3. the mode set through the API is the marked mode of /mode, and the mode chosen in the chat is the mode of the API', async () => {
    const w = await createWorld();
    const token = await w.webLogin();
    const me = await w.get('/api/me', MeResponseSchema, token);
    expect(me.settings.mode).toBe('random');

    const patched = ok(await w.call('PATCH', '/api/settings', { token, body: { mode: 'native_to_foreign' } }), SettingsResponseSchema);
    expect(patched.settings.mode).toBe('native_to_foreign');

    await w.bh.command('mode');
    expect(w.bh.lastSent()).toBe(M.mode('native_to_foreign', me.user));
    const marked = w.bh.buttons().filter((button) => button.text.startsWith('\u{25CF}'));
    expect(marked.map((button) => button.callback_data)).toEqual(['m:n']);
    expect(w.bh.buttons().map((button) => button.callback_data)).toEqual(['m:r', 'm:f', 'm:n']);

    await w.bh.press('m:f');
    expect((await w.get('/api/me', MeResponseSchema, token)).settings.mode).toBe('foreign_to_native');
    await w.bh.press('m:r');
    expect((await w.get('/api/me', MeResponseSchema, token)).settings.mode).toBe('random');
  });

  it('4. after answers on both surfaces the numbers of the /stats message are the numbers of GET /api/stats', async () => {
    const w = await createWorld();
    await w.bh.text('der Hund --- собака\ndie Katze --- кішка\ndas Haus --- дім\nder Baum --- дерево');
    const token = await w.webLogin();
    const me = await w.get('/api/me', MeResponseSchema, token);
    const cards = (await w.get('/api/cards', CardPageSchema, token)).items;

    // Chat: a correct answer, a wrong one, "don't know".
    await w.bh.command('train');
    await w.bh.text(otherSide(cards, botQuestion(w.bh).prompt));
    await w.bh.text(WRONG_ANSWER);
    await w.bh.press(`t:i:${botQuestion(w.bh).questionId}`);

    // Web: a correct answer, a wrong one, "don't know", a correct answer.
    let question = asking(await w.post('/api/training/start', TrainingStateSchema, token));
    const answerWeb = async (text: string | null): Promise<void> => {
      const result =
        text === null
          ? await w.post('/api/training/reveal', AnswerResultSchema, token, { questionId: question.id })
          : await w.post('/api/training/answer', AnswerResultSchema, token, { questionId: question.id, answer: text });
      expect(result.replayed).toBe(false);
      question = asking(result.state);
    };
    await answerWeb(otherSide(cards, question.prompt));
    await answerWeb(WRONG_ANSWER);
    await answerWeb(null);
    await answerWeb(otherSide(cards, question.prompt));

    const stats = await w.get('/api/stats', StatsSchema, token);
    expect(stats.today).toMatchObject({ answers: 7, correct: 3, almost: 0, wrong: 4 });
    expect(stats.allTime).toEqual({ answers: 7, correct: 3, almost: 0, wrong: 4 });
    expect(stats.totalCards).toBe(4);
    expect(stats.streakDays).toBe(1);

    await w.bh.command('stats');
    // The same builder, fed with the API's numbers, gives the very text the chat received.
    expect(w.bh.sent()).toContain(M.stats(stats, me.settings.mode, me.user));
    // …and the numbers are really in it.
    const message = w.bh.sent().find((text) => text.startsWith('\u{1F4CA}')) ?? '';
    expect(message).toContain('\u{2705} 3 \u{B7} \u{1F7E1} 0 \u{B7} \u{274C} 4');
    expect(message).toContain(queueLine(stats));
  });

  it("5. the chat session and the web session ask independently, and progress made in one changes the other's counts", async () => {
    const w = await createWorld();
    await w.bh.text('der Hund --- собака\ndie Katze --- кішка\ndas Haus --- дім');
    const token = await w.webLogin();
    await w.bh.press('m:f'); // one question per card
    const cards = (await w.get('/api/cards', CardPageSchema, token)).items;
    const webState = (): Promise<TrainingState> => w.get('/api/training', TrainingStateSchema, token);

    expect((await webState()).counts).toEqual({ total: 3, due: 0, fresh: 3 });

    // The chat answers a new question: the web, which has no session yet, sees one new question less.
    await w.bh.command('train');
    expect(w.bh.lastSent()).toContain(queueLine({ due: 0, fresh: 3 }));
    await w.bh.text(otherSide(cards, botQuestion(w.bh).prompt));
    expect(await webState()).toEqual({ status: 'idle', counts: { total: 3, due: 0, fresh: 2 } });

    // Each surface has its own question: the web's start does not touch the question the chat is asking…
    const chat = botQuestion(w.bh);
    const web = asking(await w.post('/api/training/start', TrainingStateSchema, token));
    expect(web.id).not.toBe(chat.questionId);
    expect(stateOf(w.bh).promptQuestionId).toBe(chat.questionId);

    // …and an answer on the web moves the web on, while the chat still asks what it asked.
    const answered = await w.post('/api/training/answer', AnswerResultSchema, token, {
      questionId: web.id,
      answer: otherSide(cards, web.prompt),
    });
    expect(answered.outcome.verdict).toBe('correct');
    expect(asking(answered.state).id).not.toBe(web.id);
    expect(answered.state.counts).toEqual({ total: 3, due: 0, fresh: 1 });
    expect(stateOf(w.bh).promptQuestionId).toBe(chat.questionId);

    // The chat sees the web's progress in its own counts and keeps its own question.
    await w.bh.command('train');
    expect(w.bh.lastSent()).toContain(queueLine({ due: 0, fresh: 1 }));
    expect(botQuestion(w.bh)).toEqual(chat);

    // The chat's answer is graded against the chat's question, not against the web's current one.
    const before = (await w.get('/api/stats', StatsSchema, token)).allTime.answers;
    await w.bh.text(otherSide(cards, chat.prompt));
    expect(w.bh.lastSent().startsWith('\u{2705}')).toBe(true);
    expect((await w.get('/api/stats', StatsSchema, token)).allTime.answers).toBe(before + 1);
    expect(asking(await webState()).id).toBe(asking(answered.state).id);
  });

  it('6. a card deleted through the API while the chat is asking it: the next text is not graded, the chat recovers with a new prompt', async () => {
    const w = await createWorld();
    await w.bh.text('der Hund --- собака\ndie Katze --- кішка');
    const token = await w.webLogin();
    const me = await w.get('/api/me', MeResponseSchema, token);
    const cards = (await w.get('/api/cards', CardPageSchema, token)).items;

    await w.bh.command('train');
    const asked = botQuestion(w.bh);
    const askedCard = cards.find((card) => card.foreign === asked.prompt || card.native === asked.prompt);
    const otherCard = cards.find((card) => card !== askedCard);
    if (askedCard === undefined || otherCard === undefined) throw new Error('the prompt matches no card');

    noContent(await w.call('DELETE', `/api/cards/${askedCard.id}`, { token }));

    // Even the right answer to the vanished question records nothing.
    w.bh.clearCalls();
    await w.bh.text(otherSide(cards, asked.prompt));
    expect((await w.get('/api/stats', StatsSchema, token)).allTime.answers).toBe(0);

    const current = asking(sessionOf(w.bh));
    expect(current.cardId).toBe(otherCard.id);
    expect(w.bh.sent()).toEqual([`${M.questionChanged}\n\n${M.prompt(current, me.user)}`]);
    const recovered = botQuestion(w.bh);
    expect(recovered.questionId).toBe(current.id);
    expect(recovered.questionId).not.toBe(asked.questionId);

    // The new prompt is answerable.
    await w.bh.text(otherSide(cards, recovered.prompt));
    expect((await w.get('/api/stats', StatsSchema, token)).allTime).toMatchObject({ answers: 1, correct: 1 });
  });

  describe('7. the same malformed input gets the same error code on both surfaces', () => {
    const TOO_LONG = 'a'.repeat(301);
    /** What the chat says for the code the API answers with. */
    const EDIT_REPLY = {
      empty_side: M.editEmpty,
      too_long: M.editTooLong,
      multiple_separators: M.editHasSeparator,
    } as const;

    it.each([
      ['an empty side', '\u{200B}', 'empty_side'],
      ['a side that is too long', TOO_LONG, 'too_long'],
      ['--- inside a side', 'der --- Hund', 'multiple_separators'],
    ] as const)('editing a card: %s', async (_name, text, code) => {
      const w = await createWorld();
      await w.bh.text('der Hund --- собака');
      const token = await w.webLogin();
      const [card] = (await w.get('/api/cards', CardPageSchema, token)).items;
      if (card === undefined) throw new Error('no card');

      for (const side of ['foreign', 'native'] as const) {
        const error = fail(await w.call('PATCH', `/api/cards/${card.id}`, { token, body: { [side]: text } }), 400, 'validation');
        expect(error.details).toEqual({ field: side, reason: code });

        await w.bh.command('words');
        await w.bh.press(`c:v:${card.id}`);
        await w.bh.press(`c:${side === 'foreign' ? 'f' : 'n'}:${card.id}`);
        await w.bh.text(text);
        expect(w.bh.lastSent()).toBe(EDIT_REPLY[code]);
        await w.bh.command('cancel');
      }

      // Neither surface changed the card.
      expect((await w.get(`/api/cards/${card.id}`, CardResponseSchema, token)).card).toEqual(card);
    });

    it('editing a card into an exact duplicate of another one', async () => {
      const w = await createWorld();
      await w.bh.text('der Hund --- собака\ndas Tier --- собака');
      const token = await w.webLogin();
      const cards = (await w.get('/api/cards', CardPageSchema, token)).items;
      const hund = cards.find((card) => card.foreign === 'der Hund');
      const tier = cards.find((card) => card.foreign === 'das Tier');
      if (hund === undefined || tier === undefined) throw new Error('cards are missing');

      const error = fail(await w.call('PATCH', `/api/cards/${hund.id}`, { token, body: { foreign: 'Das  tier!' } }), 409, 'duplicate');
      expect(error.details).toEqual({ existingId: tier.id });

      await w.bh.command('words');
      await w.bh.press(`c:v:${hund.id}`);
      await w.bh.press(`c:f:${hund.id}`);
      await w.bh.text('Das  tier!');
      expect(w.bh.lastSent()).toBe(M.editDuplicate);

      expect(pairsOf((await w.get('/api/cards', CardPageSchema, token)).items).sort()).toEqual(['das Tier | собака', 'der Hund | собака']);
    });

    it.each([
      ['an empty side', '--- собака', 'empty_side'],
      ['a side that is too long', `${TOO_LONG} --- собака`, 'too_long'],
      ['two separators', 'eins --- zwei --- drei', 'multiple_separators'],
    ] as const)('adding a card: %s', async (_name, line, code) => {
      const w = await createWorld();
      const token = await w.webLogin();

      const result = await w.post('/api/cards', AddCardsResultSchema, token, { text: line });
      expect(result).toMatchObject({ added: [], duplicates: [], errors: [{ line: 1, error: code }], batchId: null });

      await w.bh.text(line);
      expect(w.bh.lastSent()).toBe(M.addReport(result, false));
      expect(w.bh.lastSent()).toContain(ADD_ERROR_COPY[code]);
      expect((await w.get('/api/cards', CardPageSchema, token)).total).toBe(0);
    });
  });

  it('8. /logout in the chat ends a session obtained through the API; logout-all through the API kills a login link issued by /app', async () => {
    const w = await createWorld();
    const first = await w.webLogin();
    await w.get('/api/me', MeResponseSchema, first);

    await w.bh.command('logout');
    expect(w.bh.lastSent()).toBe(M.loggedOutEverywhere(1));
    fail(await w.call('GET', '/api/me', { token: first }), 401, 'unauthorized');

    const second = await w.webLogin();
    await w.bh.command('app');
    const unusedLink = w.linkToken();
    noContent(await w.call('POST', '/api/auth/logout-all', { token: second }));

    fail(await w.call('POST', '/api/auth/link', { body: { token: unusedLink } }), 401, 'unauthorized');
    fail(await w.call('GET', '/api/me', { token: second }), 401, 'unauthorized');

    // Both surfaces can still sign the user in again.
    await w.get('/api/me', MeResponseSchema, await w.webLogin());
  });

  it('9. the add report of the chat and the AddCardsResult of the API describe the same lines for the same text', async () => {
    const w = await createWorld();
    const lines = [
      'der Hund --- собака', // 1 added
      'кішка --- die Katze', // 2 a duplicate of an existing card, sides the other way round
      'das Haus \u{2014} дім', // 3 added: a lone dash between two scripts
      'der Hund --- собака', // 4 a duplicate of line 1
      'без роздільника', // 5
      '--- порожньо', // 6
      'eins --- zwei --- drei', // 7
      `${'x'.repeat(301)} --- задовго`, // 8
    ];
    const text = lines.join('\n');

    // Two users with the same cards: one adds the text in the chat, the other through the API.
    await w.bh.text('die Katze --- кішка');
    const chatUser = await w.webLogin(USER_ID);
    const apiUser = await w.webLogin(OTHER_USER_ID);
    await w.post('/api/cards', AddCardsResultSchema, apiUser, { foreign: 'die Katze', native: 'кішка' });

    const result = await w.post('/api/cards', AddCardsResultSchema, apiUser, { text });
    expect(pairsOf(result.added)).toEqual(['der Hund | собака', 'das Haus | дім']);
    expect(result.duplicates.map((d) => [d.line, d.raw])).toEqual([
      [2, lines[1]],
      [4, lines[3]],
    ]);
    expect(result.errors.map((e) => [e.line, e.error])).toEqual([
      [5, 'no_separator'],
      [6, 'empty_side'],
      [7, 'multiple_separators'],
      [8, 'too_long'],
    ]);

    await w.bh.text(text);
    const report = w.bh.lastSent();
    // The chat report is exactly the API result put into words…
    expect(report).toBe(M.addReport(result, false));
    // …with the same counts and the same line numbers in it.
    expect(report).toContain(ADD_REPORT_COPY.added(2));
    expect(report).toContain(ADD_REPORT_COPY.duplicates(2));
    expect(report).toContain(ADD_REPORT_COPY.problems(4));
    for (const error of result.errors) expect(report).toContain(`${ADD_REPORT_COPY.lineLabel(error.line)}:`);

    // Both users own the same cards now.
    const mine = await w.get('/api/cards', CardPageSchema, chatUser);
    const theirs = await w.get('/api/cards', CardPageSchema, apiUser);
    expect(pairsOf(mine.items)).toEqual(pairsOf(theirs.items));
    expect(mine.total).toBe(3);
  });
  it('10. a grammar round is per surface: the chat and the web each have their own, and both answers land in the same statistics', async () => {
    const w = await createWorld();
    const token = await w.webLogin();
    const me = await w.get('/api/me', MeResponseSchema, token);

    const web = await w.post('/api/modules/start', GrammarRoundStateSchema, token, { topic: 'modal-verbs', exercise: 'sentences' });
    await w.bh.press('g:x:modal-verbs:s');
    const chatItem = activeItem(w.bh.h.services.grammar.state(USER_ID, 'bot'));
    // the two rounds are independent: the web's round is still the one it started
    expect(await w.get('/api/modules/state', GrammarRoundStateSchema, token)).toEqual(web);

    const webItem = activeItem(web);
    expect((await w.post('/api/modules/answer', GrammarAnswerResultSchema, token, { itemId: webItem, answer: expectedOf(webItem) })).verdict).toBe('correct');
    await w.bh.text(expectedOf(chatItem));
    expect(w.bh.sent().at(-2)).toBe('\u2705 <b>Правильно</b>');

    const stats = await w.get('/api/stats', StatsSchema, token);
    expect(stats.grammar).toEqual({ answers: 2, accuracy: 100 });
    expect(stats.today.answers).toBe(2);
    await w.bh.command('stats');
    expect(w.bh.sent()).toContain(M.stats(stats, me.settings.mode, me.user));
    expect(w.bh.lastSent()).toContain(`Модулі: ${countUk(2, ANSWER_FORMS)}, точність 100%`);
  });

  it('12. modules 3 and 4 on both surfaces: the chat menu has the API exercises, the reference buttons exist iff the topic has a table, and a picture answer counts in both', async () => {
    const w = await createWorld();
    const token = await w.webLogin();
    await w.bh.command('modules');
    for (const topicId of ['separable-verbs', 'emotions']) {
      const detail = await w.get(`/api/modules/${topicId}`, GrammarTopicDetailSchema, token);
      await w.bh.press(`g:t:${topicId}`, { messageId: w.bh.idOf(GRAMMAR_COPY.moduleLabel(detail.number)) });
      const buttons = dataOf(w.bh.lastKeyboard()).flat();
      expect(buttons.filter((d) => d?.startsWith('g:e:'))).toEqual(detail.exercises.map((e) => encodeGrammarExercise(topicId, e.kind)));
      expect(buttons.some((d) => d?.startsWith('g:r:'))).toBe(detail.reference !== null);
    }

    const web = await w.post('/api/modules/start', GrammarRoundStateSchema, token, { topic: 'emotions', exercise: 'pictures' });
    await w.bh.press('g:x:emotions:p');
    const chatItem = activeItem(w.bh.h.services.grammar.state(USER_ID, 'bot'));
    expect((await w.post('/api/modules/answer', GrammarAnswerResultSchema, token, { itemId: activeItem(web), answer: expectedOf(activeItem(web)) })).verdict).toBe('correct');
    await w.bh.text(expectedOf(chatItem));
    expect(w.bh.sent().at(-2)).toBe('\u2705 <b>Правильно</b>');

    const stats = await w.get('/api/stats', StatsSchema, token);
    expect(stats.grammar).toEqual({ answers: 2, accuracy: 100 });
  });

  it("11. a words session on the web ends the web's grammar round only: the chat's round goes on", async () => {
    const w = await createWorld();
    await w.bh.text('der Hund --- собака\ndie Katze --- кішка');
    const token = await w.webLogin();
    const webRound = await w.post('/api/modules/start', GrammarRoundStateSchema, token, { topic: 'modal-verbs', exercise: 'forms' });
    await w.bh.press('g:x:modal-verbs:s');
    const chatItem = activeItem(w.bh.h.services.grammar.state(USER_ID, 'bot'));

    expect((await w.post('/api/training/start', TrainingStateSchema, token)).status).toBe('asking');
    expect(await w.get('/api/modules/state', GrammarRoundStateSchema, token)).toEqual({ status: 'idle' });
    const webItem = activeItem(webRound);
    fail(await w.call('POST', '/api/modules/answer', { token, body: { itemId: webItem, answer: expectedOf(webItem) } }), 409, 'no_session');

    expect(activeItem(w.bh.h.services.grammar.state(USER_ID, 'bot'))).toBe(chatItem);
    await w.bh.text(expectedOf(chatItem));
    expect(w.bh.sent().at(-2)).toBe('\u2705 <b>Правильно</b>');
  });

  it('13. modules 5 and 6 on both surfaces: the chat menu has the API exercises, the variant set in the chat is the web\'s and back, a clock answer counts in both', async () => {
    const w = await createWorld();
    const token = await w.webLogin();
    await w.bh.command('modules');
    for (const topicId of ['clock', 'imperative']) {
      const detail = await w.get(`/api/modules/${topicId}`, GrammarTopicDetailSchema, token);
      await w.bh.press(`g:t:${topicId}`, { messageId: w.bh.idOf(GRAMMAR_COPY.moduleLabel(detail.number)) });
      const buttons = dataOf(w.bh.lastKeyboard()).flat();
      expect(buttons.filter((d) => d?.startsWith('g:e:'))).toEqual(detail.exercises.map((e) => encodeGrammarExercise(topicId, e.kind)));
      expect(buttons.filter((d) => d?.startsWith('g:vm:'))).toEqual(detail.variants.map((v) => `g:vm:${topicId}:${v.id}`));
      expect(buttons.some((d) => d?.startsWith('g:r:'))).toBe(false);
    }

    // the variant chosen in the chat is the web's, and the one chosen on the web is the chat's
    await w.bh.press('g:vm:clock:official', { messageId: w.bh.idOf(GRAMMAR_COPY.moduleLabel(5)) });
    expect((await w.get('/api/modules/clock', GrammarTopicDetailSchema, token)).variant).toBe('official');
    await w.post('/api/modules/clock/variant', GrammarTopicDetailSchema, token, { variant: 'informal' });
    await w.bh.press('g:t:clock', { messageId: w.bh.idOf(GRAMMAR_COPY.moduleLabel(5)) });
    expect(w.bh.lastKeyboard().flat().find((b) => b.callback_data === 'g:vm:clock:informal')!.text).toContain('✓');

    const web = await w.post('/api/modules/start', GrammarRoundStateSchema, token, { topic: 'clock', exercise: 'clock-face' });
    await w.bh.press('g:x:clock:k');
    const chatItem = activeItem(w.bh.h.services.grammar.state(USER_ID, 'bot'));
    expect(chatItem).toMatch(/-i$/);
    expect((await w.post('/api/modules/answer', GrammarAnswerResultSchema, token, { itemId: activeItem(web), answer: expectedOf(activeItem(web)) })).verdict).toBe('correct');
    await w.bh.text(expectedOf(chatItem));
    expect(w.bh.sent().some((text) => text.startsWith('\u2705 <b>Правильно</b>'))).toBe(true);

    const stats = await w.get('/api/stats', StatsSchema, token);
    expect(stats.grammar).toEqual({ answers: 2, accuracy: 100 });
  });
});
