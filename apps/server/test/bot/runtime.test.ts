// createBotRuntime (spec 9.1): launch, idempotent setup, the polling guard, the webhook and its self-check, retries,
// the webhook entry point and the graceful stop — with the fake Bot API installed through the `makeBot` test seam.
import type { Update } from 'grammy/types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBot } from '../../src/bot/bot';
import { createBotRuntime } from '../../src/bot/index';
import { BOT_DESCRIPTION, BOT_SHORT_DESCRIPTION, COMMANDS, M, MENU_BUTTON_TEXT } from '../../src/bot/messages';
import { ALLOWED_UPDATES } from '../../src/bot/setup';
import type { AppConfig } from '../../src/config';
import type { BotDeps, BotRuntime, CreateBotRuntime } from '../../src/contracts';
import { TEST_BOT_TOKEN, createHarness } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { FakeApi, USER_ID, createMemoryLogger } from './support';

interface Rig {
  h: Harness;
  api: FakeApi;
  runtime: BotRuntime;
  logs(): string;
  lines(level?: string): Array<Record<string, unknown>>;
  methods(): string[];
}

const SETTERS = ['setMyCommands', 'setChatMenuButton', 'setMyShortDescription', 'setMyDescription'];
const READERS = ['getMyCommands', 'getChatMenuButton', 'getMyShortDescription', 'getMyDescription'];
const WEBHOOK = { botMode: 'webhook' } as const;
const LOCAL = { publicUrl: 'http://localhost:5173', publicUrlIsHttps: false, webhookUrl: 'http://localhost:5173/api/tg/webhook' } as const;
const OTHER_WEBHOOK = { url: 'https://prod.example.com/secret-path/hook', has_custom_certificate: false, pending_update_count: 0 };

const rigs: Rig[] = [];

/** A runtime on a fresh harness; `api` is shared when a test simulates a second process with the same token. */
function rig(config: Partial<AppConfig> = {}, api: FakeApi = new FakeApi()): Rig {
  const h = createHarness({ config });
  const memory = createMemoryLogger();
  const deps: BotDeps = { config: h.config, services: h.services, logger: memory.logger };
  // No botInfo: getMe is observed.
  const runtime = createBotRuntime(deps, (d) => {
    const bot = createBot(d);
    bot.api.config.use(api.transformer);
    return bot;
  });
  const created: Rig = {
    h,
    api,
    runtime,
    logs: memory.logs,
    lines: (level) => memory.lines().filter((line) => level === undefined || line.level === level),
    methods: () => api.calls.map((call) => call.method),
  };
  rigs.push(created);
  return created;
}

const textUpdate = (updateId: number, text: string): Update =>
  ({
    update_id: updateId,
    message: {
      message_id: 500 + updateId,
      date: 0,
      chat: { id: USER_ID, type: 'private', first_name: 'Тест' },
      from: { id: USER_ID, is_bot: false, first_name: 'Тест' },
      text,
      ...(text.startsWith('/') ? { entities: [{ type: 'bot_command', offset: 0, length: text.length }] } : {}),
    },
  }) as Update;

const cardCount = (h: Harness): number => (h.db.prepare('SELECT count(*) AS n FROM cards').get() as { n: number }).n;

/** Lets the background sequence run as far as it can without timers. */
const settle = (): Promise<void> => vi.waitFor(() => undefined, { timeout: 50 }).then(() => new Promise((resolve) => setImmediate(resolve)));

afterEach(async () => {
  vi.useRealTimers();
  for (const created of rigs.splice(0)) {
    await created.runtime.stop();
    created.h.close();
  }
});

describe('contract', () => {
  it('createBotRuntime(deps) is the entry point that contracts.ts describes; a bot without a token cannot be built', () => {
    const entry: CreateBotRuntime = createBotRuntime;
    const h = createHarness({ config: { botToken: null, webhookSecret: null } });
    expect(() => entry({ config: h.config, services: h.services, logger: createMemoryLogger().logger })).toThrowError(/botToken/);
    h.close();
  });
});

