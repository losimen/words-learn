// Bot test support: the real createBot() on the services harness, driven with bot.handleUpdate(); every outgoing
// Bot API call is answered by a fake installed as the OUTERMOST API transformer (it never calls `prev`, so there is
// no network), and recorded with its final payload.
import type { Mode, TrainingState } from '@words/core';
import type { Bot, Transformer } from 'grammy';
import type { Update, UserFromGetMe } from 'grammy/types';
import { createBot } from '../../src/bot/bot';
import type { BotContext } from '../../src/bot/context';
import type { AppConfig } from '../../src/config';
import type { BotDeps, BotState, ClockImageRenderer, Logger } from '../../src/contracts';
import { createHarness, seedCards, seedUser } from '../helpers/harness';
import type { Harness } from '../helpers/harness';

export const BOT_INFO: UserFromGetMe = {
  id: 42,
  is_bot: true,
  first_name: 'Words',
  username: 'words_test_bot',
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
  can_manage_bots: false,
  supports_join_request_queries: false,
};

/** The user of seedUser(): updates come from this account unless a test says otherwise. */
export const USER_ID = 7;
export const GROUP_CHAT_ID = -100200300;
/** Incoming and outgoing messages of a chat draw their ids from one counter, exactly as in a real private chat. */
const FIRST_MESSAGE_ID = 1000;

export interface ApiCall {
  method: string;
  payload: Record<string, unknown>;
}

export type Button = { text: string; callback_data?: string; url?: string; web_app?: { url: string }; copy_text?: { text: string } };

interface Failure {
  error_code: number;
  description: string;
  parameters?: { retry_after?: number };
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The inline keyboard of a payload ([] when it has none). */
function markupOf(payload: Record<string, unknown>): Button[][] {
  const markup = payload.reply_markup as { inline_keyboard?: Button[][] } | undefined;
  return markup?.inline_keyboard ?? [];
}

/**
 * A small stand-in for the Bot API. sendMessage / editMessageText answer with a message object; the bot-wide
 * settings behave like the real thing (what a set* call wrote is what the matching get* call returns, so a second
 * "process" sees the values of the first); getUpdates waits until polling is aborted; everything else answers `true`.
 */
export class FakeApi {
  /** every outgoing Bot API call, in order */
  readonly calls: ApiCall[] = [];
  /** every call takes this long (milliseconds); 0 = answers in the same tick */
  delayMs = 0;
  /** results by method name; a function is called with the payload */
  readonly results = new Map<string, unknown>([
    ['getMe', BOT_INFO],
    ['getWebhookInfo', { url: '', has_custom_certificate: false, pending_update_count: 0 }],
    ['getMyCommands', []],
    ['getChatMenuButton', { type: 'default' }],
    ['getMyDescription', { description: '' }],
    ['getMyShortDescription', { short_description: '' }],
  ]);

  /** every message the bot sent (sendMessage), in order */
  readonly sentMessages: Array<{ messageId: number; chatId: number; text: string }> = [];

  /** every photo the bot sent (sendPhoto), in order: `photo` is the uploaded file (an object) or a file_id (a string) */
  readonly sentPhotos: Array<{ messageId: number; chatId: number; caption: string; photo: unknown }> = [];

  /** the inline keyboard every existing bot message carries now ([] = none): a small model of the chat */
  readonly keyboards = new Map<number, Button[][]>();

  private readonly failures = new Map<string, Failure[]>();
  private readonly gates = new Map<string, Promise<void>>();
  private readonly lastBotMessage = new Map<number, number>();
  private messageCounter = FIRST_MESSAGE_ID;

  nextMessageId(): number {
    return this.messageCounter++;
  }

  /** The message the bot sent or edited last in that chat. */
  lastMessageId(chatId: number): number | undefined {
    return this.lastBotMessage.get(chatId);
  }

  /** The next call of that method is answered with this Telegram error. */
  failNext(method: string, errorCode: number, description: string, parameters?: { retry_after?: number }): void {
    const queue = this.failures.get(method) ?? [];
    queue.push(parameters ? { error_code: errorCode, description, parameters } : { error_code: errorCode, description });
    this.failures.set(method, queue);
  }

  /** Forgets the scripted failures that no call has consumed. */
  clearFailures(): void {
    this.failures.clear();
  }

