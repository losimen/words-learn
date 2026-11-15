import {
  AddCardsResultSchema,
  CardPageSchema,
  CardResponseSchema,
  LastAddResponseSchema,
  MAX_BULK_TEXT_LENGTH,
  UndoAddResultSchema,
  UNDO_WINDOW_MS,
  type CardDto,
} from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seedCards, TEST_NOW } from '../helpers/harness';
import { createTestApp, fail, login, MINUTE, noContent, ok, type Login, type Res, type TestApp } from './support';

let t: TestApp;
let alice: Login;
let bob: Login;

beforeEach(async () => {
  t = await createTestApp();
  alice = login(t.h, 7);
  bob = login(t.h, 8);
});
afterEach(() => t.close());

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

function call(method: Method, url: string, payload?: unknown, who: Login = alice): Promise<Res> {
  return t.app.inject({ method, url, headers: who.headers, ...(payload === undefined ? {} : { payload: payload as object }) });
}

function listOf(userId: number): CardDto[] {
  return t.h.services.cards.list(userId, { limit: 50 }).items;
}

describe('POST /api/cards', () => {
  it('adds the cards of a text and reports duplicates and bad lines inside the 200 result', async () => {
    const res = await call('POST', '/api/cards', { text: 'der Hund --- собака\nKatze\nder Hund --- собака' });

    const result = ok(res, AddCardsResultSchema);
    expect(result.added.map((card) => [card.foreign, card.native, card.stage])).toEqual([['der Hund', 'собака', 'new']]);
    expect(result.duplicates).toEqual([{ line: 3, raw: 'der Hund --- собака', existing: result.added[0] }]);
    expect(result.errors).toEqual([{ line: 2, raw: 'Katze', error: 'no_separator' }]);
    expect(result.batchId).toEqual(expect.any(Number));
    expect(result.undoableUntil).toBe(TEST_NOW + UNDO_WINDOW_MS);
    expect(listOf(alice.userId)).toEqual(result.added);
  });

  it('adds a pair through the same pipeline (the swap rule applies)', async () => {
    const res = await call('POST', '/api/cards', { foreign: 'кішка', native: 'die Katze' });

    const result = ok(res, AddCardsResultSchema);
    expect(result.added.map((card) => [card.foreign, card.native])).toEqual([['die Katze', 'кішка']]);
    expect(result.errors).toEqual([]);
  });

  it('keeps the two sides of a pair in their fields when no swap applies', async () => {
    const result = ok(await call('POST', '/api/cards', { foreign: 'der Hund', native: 'dog' }), AddCardsResultSchema);

    expect(result.added.map((card) => [card.foreign, card.native])).toEqual([['der Hund', 'dog']]);
  });

  it('hands the request to cards.add as it came: the text untouched, the two sides under their own names', async () => {
    const inputs: unknown[] = [];
    await t.close();
    t = await createTestApp({
      services: (services) => ({
        ...services,
        cards: {
          ...services.cards,
          add(userId, input) {
            inputs.push([userId, input]);
            return services.cards.add(userId, input);
          },
        },
      }),
    });
    alice = login(t.h, 7);

    ok(await call('POST', '/api/cards', { text: '  der Hund --- собака \n' }), AddCardsResultSchema);
    ok(await call('POST', '/api/cards', { foreign: ' die Katze ', native: 'кішка' }), AddCardsResultSchema);

    expect(inputs).toEqual([
      [7, { kind: 'text', text: '  der Hund --- собака \n' }],
      [7, { kind: 'pair', foreign: ' die Katze ', native: 'кішка' }],
    ]);
  });

  it('reports an empty side of a pair in the 200 result, not as a request error', async () => {
    const result = ok(await call('POST', '/api/cards', { foreign: '', native: 'кішка' }), AddCardsResultSchema);

    expect(result.added).toEqual([]);
    expect(result.errors.map((error) => error.error)).toEqual(['empty_side']);
    expect(result.batchId).toBeNull();
    expect(result.undoableUntil).toBeNull();
  });

  it('accepts a text of exactly MAX_BULK_TEXT_LENGTH characters', async () => {
    const line = 'das Wort --- слово\n';
    const text = line.repeat(Math.ceil(MAX_BULK_TEXT_LENGTH / line.length)).slice(0, MAX_BULK_TEXT_LENGTH);
    expect(text).toHaveLength(MAX_BULK_TEXT_LENGTH);

    ok(await call('POST', '/api/cards', { text }), AddCardsResultSchema);
  });

  it('rejects a text longer than MAX_BULK_TEXT_LENGTH with 400 validation', async () => {
    const res = await call('POST', '/api/cards', { text: 'x'.repeat(MAX_BULK_TEXT_LENGTH + 1) });

    const error = fail(res, 400, 'validation');
    expect(error.details).toEqual([{ path: 'text', message: expect.any(String) }]);
    expect(listOf(alice.userId)).toEqual([]);
  });

  it.each([
    ['an empty object', {}],
    ['both shapes mixed', { text: 'a --- б', foreign: 'a', native: 'б' }],
    ['text plus one side', { text: 'a --- б', foreign: 'a' }],
    ['an empty text', { text: '' }],
    ['only one side', { foreign: 'a' }],
    ['an unknown key', { text: 'a --- б', extra: 1 }],
    ['a non-string text', { text: 5 }],
    ['an array', [{ text: 'a --- б' }]],
    ['null', null],
    ['a side longer than 2000 characters', { foreign: 'a'.repeat(2001), native: 'б' }],
  ])('rejects a malformed body with 400 validation: %s', async (_name, payload) => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/cards',
      headers: { ...alice.headers, 'content-type': 'application/json' },
      payload: JSON.stringify(payload),
    });

    const error = fail(res, 400, 'validation');
    expect(error.details).toEqual(expect.arrayContaining([{ path: expect.any(String), message: expect.any(String) }]));
    expect(listOf(alice.userId)).toEqual([]);
  });

  it('rejects a body that is not JSON with 400 validation', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/cards',
      headers: { ...alice.headers, 'content-type': 'application/json' },
      payload: '{"text": "der Hund --- собака"',
    });

    fail(res, 400, 'validation');
    expect(listOf(alice.userId)).toEqual([]);
  });

  it('rejects a body sent with Content-Type: text/plain with 415 and the code validation', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/cards',
      headers: { ...alice.headers, 'content-type': 'text/plain' },
      payload: 'der Hund --- собака',
    });

    fail(res, 415, 'validation');
    expect(listOf(alice.userId)).toEqual([]);
  });

  it('rejects a request without a body', async () => {
    fail(await call('POST', '/api/cards'), 400, 'validation');
  });
});