describe('launch in polling mode', () => {
  it('calls getMe, the polling guard, the four readers — and on a fresh bot the four writers — then starts polling', async () => {
    const r = rig();
    expect(r.runtime.mode).toBe('polling');
    expect(r.runtime.username()).toBeNull();

    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('getUpdates'));

    expect(r.methods()).toEqual([
      'getMe',
      'getWebhookInfo',
      'getMyCommands',
      'setMyCommands',
      'getChatMenuButton',
      'setChatMenuButton',
      'getMyShortDescription',
      'setMyShortDescription',
      'getMyDescription',
      'setMyDescription',
      'deleteWebhook',
      'getUpdates',
    ]);
    expect(r.runtime.username()).toBe('words_test_bot');
    const scope = { type: 'all_private_chats' };
    expect(r.api.callsOf('getMyCommands')[0]?.payload).toEqual({ scope });
    expect(r.api.callsOf('setMyCommands')[0]?.payload).toEqual({ commands: COMMANDS, scope });
    expect(r.api.callsOf('getChatMenuButton')[0]?.payload).toEqual({});
    expect(r.api.callsOf('setChatMenuButton')[0]?.payload).toEqual({
      menu_button: { type: 'web_app', text: MENU_BUTTON_TEXT, web_app: { url: 'https://words.test/web/' } },
    });
    expect(r.api.callsOf('setMyShortDescription')[0]?.payload).toEqual({ short_description: BOT_SHORT_DESCRIPTION });
    expect(r.api.callsOf('setMyDescription')[0]?.payload).toEqual({ description: BOT_DESCRIPTION });
    expect(r.api.callsOf('getUpdates')[0]?.payload).toMatchObject({ allowed_updates: ALLOWED_UPDATES });
    expect(ALLOWED_UPDATES).toEqual(['message', 'edited_message', 'callback_query', 'my_chat_member']);
    expect(r.lines('warn')).toEqual([]);
    expect(r.lines('error')).toEqual([]);
  });

  it('a second launch with unchanged values performs no set* call', async () => {
    const first = rig();
    first.runtime.launch();
    await vi.waitFor(() => expect(first.methods()).toContain('getUpdates'));
    await first.runtime.stop();
    first.api.calls.splice(0);

    // the next start of the process (tsx watch restarts it on every save): same token, same Telegram state
    const second = rig({}, first.api);
    second.runtime.launch();
    await vi.waitFor(() => expect(second.methods()).toContain('getUpdates'));

    expect(second.methods()).toEqual(['getMe', 'getWebhookInfo', ...READERS, 'deleteWebhook', 'getUpdates']);
    expect(second.methods().filter((method) => SETTERS.includes(method))).toEqual([]);
  });

  it('only what differs is written', async () => {
    const r = rig();
    r.api.results.set('getMyCommands', [...COMMANDS]);
    r.api.results.set('getMyDescription', { description: BOT_DESCRIPTION });
    r.api.results.set('getChatMenuButton', { type: 'web_app', text: MENU_BUTTON_TEXT, web_app: { url: 'https://old.example.com/' } });
    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('getUpdates'));
    expect(r.methods().filter((method) => SETTERS.includes(method))).toEqual(['setChatMenuButton', 'setMyShortDescription']);
  });

  it('the Mini App button is rewritten when only its label differs', async () => {
    const r = rig();
    r.api.results.set('getChatMenuButton', { type: 'web_app', text: 'An old label', web_app: { url: 'https://words.test/web/' } });
    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('getUpdates'));
    expect(r.api.callsOf('setChatMenuButton').map((call) => call.payload)).toEqual([
      { menu_button: { type: 'web_app', text: MENU_BUTTON_TEXT, web_app: { url: 'https://words.test/web/' } } },
    ]);
  });

  it.each([
    ['another order', [...COMMANDS].reverse()],
    ['another description', COMMANDS.map((c, i) => (i === 0 ? { ...c, description: 'old' } : c))],
    ['a missing command', COMMANDS.slice(1)],
  ])('the command list is rewritten when it has %s', async (_name, current) => {
    const r = rig();
    r.api.results.set('getMyCommands', current);
    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('getUpdates'));
    expect(r.api.callsOf('setMyCommands')).toHaveLength(1);
  });

  it('without a public HTTPS URL the menu button is the command list — also replacing a stale Mini App button', async () => {
    const fresh = rig(LOCAL);
    fresh.runtime.launch();
    await vi.waitFor(() => expect(fresh.methods()).toContain('getUpdates'));
    expect(fresh.api.callsOf('setChatMenuButton')[0]?.payload).toEqual({ menu_button: { type: 'commands' } });

    const stale = rig(LOCAL);
    stale.api.results.set('getChatMenuButton', { type: 'web_app', text: MENU_BUTTON_TEXT, web_app: { url: 'https://words.test/web/' } });
    stale.runtime.launch();
    await vi.waitFor(() => expect(stale.methods()).toContain('getUpdates'));
    expect(stale.api.callsOf('setChatMenuButton')[0]?.payload).toEqual({ menu_button: { type: 'commands' } });

    const unchanged = rig(LOCAL);
    unchanged.api.results.set('getChatMenuButton', { type: 'commands' });
    unchanged.runtime.launch();
    await vi.waitFor(() => expect(unchanged.methods()).toContain('getUpdates'));
    expect(unchanged.api.callsOf('setChatMenuButton')).toEqual([]);
  });

  it('launch() returns at once and a second call does nothing', async () => {
    const r = rig();
    r.runtime.launch();
    r.runtime.launch();
    // nothing has happened yet: the sequence runs in the background
    expect(r.methods()).toEqual([]);
    await vi.waitFor(() => expect(r.methods()).toContain('getUpdates'));
    expect(r.api.callsOf('getMe')).toHaveLength(1);
    expect(r.api.callsOf('getUpdates')).toHaveLength(1);
  });

  it('a second launch() does not cut a pending retry short', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.failNext('getMe', 500, 'Internal Server Error');
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);
    expect(r.methods()).toEqual(['getMe']);

    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(r.methods()).toEqual(['getMe']);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.api.callsOf('getMe')).toHaveLength(2);
  });
});

