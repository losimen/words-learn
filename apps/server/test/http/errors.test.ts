import { request as httpRequest } from 'node:http';
import { AddCardsResultSchema, ErrorCodeSchema, MAX_BULK_TEXT_LENGTH, StatsSchema, type ErrorCode } from '@words/core';
import { afterEach, describe, expect, it } from 'vitest';
import type { Services } from '../../src/contracts';
import { AppError, HTTP_STATUS } from '../../src/errors';
import { BODY_LIMIT_BYTES } from '../../src/http/app';
import { createTestApp, fail, login, ok, type TestApp } from './support';

let t: TestApp;
afterEach(() => t.close());

/** Services whose stats.get throws whatever the test wants. */
function throwing(thrown: () => unknown): (services: Services) => Services {
  return (services) => ({
    ...services,
    stats: {
      get() {
        throw thrown();
      },
    },
  });
}

describe('error handler', () => {
  it('a service that throws a non-AppError -> 500 internal without leaking the message', async () => {
    t = await createTestApp({ services: throwing(() => new TypeError('secret detail: SELECT * FROM users')) });

    const res = await t.app.inject({ method: 'GET', url: '/api/stats', headers: login(t.h).headers });

    expect(fail(res, 500, 'internal')).toEqual({ code: 'internal', message: 'Internal error' });
    expect(res.body).not.toContain('secret');
    expect(res.body).not.toContain('SELECT');
    expect(res.body).not.toContain('TypeError');
  });

  it.each([
    ['a string', () => 'secret detail'],
    ['null', () => null],
    ['undefined', () => undefined],
    ['a plain object', () => ({ secret: 'detail' })],
    ['an error that claims a 5xx status', () => Object.assign(new Error('secret detail'), { statusCode: 502 })],
    ['an error with a non-numeric status', () => Object.assign(new Error('secret detail'), { statusCode: '400' })],
  ])('a service that throws %s -> 500 internal', async (_name, thrown) => {
    t = await createTestApp({ services: throwing(thrown) });

    const res = await t.app.inject({ method: 'GET', url: '/api/stats', headers: login(t.h).headers });

    expect(fail(res, 500, 'internal')).toEqual({ code: 'internal', message: 'Internal error' });
    expect(res.body).not.toContain('secret');
  });

  it('covers every error code of the contract', () => {
    expect([...ErrorCodeSchema.options].sort()).toEqual(Object.keys(HTTP_STATUS).sort());
    expect(HTTP_STATUS).toEqual({
      validation: 400,
      unauthorized: 401,
      not_found: 404,
      duplicate: 409,
      stale_question: 409,
      no_session: 409,
      undo_unavailable: 409,
      rate_limited: 429,
      unavailable: 503,
      internal: 500,
    });
  });

  it.each(ErrorCodeSchema.options)(
    "AppError('%s') -> its HTTP status, its message and its details",
    async (code: ErrorCode) => {
      t = await createTestApp({ services: throwing(() => new AppError(code, `about ${code}`, { hint: code })) });

      const res = await t.app.inject({ method: 'GET', url: '/api/stats', headers: login(t.h).headers });

      expect(res.statusCode).toBe(HTTP_STATUS[code]);
      expect(res.json()).toEqual({ error: { code, message: `about ${code}`, details: { hint: code } } });
    },
  );

  it('an AppError without a message or details sends the code as the message and no details key', async () => {
    t = await createTestApp({ services: throwing(() => new AppError('not_found')) });

    const res = await t.app.inject({ method: 'GET', url: '/api/stats', headers: login(t.h).headers });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: 'not_found', message: 'not_found' } });
  });

  it('the app keeps serving after an error', async () => {
    let fails = true;
    t = await createTestApp({
      services: (services) => ({
        ...services,
        stats: {
          get(userId) {
            if (fails) throw new Error('boom');
            return services.stats.get(userId);
          },
        },
      }),
    });
    const user = login(t.h);

    fail(await t.app.inject({ method: 'GET', url: '/api/stats', headers: user.headers }), 500, 'internal');
    fails = false;

    ok(await t.app.inject({ method: 'GET', url: '/api/stats', headers: user.headers }), StatsSchema);
  });
});

