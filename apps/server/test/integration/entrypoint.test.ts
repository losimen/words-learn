// What main.ts puts together (13.4): the process logger, and the real HTTP app in front of the real bot runtime.
// In-process and without a network: Telegram is the fake Bot API of the bot tests, HTTP is app.inject().
//
// The central promise checked here: no secret — the bot token, the webhook secret, a session token, a login link,
// initData, an Authorization header, what a user typed — ever reaches a log line, whatever goes wrong.
import { AddCardsResultSchema, AuthResultSchema, CardPageSchema, ConfigResponseSchema, MeResponseSchema } from '@words/core';
import type { FastifyInstance } from 'fastify';
import { BotError, GrammyError, HttpError, type Bot, type Context } from 'grammy';
import type { Update } from 'grammy/types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBot, whenIdle } from '../../src/bot/bot';
import type { BotContext } from '../../src/bot/context';
import { createBotRuntime } from '../../src/bot/index';
import { M } from '../../src/bot/messages';
import type { AppConfig } from '../../src/config';
import type { BotRuntime } from '../../src/contracts';
import { buildApp } from '../../src/http/app';
import { createLogger } from '../../src/main';
import { FakeApi, USER_ID } from '../bot/support';
import { TEST_BOT_TOKEN, createHarness, signInitData, type Harness } from '../helpers/harness';
import { bearer, fail, ok } from '../http/support';

const WEBHOOK_SECRET = 'whsec_Zq7-integration-secret_0123456789';
const SECRET_HEADER = 'x-telegram-bot-api-secret-token';
const BOT_API_URL = `https://api.telegram.org/bot${TEST_BOT_TOKEN}/sendMessage`;
const ERROR = 50;
const WARN = 40;

type Line = Record<string, unknown>;

/** A destination that keeps the finished lines exactly as the process would write them to stdout. */
function memory(): { write(line: string): void; text(): string; lines(): Line[] } {
  const chunks: string[] = [];
  return {
    write: (line) => void chunks.push(line),
    text: () => chunks.join(''),
    lines: () =>
      chunks
        .join('')
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => JSON.parse(line) as Line),
  };
}

describe('createLogger: the logger of the process', () => {
  const config = { logLevel: 'trace', botToken: TEST_BOT_TOKEN } as const;

  it('writes JSON lines at the configured level', () => {
    const out = memory();
    const logger = createLogger({ logLevel: 'warn', botToken: null }, out);
    logger.info('not written');
    logger.warn({ where: 'test' }, 'written');
    expect(out.lines()).toMatchObject([{ level: WARN, where: 'test', msg: 'written' }]);
  });

  it('a careless logger.error({ err }) cannot print what a grammY error carries', () => {
    const out = memory();
    const logger = createLogger(config, out);
    const ctx = { api: { token: TEST_BOT_TOKEN }, update: { message: { text: 'what the user typed' } } } as unknown as Context;
    const payload = { chat_id: 7, text: 'https://words.test/web/login#token=one-time-login-token-0123456789' };
    const telegram = new GrammyError('Call to sendMessage failed', { ok: false, error_code: 400, description: 'Bad Request' }, 'sendMessage', payload);

    logger.error({ err: new BotError(new Error('handler failed'), ctx) }, 'a BotError');
    logger.error({ err: telegram }, 'a GrammyError');
    logger.error({ err: new HttpError("Network request for 'sendMessage' failed!", new Error(`request to ${BOT_API_URL} failed`)) }, 'an HttpError');
    logger.error({ error: Object.assign(new Error('under another key'), { ctx, payload }) }, 'the key "error"');

    const text = out.text();
    expect(out.lines()).toHaveLength(4);
    expect(text).not.toContain(TEST_BOT_TOKEN);
    expect(text).not.toContain('one-time-login-token');
    expect(text).not.toContain('what the user typed');
    for (const line of out.lines()) {
      const logged = (line.err ?? line.error) as Line;
      expect(logged).not.toHaveProperty('ctx');
      expect(logged).not.toHaveProperty('payload');
      expect(logged).not.toHaveProperty('error');
    }
    // What is harmless stays: the method and Telegram's own description.
    expect(out.lines()[1]?.err).toMatchObject({ method: 'sendMessage', error_code: 400, description: 'Bad Request' });
  });

  it('a logged request loses its headers', () => {
    const out = memory();
    createLogger(config, out).info({ req: { method: 'GET', url: '/api/me', headers: { authorization: 'Bearer session-token-0123456789' } } }, 'r');
    expect(out.text()).not.toContain('session-token');
    expect(out.lines()[0]?.req).toEqual({ method: 'GET', url: '/api/me' });
  });

  it('the bot token is cut out of every line as text: messages, stacks, plain fields, child loggers', () => {
    const out = memory();
    const logger = createLogger(config, out);
    logger.error({ err: new Error(`request to ${BOT_API_URL} failed`) }, 'an error that quotes a Bot API URL');
    logger.warn(`a message with ${TEST_BOT_TOKEN} in it`);
    logger.child({ component: 'http' }).info({ url: BOT_API_URL }, 'a child logger');

    expect(out.text()).not.toContain(TEST_BOT_TOKEN);
    const lines = out.lines(); // still valid JSON
    expect(lines).toHaveLength(3);
    expect((lines[0]?.err as Line).message).toBe('request to https://api.telegram.org/bot[redacted]/sendMessage failed');
    expect(String((lines[0]?.err as Line).stack)).toContain('bot[redacted]/sendMessage');
    expect(lines[1]?.msg).toBe('a message with [redacted] in it');
    expect(lines[2]).toMatchObject({ component: 'http', url: 'https://api.telegram.org/bot[redacted]/sendMessage' });
  });

  it('without a bot token nothing is rewritten', () => {
    const out = memory();
    createLogger({ logLevel: 'info', botToken: null }, out).info('null and [redacted] stay as they are');
    expect(out.lines()[0]?.msg).toBe('null and [redacted] stay as they are');
  });
});