describe('polling guard', () => {
  it('a token with a webhook elsewhere is refused: an error log, no set* call, no polling — the webhook stays', async () => {
    const r = rig();
    r.api.results.set('getWebhookInfo', OTHER_WEBHOOK);

    r.runtime.launch();
    await vi.waitFor(() => expect(r.lines('error')).toHaveLength(1));
    await settle();

    expect(r.methods()).toEqual(['getMe', 'getWebhookInfo']);
    expect(r.lines('error')[0]?.msg).toBe(
      'BOT_TOKEN has an active webhook at prod.example.com — this looks like the production bot. ' +
        'Refusing to poll: use a separate bot for development, or set BOT_MODE=polling to take this one over.',
    );
    // only the host: the path of the other deployment's webhook is not ours to print
    expect(r.logs()).not.toContain('secret-path');
    // the HTTP side keeps working and the username stays available
    expect(r.runtime.username()).toBe('words_test_bot');
  });

  it('there is no retry after a refusal', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.results.set('getWebhookInfo', OTHER_WEBHOOK);
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(r.methods()).toEqual(['getMe', 'getWebhookInfo']);
  });

  it('with BOT_MODE=polling set explicitly the bot is taken over: a warning, then setup and polling', async () => {
    const r = rig({ botModeExplicit: true });
    r.api.results.set('getWebhookInfo', OTHER_WEBHOOK);

    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('getUpdates'));

    expect(r.lines('warn').map((line) => line.msg)).toEqual([
      'BOT_TOKEN has a webhook at prod.example.com; BOT_MODE=polling was set explicitly — taking the bot over',
    ]);
    expect(r.lines('error')).toEqual([]);
    expect(r.methods()).toEqual(expect.arrayContaining([...SETTERS, 'deleteWebhook', 'getUpdates']));
  });
});