describe('GET /api/cards', () => {
  it('lists newest first with the defaults offset 0 and limit 30', async () => {
    const seeded = seedCards(t.h, alice.userId, Array.from({ length: 35 }, (_, i) => `Wort${i} --- слово${i}`));

    const page = ok(await call('GET', '/api/cards'), CardPageSchema);

    expect(page).toMatchObject({ total: 35, offset: 0, limit: 30, query: '' });
    expect(page.items).toHaveLength(30);
    expect(page.items.map((card) => card.id)).toEqual(
      seeded
        .map((card) => card.id)
        .reverse()
        .slice(0, 30),
    );
  });

  it('pages with offset and limit', async () => {
    const seeded = seedCards(t.h, alice.userId, Array.from({ length: 12 }, (_, i) => `Wort${i} --- слово${i}`));
    const newestFirst = seeded.map((card) => card.id).reverse();

    const second = ok(await call('GET', '/api/cards?offset=5&limit=5'), CardPageSchema);
    expect(second).toMatchObject({ total: 12, offset: 5, limit: 5 });
    expect(second.items.map((card) => card.id)).toEqual(newestFirst.slice(5, 10));

    const last = ok(await call('GET', '/api/cards?offset=10&limit=50'), CardPageSchema);
    expect(last.items.map((card) => card.id)).toEqual(newestFirst.slice(10));

    const beyond = ok(await call('GET', '/api/cards?offset=100'), CardPageSchema);
    expect(beyond).toMatchObject({ total: 12, offset: 100, items: [] });
  });

  it('searches both sides, forgiving case, punctuation and missing umlauts', async () => {
    seedCards(t.h, alice.userId, ['der Hund --- собака', 'die Katze --- кішка', 'schön --- гарний']);

    const byForeign = ok(await call('GET', '/api/cards?query=KATZE!'), CardPageSchema);
    expect(byForeign.items.map((card) => card.foreign)).toEqual(['die Katze']);
    expect(byForeign).toMatchObject({ total: 1, query: 'KATZE!' });

    const byNative = ok(await call('GET', `/api/cards?query=${encodeURIComponent('собак')}`), CardPageSchema);
    expect(byNative.items.map((card) => card.native)).toEqual(['собака']);

    const byBareVowel = ok(await call('GET', '/api/cards?query=schon'), CardPageSchema);
    expect(byBareVowel.items.map((card) => card.foreign)).toEqual(['schön']);

    const nothing = ok(await call('GET', '/api/cards?query=zzz'), CardPageSchema);
    expect(nothing).toMatchObject({ total: 0, items: [], query: 'zzz' });
  });

  it('returns exactly what the service returns', async () => {
    seedCards(t.h, alice.userId, ['der Hund --- собака', 'die Katze --- кішка']);

    const page = ok(await call('GET', '/api/cards?query=hund&offset=0&limit=10'), CardPageSchema);

    expect(page).toEqual(t.h.services.cards.list(alice.userId, { query: 'hund', offset: 0, limit: 10 }));
  });

  it.each(['limit=51', 'limit=0', 'limit=abc', 'limit=1.5', 'offset=-1', 'offset=abc', `query=${'x'.repeat(201)}`, 'limit=5&limit=6'])(
    'rejects ?%s with 400 validation',
    async (query) => {
      const error = fail(await call('GET', `/api/cards?${query}`), 400, 'validation');
      expect(error.details).toEqual([{ path: expect.stringMatching(/^(limit|offset|query)$/), message: expect.any(String) }]);
    },
  );

  it('accepts limit=50 and a query of 200 characters', async () => {
    ok(await call('GET', '/api/cards?limit=50'), CardPageSchema);
    ok(await call('GET', `/api/cards?query=${'x'.repeat(200)}`), CardPageSchema);
  });

  it('shows only the cards of the session user', async () => {
    seedCards(t.h, alice.userId, ['der Hund --- собака']);
    seedCards(t.h, bob.userId, ['die Katze --- кішка']);

    const page = ok(await call('GET', '/api/cards', undefined, bob), CardPageSchema);

    expect(page.items.map((card) => card.foreign)).toEqual(['die Katze']);
    expect(page.total).toBe(1);
  });
});

