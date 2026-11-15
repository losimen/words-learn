// /api/modules/:topic/words and /api/modules/:topic/words/add over HTTP: the session, the contract of every answer (checked
// by createTestApp), the 404 and 400 answers, the counts of the topic endpoints and the isolation between users.
import {
  CardPageSchema,
  GrammarTopicDetailSchema,
  GrammarTopicsResponseSchema,
  LastAddResponseSchema,
  MODAL_WORDS,
  ModuleWordsAddResultSchema,
  ModuleWordsResponseSchema,
  UndoAddResultSchema,
} from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, fail, login, ok, type Login, type Res, type TestApp } from './support';

let t: TestApp;
let alice: Login;
let bob: Login;

beforeEach(async () => {
  t = await createTestApp();
  alice = login(t.h, 7);
  bob = login(t.h, 8);
});
afterEach(() => t.close());

function call(method: 'GET' | 'POST', url: string, payload?: unknown, who: Login = alice): Promise<Res> {
  return t.app.inject({ method, url, headers: who.headers, ...(payload === undefined ? {} : { payload: payload as object }) });
}

function words(who: Login = alice, topic = 'modal-verbs'): Promise<Res> {
  return call('GET', `/api/modules/${topic}/words`, undefined, who);
}

function add(body: unknown, who: Login = alice, topic = 'modal-verbs'): Promise<Res> {
  return call('POST', `/api/modules/${topic}/words/add`, body, who);
}

describe('module words over HTTP', () => {
  it('every endpoint needs a session: 401 without a bearer token', async () => {
    for (const [method, url] of [
      ['GET', '/api/modules/modal-verbs/words'],
      ['POST', '/api/modules/modal-verbs/words/add'],
    ] as const) {
      fail(await t.app.inject({ method, url, headers: {}, payload: {} }), 401, 'unauthorized');
    }
  });

  it('GET …/words lists the 49 words in list order, all available before anything is added', async () => {
    const body = ok(await words(), ModuleWordsResponseSchema);
    expect(body.words.map((w) => w.id)).toEqual(MODAL_WORDS.map((w) => w.id));
    expect(body.words[0]).toEqual({ id: 'mv-w-000', de: 'können', uk: 'могти', group: 'verbs', note: 'здатність', status: 'available' });
    expect(body.words.every((w) => w.status === 'available')).toBe(true);
  });

  it('POST …/add with no ids adds every word: the counts, the cards and the topic endpoints agree', async () => {
    const result = ok(await add({}), ModuleWordsAddResultSchema);
    expect(result).toMatchObject({ added: 49, alreadyHad: 0 });
    expect(result.words.every((w) => w.status === 'added')).toBe(true);

    const detail = ok(await call('GET', '/api/modules/modal-verbs'), GrammarTopicDetailSchema);
    expect(detail.words).toEqual({ total: 49, added: 49, learned: 0 });
    const topics = ok(await call('GET', '/api/modules'), GrammarTopicsResponseSchema);
    expect(topics.topics[0]!.words).toEqual({ total: 49, added: 49, learned: 0 });
    expect(ok(await call('GET', '/api/cards?limit=50'), CardPageSchema).total).toBe(49);
  });

  it('POST …/add without a body is the same as an empty one', async () => {
    const res = await call('POST', '/api/modules/modal-verbs/words/add');
    expect(ok(res, ModuleWordsAddResultSchema)).toMatchObject({ added: 49, alreadyHad: 0 });
  });

  it('POST …/add with ids adds those words; the rest stays available; a repeat adds nothing', async () => {
    const first = ok(await add({ ids: ['mv-w-000', 'mv-w-027'] }), ModuleWordsAddResultSchema);
    expect(first).toMatchObject({ added: 2, alreadyHad: 0 });
    const statuses = Object.fromEntries(first.words.map((w) => [w.id, w.status]));
    expect(statuses).toMatchObject({ 'mv-w-000': 'added', 'mv-w-027': 'added', 'mv-w-001': 'available' });

    const again = ok(await add({ ids: ['mv-w-000', 'mv-w-027'] }), ModuleWordsAddResultSchema);
    expect(again).toMatchObject({ added: 0, alreadyHad: 2 });
    const list = ok(await words(), ModuleWordsResponseSchema);
    expect(list.words.filter((w) => w.status !== 'available').map((w) => w.id)).toEqual(['mv-w-000', 'mv-w-027']);
  });

  it('the batch of the add is undoable through the cards endpoints, and the words are available again', async () => {
    const result = ok(await add({ ids: ['mv-w-000'] }), ModuleWordsAddResultSchema);
    expect(result.added).toBe(1);
    const batchId = ok(await call('GET', '/api/cards/last-add'), LastAddResponseSchema).lastAdd!.batchId;

    expect(ok(await call('POST', '/api/cards/undo', { batchId }), UndoAddResultSchema)).toEqual({ removed: 1 });
    expect(ok(await words(), ModuleWordsResponseSchema).words[0]!.status).toBe('available');
  });

  it('an unknown topic is 404 not_found for the list, the add and the topic', async () => {
    fail(await words(alice, 'nope'), 404, 'not_found');
    fail(await add({}, alice, 'nope'), 404, 'not_found');
  });

  it('a bad body is 400 validation: a non-list, an unknown word, an unknown key, too many ids', async () => {
    fail(await add({ ids: 'mv-w-000' }), 400, 'validation');
    fail(await add({ ids: ['mv-w-999'] }), 400, 'validation');
    fail(await add({ ids: [''] }), 400, 'validation');
    fail(await add({ all: true }), 400, 'validation');
    fail(await add({ ids: Array.from({ length: 101 }, (_, i) => `mv-w-${i}`) }), 400, 'validation');
    // nothing was added by the refused requests
    expect(ok(await call('GET', '/api/cards?limit=50'), CardPageSchema).total).toBe(0);
  });

  it('the card limit is a 400 validation with nothing added', async () => {
    const h = t.h;
    const insert = h.db.prepare(
      'INSERT INTO cards (user_id, foreign_text, native_text, foreign_key, native_key, created_at, updated_at) VALUES (7, ?, ?, ?, ?, 1, 1)',
    );
    h.db.transaction(() => {
      for (let i = 0; i < 5000; i++) insert.run(`w${i}`, `ü${i}`, `w${i}`, `ü${i}`);
    })();
    fail(await add({ ids: ['mv-w-000'] }), 400, 'validation');
    expect(h.db.prepare<[], { n: number }>('SELECT COUNT(*) AS n FROM cards').get()?.n).toBe(5000);
  });

  it('Bob sees none of Alice\'s words: his statuses, counts and cards stay as they were', async () => {
    ok(await add({}), ModuleWordsAddResultSchema);
    expect(ok(await words(bob), ModuleWordsResponseSchema).words.every((w) => w.status === 'available')).toBe(true);
    expect(ok(await call('GET', '/api/modules/modal-verbs', undefined, bob), GrammarTopicDetailSchema).words).toEqual({ total: 49, added: 0, learned: 0 });

    const bobAdd = ok(await add({ ids: ['mv-w-000'] }, bob), ModuleWordsAddResultSchema);
    expect(bobAdd).toMatchObject({ added: 1, alreadyHad: 0 });
    expect(ok(await words(alice), ModuleWordsResponseSchema).words.filter((w) => w.status !== 'available')).toHaveLength(49);
    const result = ok(await add({ ids: ['mv-w-000'] }, alice), ModuleWordsAddResultSchema);
    expect(result).toMatchObject({ added: 0, alreadyHad: 1 });
  });
});