interface System {
  h: Harness;
  api: FakeApi;
  app: FastifyInstance;
  runtime: BotRuntime;
  bot(): Bot<BotContext>;
  log: ReturnType<typeof memory>;
  /** A webhook delivery with the right secret; resolves when the bot has finished handling it. */
  deliver(update: Update): Promise<void>;
  close(): Promise<void>;
}

const systems: System[] = [];

/** The wiring of main.ts steps 2 and 5-8 on the test harness: one logger, the bot runtime, the HTTP app in front of it. */
async function createSystem(config: Partial<AppConfig> = {}): Promise<System> {
  const h = createHarness({ config: { botMode: 'webhook', webhookSecret: WEBHOOK_SECRET, ...config } });
  const log = memory();
  const logger = createLogger({ logLevel: 'trace', botToken: h.config.botToken }, log);
  const api = new FakeApi();
  let bot: Bot<BotContext> | undefined;
  const runtime = createBotRuntime({ config: h.config, services: h.services, logger }, (deps) => {
    bot = createBot(deps);
    bot.api.config.use(api.transformer);
    return bot;
  });
  const app = await buildApp({ config: h.config, services: h.services, bot: runtime, logger, webDist: null });
  const theBot = (): Bot<BotContext> => {
    if (bot === undefined) throw new Error('the runtime built no bot');
    return bot;
  };

  const system: System = {
    h,
    api,
    app,
    runtime,
    bot: theBot,
    log,
    async deliver(update) {
      const res = await app.inject({ method: 'POST', url: '/api/tg/webhook', headers: { [SECRET_HEADER]: WEBHOOK_SECRET }, payload: update });
      expect(res.statusCode, res.body).toBe(200);
      await whenIdle(theBot());
    },
    async close() {
      await app.close();
      await runtime.stop();
      h.close();
    },
  };
  systems.push(system);
  return system;
}

afterEach(async () => {
  for (const system of systems.splice(0)) await system.close();
});

let updateIds = 0;
function textUpdate(text: string, userId: number = USER_ID): Update {
  const id = ++updateIds;
  return {
    update_id: id,
    message: {
      message_id: 100 + id,
      date: 0,
      chat: { id: userId, type: 'private', first_name: 'Тест' },
      from: { id: userId, is_bot: false, first_name: 'Тест', username: 'tester' },
      text,
      ...(text.startsWith('/') ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0]?.length ?? text.length }] } : {}),
    },
  } as Update;
}

/** The one-time login token inside the latest /app message that reached the chat. */
function lastLinkToken(api: FakeApi): string {
  const text = api.sentMessages.findLast((message) => message.text.includes('/login#token='))?.text ?? '';
  const token = /\/login#token=([A-Za-z0-9_-]+)/.exec(text)?.[1];
  if (token === undefined) throw new Error('no login link was sent');
  return token;
}

async function launched(system: System): Promise<void> {
  system.runtime.launch();
  await vi.waitFor(() => expect(system.runtime.username()).toBe('words_test_bot'));
}