describe('webhook mode', () => {
  it('registers the webhook with the URL, the secret and the allowed updates; no polling, pending updates are kept', async () => {
    const r = rig(WEBHOOK);
    expect(r.runtime.mode).toBe('webhook');
    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('setWebhook'));
    await settle();

    // no polling guard in webhook mode
    expect(r.methods()).toEqual(['getMe', ...READERS.flatMap((reader, i) => [reader, SETTERS[i]]), 'setWebhook']);
    expect(r.api.callsOf('setWebhook')[0]?.payload).toEqual({
      url: 'https://words.test/api/tg/webhook',
      secret_token: 'test-secret',
      allowed_updates: ['message', 'edited_message', 'callback_query', 'my_chat_member'],
    });
    expect(r.methods()).not.toContain('getUpdates');
    expect(r.methods()).not.toContain('deleteWebhook');
  });

  it('acceptWebhookUpdate is false before getMe has succeeded and true right after — before setWebhook has resolved', async () => {
    const r = rig(WEBHOOK);
    const releaseGetMe = r.api.hold('getMe');
    const releaseSetWebhook = r.api.hold('setWebhook');
    r.runtime.launch();

    expect(r.runtime.acceptWebhookUpdate(textUpdate(1, 'der Hund --- собака'))).toBe(false);
    expect(r.runtime.username()).toBeNull();
    await settle();
    expect(cardCount(r.h)).toBe(0);
    expect(r.methods()).toEqual(['getMe']);

    releaseGetMe();
    await vi.waitFor(() => expect(r.methods()).toContain('setWebhook'));
    // setWebhook is still in flight: a webhook registered by an earlier run already delivers
    expect(r.runtime.acceptWebhookUpdate(textUpdate(2, 'der Hund --- собака'))).toBe(true);
    await vi.waitFor(() => expect(r.methods()).toContain('sendMessage'));
    expect(cardCount(r.h)).toBe(1);
    expect(r.api.callsOf('setWebhook')).toHaveLength(1);

    releaseSetWebhook();
    await settle();
    expect(r.lines('error')).toEqual([]);
  });

  it('updates are accepted while a setup step is still failing', async () => {
    vi.useFakeTimers();
    const r = rig(WEBHOOK);
    r.api.failNext('getMyCommands', 500, 'Internal Server Error');
    r.api.failNext('setWebhook', 502, 'Bad Gateway');
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);

    expect(r.runtime.acceptWebhookUpdate(textUpdate(1, '/help'))).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(r.api.callsOf('sendMessage')[0]?.payload.text).toBe(M.help());
  });

  it('a failed setup step is retried alone: the webhook that is registered already is not registered again', async () => {
    vi.useFakeTimers();
    const r = rig(WEBHOOK);
    r.api.failNext('getMyCommands', 500, 'Internal Server Error');
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);
    expect(r.api.callsOf('setWebhook')).toHaveLength(1);
    expect(r.lines('info')).toHaveLength(1);
    r.api.calls.splice(0);

    await vi.advanceTimersByTimeAsync(2_000);

    expect(r.methods()).toEqual(['getMyCommands', 'setMyCommands']);
    expect(r.lines('info')).toHaveLength(1);
  });

  it('a body that is not an update is acknowledged and ignored, with a warning', async () => {
    const r = rig(WEBHOOK);
    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('setWebhook'));
    r.api.calls.splice(0);

    for (const body of ['garbage', null, 42, {}, { update_id: '7' }, []]) expect(r.runtime.acceptWebhookUpdate(body)).toBe(true);
    await settle();

    expect(r.api.calls).toEqual([]);
    expect(r.lines('warn')).toHaveLength(6);
    expect(r.lines('warn')[0]).toMatchObject({ where: 'webhook' });
  });

  it('a redelivered update is handled once', async () => {
    const r = rig(WEBHOOK);
    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('setWebhook'));
    expect(r.runtime.acceptWebhookUpdate(textUpdate(5, 'der Hund --- собака'))).toBe(true);
    expect(r.runtime.acceptWebhookUpdate(textUpdate(5, 'der Hund --- собака'))).toBe(true);
    await vi.waitFor(() => expect(r.methods()).toContain('sendMessage'));
    await settle();
    expect(r.api.callsOf('sendMessage')).toHaveLength(1);
  });

  it.each([
    ['the right secret', 'test-secret', true],
    ['a wrong secret of the same length', 'test-secreT', false],
    ['a missing header', undefined, false],
    ['a shorter value', 'test', false],
    ['a longer value', 'test-secret-and-more', false],
    ['an empty value', '', false],
  ])('verifyWebhookSecret: %s', (_name, header, expected) => {
    const r = rig(WEBHOOK);
    expect(r.runtime.verifyWebhookSecret(header)).toBe(expected);
  });

  it('verifyWebhookSecret is false when there is no secret at all', () => {
    const r = rig({ ...WEBHOOK, webhookSecret: null });
    expect(r.runtime.verifyWebhookSecret('')).toBe(false);
    expect(r.runtime.verifyWebhookSecret(undefined)).toBe(false);
  });
});