describe('GET /api/cards/last-add and POST /api/cards/undo', () => {
  it('last-add is not captured by /:id', async () => {
    const empty = ok(await call('GET', '/api/cards/last-add'), LastAddResponseSchema);
    expect(empty).toEqual({ lastAdd: null });

    const added = ok(await call('POST', '/api/cards', { text: 'der Hund --- собака\ndie Katze --- кішка' }), AddCardsResultSchema);

    const last = ok(await call('GET', '/api/cards/last-add'), LastAddResponseSchema);
    expect(last).toEqual({
      lastAdd: { batchId: added.batchId, count: 2, createdAt: TEST_NOW, undoableUntil: TEST_NOW + UNDO_WINDOW_MS },
    });
  });

  it('undoes a batch: its cards are gone and last-add is empty again', async () => {
    const kept = seedCards(t.h, alice.userId, ['das Haus --- дім']);
    const added = ok(await call('POST', '/api/cards', { text: 'der Hund --- собака\ndie Katze --- кішка' }), AddCardsResultSchema);

    const undone = ok(await call('POST', '/api/cards/undo', { batchId: added.batchId }), UndoAddResultSchema);

    expect(undone).toEqual({ removed: 2 });
    expect(listOf(alice.userId).map((card) => card.id)).toEqual(kept.map((card) => card.id));
  });

  it('undoes an older batch after a newer add, while last-add names the newer one', async () => {
    const older = ok(await call('POST', '/api/cards', { text: 'der Hund --- собака' }), AddCardsResultSchema);
    t.h.clock.advance(MINUTE);
    const newer = ok(await call('POST', '/api/cards', { text: 'die Katze --- кішка' }), AddCardsResultSchema);

    expect(ok(await call('GET', '/api/cards/last-add'), LastAddResponseSchema).lastAdd?.batchId).toBe(newer.batchId);

    expect(ok(await call('POST', '/api/cards/undo', { batchId: older.batchId }), UndoAddResultSchema)).toEqual({ removed: 1 });
    expect(listOf(alice.userId).map((card) => card.foreign)).toEqual(['die Katze']);
  });

  it('answers 409 undo_unavailable for a second undo, an unknown batch and an expired window', async () => {
    const first = ok(await call('POST', '/api/cards', { text: 'der Hund --- собака' }), AddCardsResultSchema);
    ok(await call('POST', '/api/cards/undo', { batchId: first.batchId }), UndoAddResultSchema);

    fail(await call('POST', '/api/cards/undo', { batchId: first.batchId }), 409, 'undo_unavailable');
    fail(await call('POST', '/api/cards/undo', { batchId: 999_999 }), 409, 'undo_unavailable');

    const second = ok(await call('POST', '/api/cards', { text: 'die Katze --- кішка' }), AddCardsResultSchema);
    t.h.clock.advance(UNDO_WINDOW_MS + 1);

    fail(await call('POST', '/api/cards/undo', { batchId: second.batchId }), 409, 'undo_unavailable');
    expect(ok(await call('GET', '/api/cards/last-add'), LastAddResponseSchema)).toEqual({ lastAdd: null });
    expect(listOf(alice.userId).map((card) => card.foreign)).toEqual(['die Katze']);
  });

  it.each([{}, { batchId: 'abc' }, { batchId: 0 }, { batchId: -1 }, { batchId: 1.5 }, { batchId: null }])(
    'rejects the undo body %j with 400 validation',
    async (payload) => {
      fail(await call('POST', '/api/cards/undo', payload), 400, 'validation');
    },
  );

  it('IDOR: user B cannot undo the batch of user A', async () => {
    const added = ok(await call('POST', '/api/cards', { text: 'der Hund --- собака' }), AddCardsResultSchema);

    fail(await call('POST', '/api/cards/undo', { batchId: added.batchId }, bob), 409, 'undo_unavailable');

    expect(listOf(alice.userId)).toHaveLength(1);
    expect(ok(await call('GET', '/api/cards/last-add', undefined, bob), LastAddResponseSchema)).toEqual({ lastAdd: null });
  });
});