describe('the HTTP app in front of the bot runtime', () => {
  it('a webhook delivery is refused until getMe has succeeded; then a chat message becomes a card of the API', async () => {
    const s = await createSystem();
    const early = await s.app.inject({
      method: 'POST',
      url: '/api/tg/webhook',
      headers: { [SECRET_HEADER]: WEBHOOK_SECRET },
      payload: textUpdate('zu früh --- зарано'),
    });
    // Telegram retries what did not get a 200.
    fail(early, 503, 'unavailable');
    expect(ok(await s.app.inject({ method: 'GET', url: '/api/config' }), ConfigResponseSchema).botUsername).toBeNull();

    await launched(s);
    expect(ok(await s.app.inject({ method: 'GET', url: '/api/config' }), ConfigResponseSchema).botUsername).toBe('words_test_bot');
    expect(s.api.callsOf('setWebhook').at(-1)?.payload).toMatchObject({ url: s.h.config.webhookUrl, secret_token: WEBHOOK_SECRET });

    fail(await s.app.inject({ method: 'POST', url: '/api/tg/webhook', headers: { [SECRET_HEADER]: 'wrong' }, payload: textUpdate('x --- ю') }), 401, 'unauthorized');
    fail(await s.app.inject({ method: 'POST', url: '/api/tg/webhook', payload: textUpdate('y --- я') }), 401, 'unauthorized');

    await s.deliver(textUpdate('der Hund --- собака'));
    expect(s.api.sentMessages.at(-1)?.text).toContain('der Hund');

    // The browser login of the same user: /app in the chat, the link redeemed over HTTP.
    await s.deliver(textUpdate('/app'));
    const login = ok(await s.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: lastLinkToken(s.api) } }), AuthResultSchema);
    expect(login.user.id).toBe(USER_ID);
    const list = ok(await s.app.inject({ method: 'GET', url: '/api/cards', headers: bearer(login.token) }), CardPageSchema);
    expect(list.items.map((card) => card.foreign)).toEqual(['der Hund']);
  });

  it('stop() after close() leaves the webhook registered and drains the bot', async () => {
    const s = await createSystem();
    await launched(s);
    await vi.waitFor(() => expect(s.api.callsOf('setWebhook')).toHaveLength(1));
    await s.app.close();
    expect(await s.runtime.stop()).toBe(true);
    expect(s.api.callsOf('deleteWebhook')).toHaveLength(0);
  });
});