describe('webhook self-check', () => {
  const launched = async (): Promise<Rig> => {
    vi.useFakeTimers();
    const r = rig(WEBHOOK);
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);
    expect(r.methods()).toContain('setWebhook');
    r.api.calls.splice(0);
    return r;
  };

  it('runs 30 s after the first setWebhook and then every 5 minutes; a registered webhook is silent', async () => {
    const r = await launched();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(r.methods()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.methods()).toEqual(['getWebhookInfo']);
    await vi.advanceTimersByTimeAsync(5 * 60_000 - 1);
    expect(r.methods()).toEqual(['getWebhookInfo']);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.methods()).toEqual(['getWebhookInfo', 'getWebhookInfo']);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(r.methods()).toHaveLength(3);
    expect(r.lines('warn')).toEqual([]);
    expect(r.lines('error')).toEqual([]);
  });

  it('another URL is registered: an error is logged, and commands, menu button, descriptions and the webhook are restored', async () => {
    const r = await launched();
    // a polling process took the bot: it deleted the webhook and rewrote the bot-wide settings
    r.api.results.set('getWebhookInfo', { url: '', has_custom_certificate: false, pending_update_count: 0 });
    r.api.results.set('getMyCommands', []);
    r.api.results.set('getChatMenuButton', { type: 'commands' });

    await vi.advanceTimersByTimeAsync(30_000);

    expect(r.lines('error').map((line) => line.msg)).toEqual([
      'Telegram webhook is not registered for this server (found: none) — is another process running with the same BOT_TOKEN? Re-registering.',
    ]);
    expect(r.methods()).toEqual([
      'getWebhookInfo',
      'getMyCommands',
      'setMyCommands',
      'getChatMenuButton',
      'setChatMenuButton',
      'getMyShortDescription',
      'getMyDescription',
      'setWebhook',
    ]);
    expect(r.api.callsOf('setWebhook')[0]?.payload).toMatchObject({ url: 'https://words.test/api/tg/webhook', secret_token: 'test-secret' });

    // the next check finds everything in place
    r.api.calls.splice(0);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(r.methods()).toEqual(['getWebhookInfo']);
    expect(r.lines('error')).toHaveLength(1);
  });

  it('a webhook of another deployment is named by its host only', async () => {
    const r = await launched();
    r.api.results.set('getWebhookInfo', OTHER_WEBHOOK);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(String(r.lines('error')[0]?.msg)).toContain('(found: prod.example.com)');
    expect(r.logs()).not.toContain('secret-path');
    expect(r.methods()).toContain('setWebhook');
  });

  it('a recent delivery error is logged as a warning with the message and the number of waiting updates', async () => {
    const r = await launched();
    const info = (secondsAgo: number): Record<string, unknown> => ({
      url: 'https://words.test/api/tg/webhook',
      has_custom_certificate: false,
      pending_update_count: 3,
      last_error_date: Math.floor(Date.now() / 1000) - secondsAgo,
      last_error_message: 'Wrong response from the webhook: 502 Bad Gateway',
    });
    // Telegram reports Unix SECONDS
    r.api.results.set('getWebhookInfo', () => info(60));
    await vi.advanceTimersByTimeAsync(30_000);

    expect(r.lines('warn')).toEqual([
      expect.objectContaining({
        where: 'self-check',
        last_error_message: 'Wrong response from the webhook: 502 Bad Gateway',
        pending_update_count: 3,
      }),
    ]);
    expect(String(r.lines('warn')[0]?.msg)).toContain('Wrong response from the webhook: 502 Bad Gateway');
    expect(r.methods()).toEqual(['getWebhookInfo']);

    // an error older than ten minutes is history
    r.api.results.set('getWebhookInfo', () => info(11 * 60));
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(r.lines('warn')).toHaveLength(1);
    r.api.results.set('getWebhookInfo', () => info(10 * 60 - 1));
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(r.lines('warn')).toHaveLength(2);
  });

  it('a failing check is logged as a warning and tried again at the next tick', async () => {
    const r = await launched();
    r.api.failNext('getWebhookInfo', 500, 'Internal Server Error');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(r.lines('warn')).toEqual([expect.objectContaining({ where: 'self-check', method: 'getWebhookInfo', error_code: 500 })]);
    expect(r.methods()).toEqual(['getWebhookInfo']);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(r.methods()).toEqual(['getWebhookInfo', 'getWebhookInfo']);
    expect(r.lines('warn')).toHaveLength(1);
  });

  it('a token rejected during a check (401) is an error and ends the checks: nothing is tried again', async () => {
    const r = await launched();
    r.api.failNext('getWebhookInfo', 401, 'Unauthorized');

    await vi.advanceTimersByTimeAsync(30_000);

    expect(r.lines('error').map((line) => line.msg)).toEqual(['BOT_TOKEN was rejected by Telegram']);
    expect(r.lines('warn')).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(r.methods()).toEqual(['getWebhookInfo']);
    // the HTTP side keeps working: the name of the bot stays available
    expect(r.runtime.username()).toBe('words_test_bot');
  });

  it('stop() clears the self-check timer and keeps the webhook registered', async () => {
    const r = await launched();
    expect(vi.getTimerCount()).toBe(1);
    await expect(r.runtime.stop()).resolves.toBe(true);
    // the timer is gone, not merely muted
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(r.methods()).toEqual([]);
  });

  it('stop() also clears the timer of a later tick: nothing is checked after the 5-minute rhythm has begun', async () => {
    const r = await launched();
    await vi.advanceTimersByTimeAsync(30_000); // the first check; the next one is due in 5 minutes
    expect(r.methods()).toEqual(['getWebhookInfo']);
    expect(vi.getTimerCount()).toBe(1);

    await expect(r.runtime.stop()).resolves.toBe(true);

    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(r.methods()).toEqual(['getWebhookInfo']);
  });

  it("the self-check runs on unref'd timers: the first one and every later one never keep the process alive", async () => {
    vi.useFakeTimers();
    const timers = vi.spyOn(globalThis, 'setTimeout');
    try {
      const r = rig(WEBHOOK);
      r.runtime.launch();
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(30_000);
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      expect(r.api.callsOf('getWebhookInfo')).toHaveLength(2);

      const created = timers.mock.calls.map((call, index) => ({ delay: call[1], timer: timers.mock.results[index]?.value as NodeJS.Timeout }));
      const checks = created.filter(({ delay }) => delay === 30_000 || delay === 5 * 60_000);
      expect(checks.map(({ delay }) => delay)).toEqual([30_000, 5 * 60_000, 5 * 60_000]);
      for (const { timer } of checks) expect(timer.hasRef()).toBe(false);
    } finally {
      timers.mockRestore();
    }
  });

  it("a retry waits on an unref'd timer as well", async () => {
    vi.useFakeTimers();
    const timers = vi.spyOn(globalThis, 'setTimeout');
    try {
      const r = rig(WEBHOOK);
      r.api.failNext('getMe', 502, 'Bad Gateway');
      r.runtime.launch();
      await vi.advanceTimersByTimeAsync(0);

      const retry = timers.mock.calls.findIndex((call) => call[1] === 2_000);
      expect(retry).toBeGreaterThanOrEqual(0);
      expect((timers.mock.results[retry]?.value as NodeJS.Timeout).hasRef()).toBe(false);
    } finally {
      timers.mockRestore();
    }
  });

  it('the backoff starts over after a success: a later failure is retried after 2 s again', async () => {
    vi.useFakeTimers();
    const r = rig(WEBHOOK);
    r.api.failNext('setWebhook', 502, 'Bad Gateway');
    r.api.failNext('setWebhook', 502, 'Bad Gateway');
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(2_000);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(r.api.callsOf('setWebhook')).toHaveLength(3);

    // 30 s later the self-check finds the webhook gone, and registering it again fails once
    r.api.results.set('getWebhookInfo', { url: '', has_custom_certificate: false, pending_update_count: 0 });
    r.api.failNext('setWebhook', 502, 'Bad Gateway');
    r.api.calls.splice(0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(r.api.callsOf('setWebhook')).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1_999);
    expect(r.api.callsOf('setWebhook')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.api.callsOf('setWebhook')).toHaveLength(2);
  });
});