describe('GET, PATCH and DELETE /api/cards/:id', () => {
  let card: CardDto;
  let other: CardDto;

  beforeEach(() => {
    [card, other] = seedCards(t.h, alice.userId, ['der Hund --- собака', 'die Katze --- кішка']) as [CardDto, CardDto];
  });

  it('GET returns the card in its envelope', async () => {
    const body = ok(await call('GET', `/api/cards/${card.id}`), CardResponseSchema);
    expect(body).toEqual({ card: t.h.services.cards.get(alice.userId, card.id) });
    expect(body.card).toMatchObject({ foreign: 'der Hund', native: 'собака', stage: 'new' });
  });

  it('GET of a missing id is 404 not_found', async () => {
    fail(await call('GET', '/api/cards/999999'), 404, 'not_found');
  });

  it.each(['abc', '0', '-1', '1.5', '1e3x', '%20', '9007199254740993'])('id=%s is 400 validation for GET, PATCH and DELETE', async (id) => {
    const expected = [{ path: 'id', message: expect.any(String) }];
    expect(fail(await call('GET', `/api/cards/${id}`), 400, 'validation').details).toEqual(expected);
    expect(fail(await call('PATCH', `/api/cards/${id}`, { foreign: 'x' }), 400, 'validation').details).toEqual(expected);
    expect(fail(await call('DELETE', `/api/cards/${id}`), 400, 'validation').details).toEqual(expected);
    expect(listOf(alice.userId)).toHaveLength(2);
  });

  it('PATCH of one side keeps the other', async () => {
    t.h.clock.advance(MINUTE);

    const body = ok(await call('PATCH', `/api/cards/${card.id}`, { native: 'пес' }), CardResponseSchema);

    expect(body.card).toMatchObject({ id: card.id, foreign: 'der Hund', native: 'пес', createdAt: TEST_NOW, updatedAt: TEST_NOW + MINUTE });
    expect(t.h.services.cards.get(alice.userId, card.id)).toEqual(body.card);
  });

  it('PATCH of both sides', async () => {
    const body = ok(await call('PATCH', `/api/cards/${card.id}`, { foreign: 'der Kater', native: 'кіт' }), CardResponseSchema);
    expect(body.card).toMatchObject({ foreign: 'der Kater', native: 'кіт' });
  });

  it.each([
    ['an empty side', { foreign: '   ' }, { field: 'foreign', reason: 'empty_side' }],
    ['a side that is too long', { native: 'я'.repeat(301) }, { field: 'native', reason: 'too_long' }],
    ['a side with a separator', { foreign: 'der --- Hund' }, { field: 'foreign', reason: 'multiple_separators' }],
  ])('PATCH with %s is 400 validation with details { field, reason }', async (_name, payload, details) => {
    const error = fail(await call('PATCH', `/api/cards/${card.id}`, payload), 400, 'validation');

    expect(error.details).toEqual(details);
    expect(t.h.services.cards.get(alice.userId, card.id)).toEqual(card);
  });

  it('PATCH reports the message of the service: `foreign: empty_side`', async () => {
    const res = await call('PATCH', `/api/cards/${card.id}`, { foreign: '   ' });
    expect(res.json()).toEqual({
      error: { code: 'validation', message: 'foreign: empty_side', details: { field: 'foreign', reason: 'empty_side' } },
    });
  });

  it.each([
    ['an empty object', {}],
    ['an unknown key', { foreign: 'x', stage: 'learned' }],
    ['a non-string side', { native: 5 }],
    ['a side longer than 2000 characters', { foreign: 'a'.repeat(2001) }],
  ])('PATCH with a malformed body is 400 validation: %s', async (_name, payload) => {
    const error = fail(await call('PATCH', `/api/cards/${card.id}`, payload), 400, 'validation');
    expect(error.details).toEqual(expect.arrayContaining([{ path: expect.any(String), message: expect.any(String) }]));
    expect(t.h.services.cards.get(alice.userId, card.id)).toEqual(card);
  });

  it('PATCH that would duplicate another card is 409 duplicate with details { existingId }', async () => {
    const error = fail(await call('PATCH', `/api/cards/${card.id}`, { foreign: 'Die Katze!', native: 'Кішка' }), 409, 'duplicate');

    expect(error.details).toEqual({ existingId: other.id });
    expect(t.h.services.cards.get(alice.userId, card.id)).toEqual(card);
  });

  it('PATCH of a missing id is 404 not_found', async () => {
    fail(await call('PATCH', '/api/cards/999999', { foreign: 'x' }), 404, 'not_found');
  });

  it('DELETE answers 204 and the card is gone', async () => {
    noContent(await call('DELETE', `/api/cards/${card.id}`));

    fail(await call('GET', `/api/cards/${card.id}`), 404, 'not_found');
    fail(await call('DELETE', `/api/cards/${card.id}`), 404, 'not_found');
    expect(listOf(alice.userId).map((c) => c.id)).toEqual([other.id]);
  });

  it('IDOR: user B gets 404 on the card of user A for GET, PATCH and DELETE, and the card is untouched', async () => {
    fail(await call('GET', `/api/cards/${card.id}`, undefined, bob), 404, 'not_found');
    fail(await call('PATCH', `/api/cards/${card.id}`, { foreign: 'gestohlen' }, bob), 404, 'not_found');
    fail(await call('DELETE', `/api/cards/${card.id}`, undefined, bob), 404, 'not_found');

    expect(t.h.services.cards.get(alice.userId, card.id)).toEqual(card);
    expect(listOf(alice.userId)).toHaveLength(2);
  });

  it('IDOR: the 404 for a foreign card is the same as for a card that does not exist', async () => {
    const foreign = await call('GET', `/api/cards/${card.id}`, undefined, bob);
    const missing = await call('GET', '/api/cards/999999', undefined, bob);

    const withoutId = (message: string): string => message.replace(/\d+/g, '<id>');
    expect(withoutId(fail(foreign, 404, 'not_found').message)).toBe(withoutId(fail(missing, 404, 'not_found').message));
    expect(Object.keys(foreign.json())).toEqual(Object.keys(missing.json()));
  });
});