  /** Calls of that method do not answer until the returned function is called. */
  hold(method: string): () => void {
    let release!: () => void;
    this.gates.set(
      method,
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    return () => {
      this.gates.delete(method);
      release();
    };
  }

  callsOf(method: string): ApiCall[] {
    return this.calls.filter((call) => call.method === method);
  }

  readonly transformer: Transformer = async (_prev, method, payload, signal) => {
    const data = payload as Record<string, unknown>;
    this.calls.push({ method, payload: data });
    if (this.delayMs > 0) await sleep(this.delayMs);
    await this.gates.get(method);

    const failure = this.failures.get(method)?.shift();
    if (failure) return { ok: false, ...failure } as never;
    return { ok: true, result: await this.answer(method, data, signal) } as never;
  };

  private async answer(method: string, payload: Record<string, unknown>, signal: Parameters<Transformer>[3]): Promise<unknown> {
    switch (method) {
      case 'sendMessage': {
        const sent = this.message(payload, this.nextMessageId());
        this.sentMessages.push({ messageId: Number(sent.message_id), chatId: Number(payload.chat_id), text: String(payload.text) });
        return sent;
      }
      case 'sendPhoto': {
        // the file of an upload gets a file_id the bot can send again
        const messageId = this.nextMessageId();
        const sent = this.message(payload, messageId);
        this.sentPhotos.push({ messageId, chatId: Number(payload.chat_id), caption: String(payload.caption ?? ''), photo: payload.photo });
        const fileId = typeof payload.photo === 'string' ? payload.photo : `photo-${messageId}`;
        return { ...sent, text: undefined, caption: payload.caption, photo: [{ file_id: fileId, file_unique_id: `u-${messageId}`, width: 512, height: 512 }] };
      }
      case 'editMessageText':
        return this.message(payload, Number(payload.message_id));
      case 'editMessageReplyMarkup':
        this.keyboards.set(Number(payload.message_id), markupOf(payload));
        return true;
      case 'deleteMessage':
        this.keyboards.delete(Number(payload.message_id));
        return true;
      case 'getUpdates':
        // Long polling: nothing ever arrives; the call ends when the bot is stopped.
        if (signal && !signal.aborted) await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve()));
        return [];
      case 'setMyCommands':
        this.results.set('getMyCommands', payload.commands);
        return true;
      case 'setChatMenuButton':
        this.results.set('getChatMenuButton', payload.menu_button ?? { type: 'default' });
        return true;
      case 'setMyDescription':
        this.results.set('getMyDescription', { description: payload.description });
        return true;
      case 'setMyShortDescription':
        this.results.set('getMyShortDescription', { short_description: payload.short_description });
        return true;
      case 'setWebhook':
        this.results.set('getWebhookInfo', { url: payload.url, has_custom_certificate: false, pending_update_count: 0 });
        return true;
      case 'deleteWebhook':
        this.results.set('getWebhookInfo', { url: '', has_custom_certificate: false, pending_update_count: 0 });
        return true;
      default: {
        const scripted = this.results.get(method);
        if (scripted === undefined) return true;
        return typeof scripted === 'function' ? (scripted as (p: Record<string, unknown>) => unknown)(payload) : scripted;
      }
    }
  }

  private message(payload: Record<string, unknown>, messageId: number): Record<string, unknown> {
    const chatId = Number(payload.chat_id);
    this.lastBotMessage.set(chatId, messageId);
    this.keyboards.set(messageId, markupOf(payload));
    return {
      message_id: messageId,
      date: Math.floor(Date.now() / 1000),
      chat: { id: chatId, type: chatId < 0 ? 'group' : 'private' },
      from: BOT_INFO,
      text: payload.text,
    };
  }
}

/**
 * A logger that keeps everything in memory as JSON lines. Errors are expanded the way pino's `err` serializer does
 * it (message, stack and every enumerable property), so a careless `logger.error({ err })` WOULD show up in logs()
 * with the bot token and the payload of the failed call — which is what the "secrets stay out of the log" tests check.
 */