describe('no secret reaches the log, whatever happens on either surface', () => {
  it('logins, requests, webhook deliveries and failures of every kind at trace level', async () => {
    const s = await createSystem({ devAuth: true });
    const secrets = new Set<string>([TEST_BOT_TOKEN, WEBHOOK_SECRET]);
    const inject = s.app.inject.bind(s.app);

    // ── before and during the launch: a failing setWebhook carries the secret in its payload ──
    s.api.failNext('setWebhook', 500, 'Internal Server Error');
    await launched(s);
    await vi.waitFor(() => expect(s.log.text()).toContain('setWebhook'));

    // ── webhook: a wrong secret, then real updates ──
    const guessed = 'guessed-webhook-secret-0123456789';
    secrets.add(guessed);
    fail(await inject({ method: 'POST', url: '/api/tg/webhook', headers: { [SECRET_HEADER]: guessed }, payload: textUpdate('typed-in-a-forged-update') }), 401, 'unauthorized');
    secrets.add('typed-in-a-forged-update');

    secrets.add('Geheimwort');
    await s.deliver(textUpdate('Geheimwort --- таємне слово'));

    // /app while Telegram rejects the reply: the GrammyError carries the message with the login link.
    s.api.failNext('sendMessage', 400, 'Bad Request: chat not found');
    await s.deliver(textUpdate('/app'));
    const lostLink = /\/login#token=([A-Za-z0-9_-]+)/.exec(String(s.api.callsOf('sendMessage').at(-2)?.payload.text))?.[1];
    expect(lostLink).toMatch(/^.{20,}$/);
    secrets.add(lostLink ?? '');

    // /app while the network fails: the HttpError wraps an error that quotes the Bot API URL, token included.
    let networkDown = true;
    s.bot().api.config.use(async (prev, method, payload, signal) => {
      if (networkDown && method === 'sendMessage') {
        networkDown = false;
        throw new HttpError("Network request for 'sendMessage' failed!", new Error(`request to ${BOT_API_URL} failed, reason: ECONNRESET`));
      }
      return prev(method, payload, signal);
    });
    await s.deliver(textUpdate('/app'));

    // A handler that crashes with an error quoting the token (the worst case: nothing structured to redact).
    const realStats = s.h.services.stats.get;
    s.h.services.stats.get = () => {
      throw new Error(`request to ${BOT_API_URL} failed`);
    };
    await s.deliver(textUpdate('/stats'));

    // ── the three logins ──
    await s.deliver(textUpdate('/app'));
    const usedLink = lastLinkToken(s.api);
    secrets.add(usedLink);
    const viaLink = ok(await inject({ method: 'POST', url: '/api/auth/link', payload: { token: usedLink } }), AuthResultSchema);
    secrets.add(viaLink.token);
    fail(await inject({ method: 'POST', url: '/api/auth/link', payload: { token: usedLink } }), 401, 'unauthorized');

    const initData = signInitData({
      auth_date: String(Math.floor(s.h.clock.now() / 1000)),
      query_id: 'AAE-query-id',
      user: JSON.stringify({ id: USER_ID, first_name: 'Тест', username: 'tester' }),
    });
    const hash = new URLSearchParams(initData).get('hash') ?? '';
    secrets.add(initData).add(hash).add('AAE-query-id');
    const viaTelegram = ok(await inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData } }), AuthResultSchema);
    secrets.add(viaTelegram.token);
    fail(await inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: initData.replace(hash, '0'.repeat(64)) } }), 401, 'unauthorized');

    const viaDev = ok(await inject({ method: 'POST', url: '/api/auth/dev', payload: {} }), AuthResultSchema);
    secrets.add(viaDev.token);

    // ── requests: good, unauthorised, malformed, crashing ──
    ok(await inject({ method: 'GET', url: '/api/me', headers: bearer(viaTelegram.token) }), MeResponseSchema);
    secrets.add('query-secret-value');
    ok(await inject({ method: 'GET', url: '/api/cards?query=query-secret-value', headers: bearer(viaLink.token) }), CardPageSchema);
    const forged = 'forged-bearer-token-0123456789';
    secrets.add(forged);
    fail(await inject({ method: 'GET', url: '/api/me', headers: bearer(forged) }), 401, 'unauthorized');
    secrets.add('Kartentext');
    ok(await inject({ method: 'POST', url: '/api/cards', headers: bearer(viaLink.token), payload: { text: 'Kartentext --- текст картки' } }), AddCardsResultSchema);
    secrets.add('broken-body-secret');
    const broken = await inject({
      method: 'POST',
      url: '/api/cards',
      headers: { ...bearer(viaLink.token), 'content-type': 'application/json' },
      payload: '{"text": "broken-body-secret',
    });
    fail(broken, 400, 'validation');
    fail(await inject({ method: 'GET', url: '/api/stats?since=query-secret-value', headers: bearer(viaLink.token) }), 500, 'internal');
    s.h.services.stats.get = realStats;

    // ── sign out everywhere, from the chat ──
    await s.deliver(textUpdate('/logout'));
    // The link session and the Mini App session; the development login belongs to another user.
    expect(s.api.sentMessages.at(-1)?.text).toBe(M.loggedOutEverywhere(2));

    // ── the log ──
    const text = s.log.text();
    const lines = s.log.lines();
    // It did record all of that…
    const requests = lines.filter((line) => line.msg === 'request');
    expect(requests.map((line) => `${String(line.status)} ${String(line.method)} ${String(line.path)}`)).toEqual(
      expect.arrayContaining([
        '401 POST /api/tg/webhook',
        '200 POST /api/tg/webhook',
        '200 POST /api/auth/link',
        '401 POST /api/auth/link',
        '200 POST /api/auth/telegram',
        '401 POST /api/auth/telegram',
        '200 POST /api/auth/dev',
        '200 GET /api/cards',
        '401 GET /api/me',
        '400 POST /api/cards',
        '500 GET /api/stats',
      ]),
    );
    const botErrors = lines.filter((line) => line.msg === 'bot error (handler)' && line.level === ERROR);
    expect(botErrors.map((line) => line.name)).toEqual(['GrammyError', 'HttpError', 'Error']);
    expect(botErrors[0]).toMatchObject({ method: 'sendMessage', error_code: 400, description: 'Bad Request: chat not found' });
    expect(lines.some((line) => line.msg === 'bot error (launch)' && line.method === 'setWebhook')).toBe(true);
    expect(lines.some((line) => line.level === WARN && line.msg === 'webhook request with a missing or wrong secret token')).toBe(true);
    const crash = lines.find((line) => line.msg === 'unhandled error');
    expect(crash?.level).toBe(ERROR);
    // …the quoted Bot API URL lost its token on both surfaces…
    expect((crash?.err as Line).message).toBe('request to https://api.telegram.org/bot[redacted]/sendMessage failed');
    expect(botErrors[2]?.message).toBe('request to https://api.telegram.org/bot[redacted]/sendMessage failed');

    // …and holds none of the secrets, not even the ones that were only ever inside a payload.
    for (const secret of secrets) expect(text, `the log contains "${secret}"`).not.toContain(secret);
    expect(text).not.toContain('/login#token=');
    expect(text).not.toContain('Bearer ');
    for (const line of lines) {
      for (const key of ['req', 'res', 'headers', 'body', 'payload', 'ctx', 'update', 'initData', 'token']) expect(line).not.toHaveProperty(key);
    }
  });
});
