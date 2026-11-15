import { afterEach, describe, expect, it } from 'vitest';
import { WEBHOOK_PATH } from '../../src/config';
import { createTestApp, fail, fakeBot, type Res, type TestApp } from './support';

let t: TestApp;
afterEach(() => t.close());

const SECRET_HEADER = 'x-telegram-bot-api-secret-token';
const UPDATE = { update_id: 1001, message: { message_id: 5, chat: { id: 7, type: 'private' }, from: { id: 7 }, text: 'der Hund --- собака' } };

function post(headers: Record<string, string> = { [SECRET_HEADER]: 'test-secret' }, payload: unknown = UPDATE): Promise<Res> {
  return t.app.inject({ method: 'POST', url: '/api/tg/webhook', headers, payload: payload as object });
}

describe('POST /api/tg/webhook', () => {
  it('is registered at WEBHOOK_PATH', async () => {
    t = await createTestApp({ bot: fakeBot() });
    expect(WEBHOOK_PATH).toBe('/api/tg/webhook');
    expect(t.app.hasRoute({ method: 'POST', url: WEBHOOK_PATH })).toBe(true);
  });

  it('bot null -> 404', async () => {
    t = await createTestApp({ bot: null });
    fail(await post(), 404, 'not_found');
  });

  it('mode polling -> 404, and the runtime is not asked anything', async () => {
    const bot = fakeBot({ mode: 'polling' });
    t = await createTestApp({ bot });

    fail(await post(), 404, 'not_found');

    expect(bot.secrets).toEqual([]);
    expect(bot.updates).toEqual([]);
  });

  it.each([
    ['a wrong secret', { [SECRET_HEADER]: 'wrong-secret' }],
    ['a missing secret', {}],
    ['an empty secret', { [SECRET_HEADER]: '' }],
    ['the secret in another header', { authorization: 'Bearer test-secret' }],
  ])('%s -> 401, and the update is not handed over', async (_name, headers) => {
    const bot = fakeBot();
    t = await createTestApp({ bot });

    fail(await post(headers), 401, 'unauthorized');

    expect(bot.updates).toEqual([]);
  });

  it('hands the header value to the runtime for the constant-time comparison', async () => {
    const bot = fakeBot();
    t = await createTestApp({ bot });

    await post({ [SECRET_HEADER]: 'guess' });
    await post({});
    await post();

    expect(bot.secrets).toEqual(['guess', undefined, 'test-secret']);
  });

  it('acceptWebhookUpdate false (getMe has not succeeded yet) -> 503', async () => {
    const bot = fakeBot({ ready: false });
    t = await createTestApp({ bot });

    fail(await post(), 503, 'unavailable');

    expect(bot.updates).toEqual([]);
  });

  it('true -> 200 { ok: true } and the runtime received the body', async () => {
    const bot = fakeBot();
    t = await createTestApp({ bot });

    const res = await post();

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(res.json()).toEqual({ ok: true });
    expect(bot.updates).toEqual([UPDATE]);
  });

  it('does not validate the update: whatever JSON Telegram sends is handed over', async () => {
    const bot = fakeBot();
    t = await createTestApp({ bot });
    const odd = { update_id: 2, some_future_field: { nested: [1, 2, 3] } };

    expect((await post(undefined, odd)).statusCode).toBe(200);

    expect(bot.updates).toEqual([odd]);
  });

  it('needs no bearer token and ignores one', async () => {
    const bot = fakeBot();
    t = await createTestApp({ bot });

    const res = await post({ [SECRET_HEADER]: 'test-secret', authorization: 'Bearer not-a-session-00000000000000000000' });

    expect(res.statusCode).toBe(200);
  });

  it('30 webhook posts in a row are not rate limited', async () => {
    const bot = fakeBot();
    t = await createTestApp({ bot });

    for (let i = 0; i < 30; i++) expect((await post(undefined, { update_id: i })).statusCode).toBe(200);

    expect(bot.updates).toHaveLength(30);
  });

  it('300 posts with a wrong secret are refused with 401 every time, never 429', async () => {
    t = await createTestApp({ bot: fakeBot() });
    for (let i = 0; i < 300; i++) expect((await post({ [SECRET_HEADER]: 'wrong' })).statusCode).toBe(401);
  });

  it('is part of /api, the only path of the domain that reaches the backend: Cache-Control: no-store and the security headers', async () => {
    t = await createTestApp({ bot: fakeBot() });

    const res = await post();

    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });

  it('GET is the JSON 404', async () => {
    t = await createTestApp({ bot: fakeBot() });
    fail(await t.app.inject({ method: 'GET', url: '/api/tg/webhook', headers: { [SECRET_HEADER]: 'test-secret' } }), 404, 'not_found');
  });

  it('the old address outside /api does not exist', async () => {
    t = await createTestApp({ bot: fakeBot() });
    fail(await t.app.inject({ method: 'POST', url: '/tg/webhook', headers: { [SECRET_HEADER]: 'test-secret' }, payload: { update_id: 1 } }), 404, 'not_found');
  });
});