describe('failures at launch', () => {
  it('a rejected token (401 from getMe) is logged as an error and never retried', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.failNext('getMe', 401, 'Unauthorized');

    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(60 * 60_000);

    expect(r.methods()).toEqual(['getMe']);
    expect(r.lines('error').map((line) => line.msg)).toEqual(['BOT_TOKEN was rejected by Telegram']);
    expect(r.runtime.username()).toBeNull();
    expect(r.runtime.acceptWebhookUpdate(textUpdate(1, 'hi'))).toBe(false);
    expect(r.logs()).not.toContain(TEST_BOT_TOKEN);
  });

  it('a 401 from a later step stops everything as well', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.failNext('getChatMenuButton', 401, 'Unauthorized');
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(r.methods()).toEqual(['getMe', 'getWebhookInfo', 'getMyCommands', 'setMyCommands', 'getChatMenuButton']);
    expect(r.lines('error').map((line) => line.msg)).toEqual(['BOT_TOKEN was rejected by Telegram']);
  });

  it('getMe failing for another reason is retried with backoff: 2 s, 4 s, …, the whole sequence', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.failNext('getMe', 500, 'Internal Server Error');
    r.api.failNext('getMe', 429, 'Too Many Requests: retry after 1');

    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);
    expect(r.methods()).toEqual(['getMe']);
    expect(r.runtime.acceptWebhookUpdate(textUpdate(1, 'hi'))).toBe(false);

    await vi.advanceTimersByTimeAsync(1_999);
    expect(r.methods()).toEqual(['getMe']);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.methods()).toEqual(['getMe', 'getMe']);

    await vi.advanceTimersByTimeAsync(3_999);
    expect(r.methods()).toEqual(['getMe', 'getMe']);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.methods()).toContain('getUpdates');
    expect(r.api.callsOf('getMe')).toHaveLength(3);

    expect(r.lines('warn')).toEqual([
      expect.objectContaining({ where: 'launch', method: 'getMe', error_code: 500 }),
      expect.objectContaining({ where: 'launch', method: 'getMe', error_code: 429 }),
    ]);
    expect(r.lines('error')).toEqual([]);
  });

  it('the backoff is capped at 60 s', async () => {
    vi.useFakeTimers();
    const r = rig();
    for (let i = 0; i < 8; i++) r.api.failNext('getMe', 500, 'Internal Server Error');
    r.runtime.launch();
    // 2 + 4 + 8 + 16 + 32 + 60 + 60 + 60 seconds
    await vi.advanceTimersByTimeAsync(242_000 - 1);
    expect(r.api.callsOf('getMe')).toHaveLength(8);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.api.callsOf('getMe')).toHaveLength(9);
    expect(r.methods()).toContain('getUpdates');
  });

  it('a failed setup step is logged and ignored — polling starts — and only that step is retried later', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.failNext('setChatMenuButton', 500, 'Internal Server Error');

    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);

    expect(r.methods()).toEqual([
      'getMe',
      'getWebhookInfo',
      'getMyCommands',
      'setMyCommands',
      'getChatMenuButton',
      'setChatMenuButton',
      'getMyShortDescription',
      'setMyShortDescription',
      'getMyDescription',
      'setMyDescription',
      'deleteWebhook',
      'getUpdates',
    ]);
    expect(r.lines('warn')).toEqual([expect.objectContaining({ where: 'setup', method: 'setChatMenuButton', error_code: 500 })]);

    r.api.calls.splice(0);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(r.methods()).toEqual(['getChatMenuButton', 'setChatMenuButton']);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(r.methods()).toEqual(['getChatMenuButton', 'setChatMenuButton']);
    // polling was started once
    expect(r.lines('info')).toHaveLength(1);
  });

  it('a failing setWebhook is retried without repeating getMe or the steps that succeeded', async () => {
    vi.useFakeTimers();
    const r = rig(WEBHOOK);
    r.api.failNext('setWebhook', 502, 'Bad Gateway');
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);
    expect(r.lines('warn')).toEqual([expect.objectContaining({ where: 'launch', method: 'setWebhook', error_code: 502 })]);
    // the secret of the webhook is in the payload of the failed call, not in the log
    expect(r.logs()).not.toContain('test-secret');

    r.api.calls.splice(0);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(r.methods()).toEqual(['setWebhook']);
    // the self-check starts 30 s after the first SUCCESSFUL setWebhook
    r.api.calls.splice(0);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(r.methods()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.methods()).toEqual(['getWebhookInfo']);
  });

  it('polling that ends with a 409 is explained, and 30 s later the guard decides again', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.failNext('getUpdates', 409, 'Conflict: terminated by other getUpdates request');

    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);

    expect(r.lines('error').map((line) => line.msg)).toEqual([
      'Polling was stopped by Telegram (409): another process polls with the same BOT_TOKEN, or a webhook was registered meanwhile. Checking again in 30 s.',
    ]);
    // production's self-check has taken the bot back meanwhile
    r.api.results.set('getWebhookInfo', OTHER_WEBHOOK);
    r.api.calls.splice(0);

    await vi.advanceTimersByTimeAsync(29_999);
    expect(r.methods()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.methods()).toEqual(['getWebhookInfo']);
    expect(String(r.lines('error')[1]?.msg)).toContain('Refusing to poll');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(r.methods()).toEqual(['getWebhookInfo']);
  });

  it('after a 409 without a webhook polling starts again', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.failNext('getUpdates', 409, 'Conflict: terminated by other getUpdates request');
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);
    r.api.calls.splice(0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(r.methods()).toEqual(['getWebhookInfo', ...READERS, 'deleteWebhook', 'getUpdates']);
  });

  it('polling that ends with a 401 is a rejected token', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.failNext('getUpdates', 401, 'Unauthorized');
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(r.lines('error').map((line) => line.msg)).toEqual(['BOT_TOKEN was rejected by Telegram']);
    expect(r.api.callsOf('getUpdates')).toHaveLength(1);
  });
});