describe("Fastify's own client errors keep their status and get the code validation", () => {
  it('a body over the limit -> 413', async () => {
    t = await createTestApp();
    const payload = JSON.stringify({ text: 'x'.repeat(BODY_LIMIT_BYTES) });

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/cards',
      headers: { ...login(t.h).headers, 'content-type': 'application/json' },
      payload,
    });

    const error = fail(res, 413, 'validation');
    expect(error.message).toBe('Request body is too large');
    expect(error.details).toBeUndefined();
  });

  it('the limit is 131 072 bytes: a body of exactly that size is parsed, one byte more is not', async () => {
    t = await createTestApp();
    const user = login(t.h);
    const bodyOf = (bytes: number): string => {
      const empty = JSON.stringify({ text: '' });
      return JSON.stringify({ text: 'x'.repeat(bytes - Buffer.byteLength(empty)) });
    };
    expect(BODY_LIMIT_BYTES).toBe(131_072);
    expect(Buffer.byteLength(bodyOf(BODY_LIMIT_BYTES))).toBe(BODY_LIMIT_BYTES);

    const atLimit = await t.app.inject({
      method: 'POST',
      url: '/api/cards',
      headers: { ...user.headers, 'content-type': 'application/json' },
      payload: bodyOf(BODY_LIMIT_BYTES),
    });
    const overLimit = await t.app.inject({
      method: 'POST',
      url: '/api/cards',
      headers: { ...user.headers, 'content-type': 'application/json' },
      payload: bodyOf(BODY_LIMIT_BYTES + 1),
    });

    // Parsed, and then rejected by the schema (the text is longer than MAX_BULK_TEXT_LENGTH).
    fail(atLimit, 400, 'validation');
    fail(overLimit, 413, 'validation');
  });

  it('the largest valid bulk add fits into the limit, however JSON has to escape its characters', async () => {
    t = await createTestApp();
    const user = login(t.h);
    // The worst case: every character is escaped as six bytes (\u0001).
    const escaped = JSON.stringify({ text: '\u{1}'.repeat(MAX_BULK_TEXT_LENGTH) });
    const wide = JSON.stringify({ text: '\u{1F600}'.repeat(MAX_BULK_TEXT_LENGTH / 2) });
    expect(Buffer.byteLength(escaped)).toBe(6 * MAX_BULK_TEXT_LENGTH + Buffer.byteLength(JSON.stringify({ text: '' })));
    expect(Buffer.byteLength(escaped)).toBeLessThan(BODY_LIMIT_BYTES);

    for (const payload of [escaped, wide]) {
      const res = await t.app.inject({ method: 'POST', url: '/api/cards', headers: { ...user.headers, 'content-type': 'application/json' }, payload });
      // Accepted as a request; that the text holds no card is reported inside the result.
      expect(ok(res, AddCardsResultSchema).added).toEqual([]);
    }
  });

  it('the limit also holds for a body that does not announce its size (chunked, over a real socket) -> 413', async () => {
    t = await createTestApp();
    const user = login(t.h);
    await t.app.listen({ port: 0, host: '127.0.0.1' });
    const address = t.app.server.address();
    if (address === null || typeof address === 'string') throw new Error('not listening on a port');

    const answer = await new Promise<{ status: number; contentType: string | undefined; body: string }>((resolve, reject) => {
      let answered = false;
      const req = httpRequest(
        { host: '127.0.0.1', port: address.port, method: 'POST', path: '/api/cards', headers: { ...user.headers, 'content-type': 'application/json', 'transfer-encoding': 'chunked' } },
        (res) => {
          answered = true;
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => (body += chunk));
          res.on('error', () => undefined);
          res.on('close', () => resolve({ status: res.statusCode ?? 0, contentType: res.headers['content-type'], body }));
        },
      );
      // The server answers and closes while the rest of the body may still be on its way: only an error before the answer counts.
      req.on('error', (error) => {
        if (!answered) reject(error);
      });
      req.write('{"text":"');
      req.write('x'.repeat(BODY_LIMIT_BYTES));
      req.end('"}');
    });

    expect(answer.status).toBe(413);
    expect(answer.contentType).toBe('application/json; charset=utf-8');
    expect(JSON.parse(answer.body)).toEqual({ error: { code: 'validation', message: 'Request body is too large' } });
    expect(t.h.services.cards.list(user.userId).total).toBe(0);
  });

  it('malformed JSON -> 400', async () => {
    t = await createTestApp();

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/training/answer',
      headers: { ...login(t.h).headers, 'content-type': 'application/json' },
      payload: '{"questionId": "q1", "answer": "my-private-answer',
    });

    fail(res, 400, 'validation');
    expect(res.body).not.toContain('my-private-answer');
  });

  it('a body that tries to pollute the prototype -> 400', async () => {
    t = await createTestApp();

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/cards',
      headers: { ...login(t.h).headers, 'content-type': 'application/json' },
      payload: '{"text": "a --- б", "__proto__": {"admin": true}}',
    });

    fail(res, 400, 'validation');
  });

  it.each(['text/plain', 'application/xml', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'application/octet-stream'])(
    'an unsupported Content-Type (%s) -> 415',
    async (contentType) => {
      t = await createTestApp();

      const res = await t.app.inject({
        method: 'POST',
        url: '/api/cards',
        headers: { ...login(t.h).headers, 'content-type': contentType },
        payload: 'text=der Hund --- собака',
      });

      fail(res, 415, 'validation');
      expect(t.h.services.cards.list(7).total).toBe(0);
    },
  );

  it('application/json with a charset parameter is JSON', async () => {
    t = await createTestApp();

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/cards',
      headers: { ...login(t.h).headers, 'content-type': 'application/json; charset=utf-8' },
      payload: JSON.stringify({ text: 'der Hund --- собака' }),
    });

    expect(ok(res, AddCardsResultSchema).added).toHaveLength(1);
    expect(t.h.services.cards.list(7).items.map((card) => card.native)).toEqual(['собака']);
  });
});