export function createMemoryLogger(): { logger: Logger; logs(): string; lines(): Array<Record<string, unknown>> } {
  const lines: string[] = [];
  const flatten = (value: unknown, seen: WeakSet<object>): unknown => {
    if (typeof value === 'bigint') return String(value);
    if (typeof value === 'function') return `[function ${value.name}]`;
    if (typeof value !== 'object' || value === null) return value;
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    if (Array.isArray(value)) return value.map((item) => flatten(item, seen));
    const out: Record<string, unknown> = {};
    if (value instanceof Error) Object.assign(out, { name: value.name, message: value.message, stack: value.stack });
    for (const [key, item] of Object.entries(value)) out[key] = flatten(item, seen);
    return out;
  };
  const write =
    (level: string) =>
    (obj: unknown, msg?: string): void => {
      const fields = typeof obj === 'string' ? { msg: obj } : (flatten(obj, new WeakSet()) as Record<string, unknown>);
      lines.push(JSON.stringify({ level, ...fields, ...(msg === undefined ? {} : { msg }) }));
    };
  return {
    logger: { debug: write('debug'), info: write('info'), warn: write('warn'), error: write('error') },
    logs: () => lines.join('\n'),
    lines: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

type ChatType = 'private' | 'group';
interface From {
  userId?: number;
  chatType?: ChatType;
}

export interface BotHarness {
  h: Harness; // from test/helpers/harness.ts
  bot: Bot<BotContext>;
  calls: ApiCall[]; // every outgoing Bot API call, in order
  text(text: string, opts?: { userId?: number; chatType?: 'private' | 'group' }): Promise<void>;
  command(command: string, args?: string, opts?: { userId?: number; chatType?: 'private' | 'group' }): Promise<void>;
  press(data: string, opts?: { userId?: number; messageId?: number; chatType?: 'private' | 'group' }): Promise<void>; // callback_query
  media(kind: 'photo' | 'sticker' | 'voice', opts?: { userId?: number }): Promise<void>;
  edited(text: string, opts?: { userId?: number; messageId?: number; editDate?: number }): Promise<void>; // edited_message; editDate defaults to "now" (Date.now() / 1000)
  failNext(method: string, errorCode: number, description: string, parameters?: { retry_after?: number }): void; // next call of that method rejects
  logs(): string; // everything the bot wrote to its logger so far (JSON lines)
  sent(): string[]; // texts of sendMessage calls so far
  lastKeyboard(): Button[][];
  restart(): void; // new Bot on the same database (simulates a process restart)

  // ── beyond the interface of the spec: what the listed cases additionally need ──
  /** the fake Bot API: delay, scripted results, calls by method */
  api: FakeApi;
  /** the logger records, parsed */
  logLines(): Array<Record<string, unknown>>;
  /** every update handed to the bot so far, in order */
  updates: Update[];
  /** Hands over a raw update (an update_id is added unless the fields carry one). */
  update(fields: Record<string, unknown>): Promise<void>;
  /** A private-chat message of that user with the given extra fields (a fresh message id). */
  message(fields: Record<string, unknown>, opts?: From): Promise<void>;
  /** the text of the last sendMessage call */
  lastSent(): string;
  /** message id of the last message the bot SENT whose text contains `fragment` (throws when there is none) */
  idOf(fragment: string): number;
  /** the buttons of lastKeyboard(), flattened */
  buttons(): Button[];
  /** Forgets the recorded calls (not the state of the fake API). */
  clearCalls(): void;
}

function inlineKeyboardOf(call: ApiCall | undefined): Button[][] {
  return call === undefined ? [] : markupOf(call.payload);
}

export function createBotHarness(overrides?: { config?: Partial<AppConfig>; clockImage?: ClockImageRenderer; pluralRequired?: boolean }): BotHarness {
  const h = createHarness({
    ...(overrides?.config === undefined ? {} : { config: overrides.config }),
    ...(overrides?.pluralRequired === undefined ? {} : { pluralRequired: overrides.pluralRequired }),
  });
  const api = new FakeApi();
  const memory = createMemoryLogger();
  const deps: BotDeps = {
    config: h.config,
    services: h.services,
    logger: memory.logger,
    ...(overrides?.clockImage === undefined ? {} : { clockImage: overrides.clockImage }),
  };
  const updates: Update[] = [];
  let updateCounter = 0;

  const build = (): Bot<BotContext> => {
    const bot = createBot(deps, BOT_INFO);
    bot.api.config.use(api.transformer);
    return bot;
  };
  let bot = build();

  const user = (id: number): Record<string, unknown> => ({ id, is_bot: false, first_name: 'Тест', username: 'tester', language_code: 'uk' });
  const chat = (userId: number, type: ChatType = 'private'): Record<string, unknown> =>
    type === 'group' ? { id: GROUP_CHAT_ID, type: 'group', title: 'A group' } : { id: userId, type: 'private', first_name: 'Тест', username: 'tester' };
  const chatIdOf = (userId: number, type: ChatType = 'private'): number => (type === 'group' ? GROUP_CHAT_ID : userId);
  const now = (): number => Math.floor(Date.now() / 1000);
  const lastIncoming = new Map<number, number>();

  // The update is built — and its ids are taken — before the first await, so two calls made without awaiting hand
  // their updates over in call order.
  const update = (fields: Record<string, unknown>): Promise<void> => {
    const built = { update_id: ++updateCounter, ...fields } as unknown as Update;
    updates.push(built);
    return bot.handleUpdate(built);
  };

  const message = (fields: Record<string, unknown>, opts: From = {}): Promise<void> => {
    const userId = opts.userId ?? USER_ID;
    const messageId = api.nextMessageId();
    lastIncoming.set(userId, messageId);
    return update({ message: { message_id: messageId, date: now(), chat: chat(userId, opts.chatType), from: user(userId), ...fields } });
  };

  const lastOf = (...methods: string[]): ApiCall | undefined => api.calls.findLast((call) => methods.includes(call.method));

  return {
    h,
    get bot() {
      return bot;
    },
    calls: api.calls,
    api,
    updates,
    update,
    message,

    text: (text, opts) => message({ text }, opts),

    command(command, args, opts) {
      const text = args === undefined || args === '' ? `/${command}` : `/${command} ${args}`;
      return message({ text, entities: [{ type: 'bot_command', offset: 0, length: command.length + 1 }] }, opts);
    },

    press(data, opts = {}) {
      const userId = opts.userId ?? USER_ID;
      const chatId = chatIdOf(userId, opts.chatType);
      const messageId = opts.messageId ?? api.lastMessageId(chatId) ?? api.nextMessageId();
      return update({
        callback_query: {
          id: `cb-${updateCounter + 1}`,
          from: user(userId),
          chat_instance: 'test',
          data,
          message: { message_id: messageId, date: now(), chat: chat(userId, opts.chatType), from: BOT_INFO, text: 'a bot message' },
        },
      });
    },

    media(kind, opts) {
      const file = { file_id: 'file-1', file_unique_id: 'unique-1' };
      const content = {
        photo: { photo: [{ ...file, width: 90, height: 90 }] },
        sticker: { sticker: { ...file, type: 'regular', width: 512, height: 512, is_animated: false, is_video: false } },
        voice: { voice: { ...file, duration: 3 } },
      } as const;
      return message(content[kind], opts);
    },

    edited(text, opts = {}) {
      const userId = opts.userId ?? USER_ID;
      const messageId = opts.messageId ?? lastIncoming.get(userId) ?? api.nextMessageId();
      return update({
        edited_message: { message_id: messageId, date: now() - 5, edit_date: opts.editDate ?? now(), chat: chat(userId), from: user(userId), text },
      });
    },

    failNext: (method, errorCode, description, parameters) => api.failNext(method, errorCode, description, parameters),
    logs: memory.logs,
    logLines: memory.lines,
    sent: () => api.callsOf('sendMessage').map((call) => String(call.payload.text)),
    lastSent: () => String(lastOf('sendMessage')?.payload.text ?? ''),
    idOf(fragment) {
      const found = api.sentMessages.findLast((sent) => sent.text.includes(fragment));
      if (!found) throw new Error(`the bot sent no message containing "${fragment}"`);
      return found.messageId;
    },
    lastKeyboard: () => inlineKeyboardOf(lastOf('sendMessage', 'editMessageText')),
    buttons: () => inlineKeyboardOf(lastOf('sendMessage', 'editMessageText')).flat(),
    clearCalls: () => void api.calls.splice(0),

    restart() {
      bot = build();
    },
  };
}

/** callback_data of the buttons of a keyboard, row by row. */
export function dataOf(keyboard: Button[][]): Array<Array<string | undefined>> {
  return keyboard.map((row) => row.map((button) => button.callback_data));
}

/** The inline keyboard a recorded call carried ([] when it had none). */
export function keyboardOf(call: ApiCall | undefined): Button[][] {
  return inlineKeyboardOf(call);
}

/** A harness whose user USER_ID exists and owns these cards (one batch, in this order); `mode` fixes the direction. */
export function createSeededHarness(lines: string[], opts: { mode?: Mode; config?: Partial<AppConfig> } = {}): BotHarness {
  const bh = createBotHarness(opts.config ? { config: opts.config } : undefined);
  seedUser(bh.h, USER_ID);
  if (lines.length > 0) seedCards(bh.h, USER_ID, lines);
  if (opts.mode) bh.h.services.settings.setMode(USER_ID, opts.mode);
  return bh;
}

/** The conversation state of the user as the bot stored it. */
export function stateOf(bh: BotHarness, userId: number = USER_ID): BotState {
  return bh.h.services.botState.get(userId);
}

/** The bot session of the user (as getState reports it: this ends an idle session and repairs a vanished question). */
export function sessionOf(bh: BotHarness, userId: number = USER_ID): TrainingState {
  return bh.h.services.training.getState(userId, 'bot');
}

/** Number of answers recorded for the user, all time. */
export function answersOf(bh: BotHarness, userId: number = USER_ID): number {
  return bh.h.services.stats.get(userId).allTime.answers;
}

/** The messages that carry the training buttons right now, according to the fake chat (ascending ids). */
export function messagesWithTrainingButtons(bh: BotHarness): number[] {
  return [...bh.api.keyboards]
    .filter(([, keyboard]) => keyboard.flat().some((button) => button.callback_data?.startsWith('t:i:')))
    .map(([messageId]) => messageId)
    .sort((a, b) => a - b);
}