describe('stop', () => {
  it('resolves true when idle, before launch and after', async () => {
    const idle = rig();
    await expect(idle.runtime.stop()).resolves.toBe(true);

    const r = rig();
    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('getUpdates'));
    r.api.calls.splice(0);
    await expect(r.runtime.stop()).resolves.toBe(true);
    // polling is stopped: grammY confirms the offset with one last getUpdates; the webhook is not touched
    expect(r.methods()).toEqual(['getUpdates']);
    expect(r.api.callsOf('getUpdates')[0]?.payload).toMatchObject({ limit: 1 });
  });

  it('stop() during a pending retry cancels it', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.api.failNext('getMe', 500, 'Internal Server Error');
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    await r.runtime.stop();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(r.methods()).toEqual(['getMe']);
  });

  it('waits for a running handler; resolves true once it has finished', async () => {
    const r = rig(WEBHOOK);
    r.runtime.launch();
    await vi.waitFor(() => expect(r.methods()).toContain('setWebhook'));
    const release = r.api.hold('sendMessage');
    r.runtime.acceptWebhookUpdate(textUpdate(1, '/help'));
    await vi.waitFor(() => expect(r.methods()).toContain('sendMessage'));

    let stopped: boolean | undefined;
    const stopping = r.runtime.stop().then((drained) => {
      stopped = drained;
    });
    await settle();
    expect(stopped).toBeUndefined();
    release();
    await stopping;
    expect(stopped).toBe(true);
  });

  it('resolves false when a handler is still running after 5 s', async () => {
    vi.useFakeTimers();
    const r = rig(WEBHOOK);
    r.runtime.launch();
    await vi.advanceTimersByTimeAsync(0);
    const release = r.api.hold('sendMessage');
    r.runtime.acceptWebhookUpdate(textUpdate(1, '/help'));
    await vi.advanceTimersByTimeAsync(0);

    let stopped: boolean | undefined;
    void r.runtime.stop().then((drained) => {
      stopped = drained;
    });
    await vi.advanceTimersByTimeAsync(4_999);
    expect(stopped).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(stopped).toBe(false);
    release();
  });
});
