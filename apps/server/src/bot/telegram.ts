// Send / edit helpers. Defaults (HTML parse mode, link previews off) are applied here and not by an API transformer:
// transformers are layered, and a test transformer installed later would hide an inner one.
import { GrammyError, type InputFile } from 'grammy';
import type { InlineKeyboardMarkup, Message, ReplyParameters } from 'grammy/types';
import type { BotContext, Toast } from './context';

export interface MessageExtra {
  reply_markup?: InlineKeyboardMarkup | undefined;
  reply_parameters?: ReplyParameters;
}

const DEFAULTS = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } } as const;

/** The defaults plus the extras that are really set (a keyboard that is `undefined` is left out of the payload). */
function withDefaults(extra: MessageExtra): typeof DEFAULTS & MessageExtra {
  const { reply_markup: keyboard, ...rest } = extra;
  return keyboard === undefined ? { ...DEFAULTS, ...rest } : { ...DEFAULTS, ...rest, reply_markup: keyboard };
}

/** A 429 that asks to wait at most this many seconds is retried once; anything longer is a failure. */
const MAX_RETRY_AFTER_S = 5;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function chatIdOf(ctx: BotContext): number {
  const id = ctx.chat?.id;
  if (id === undefined) throw new Error('this update has no chat to write to');
  return id;
}

/** True for a Telegram error whose description contains one of the given fragments. */
function describes(error: unknown, ...fragments: string[]): boolean {
  if (!(error instanceof GrammyError)) return false;
  const description = error.description.toLowerCase();
  return fragments.some((fragment) => description.includes(fragment));
}

/** Runs the call; on a 429 with a short `retry_after` waits that long and runs it once more. */
async function withRetry<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    const retryAfter = error instanceof GrammyError && error.error_code === 429 ? error.parameters.retry_after : undefined;
    if (retryAfter === undefined || retryAfter > MAX_RETRY_AFTER_S) throw error;
    await sleep(retryAfter * 1000);
    return call();
  }
}

/** sendMessage to the chat of the update. A failure rejects and ends the update in the error boundary. */
export async function send(ctx: BotContext, text: string, extra: MessageExtra = {}): Promise<Message.TextMessage> {
  const chatId = chatIdOf(ctx);
  const message = await withRetry(() => ctx.api.sendMessage(chatId, text, withDefaults(extra)));
  ctx.flags.sentMessage = true;
  return message;
}

/**
 * sendPhoto to the chat of the update: a file to upload, or the file_id of one sent before; the caption takes the
 * same defaults as a text (HTML). A failure rejects, like send.
 */
export async function sendPhoto(ctx: BotContext, photo: string | InputFile, caption: string, extra: MessageExtra = {}): Promise<Message.PhotoMessage> {
  const chatId = chatIdOf(ctx);
  const { reply_markup: keyboard, ...rest } = extra;
  const other = { parse_mode: 'HTML' as const, caption, ...rest, ...(keyboard === undefined ? {} : { reply_markup: keyboard }) };
  const message = await withRetry(() => ctx.api.sendPhoto(chatId, photo, other));
  ctx.flags.sentMessage = true;
  return message;
}

/**
 * editMessageText with the same defaults; without `reply_markup` the message loses its inline keyboard.
 * "message is not modified" is ignored; a message that cannot be edited any more is replaced by a new one.
 * Returns the id of the message that shows the text now.
 */
export async function edit(ctx: BotContext, messageId: number, text: string, extra: MessageExtra = {}): Promise<number> {
  const chatId = chatIdOf(ctx);
  try {
    await withRetry(() => ctx.api.editMessageText(chatId, messageId, text, withDefaults(extra)));
    return messageId;
  } catch (error) {
    if (describes(error, 'message is not modified')) return messageId;
    if (describes(error, 'message to edit not found', "message can't be edited")) return (await send(ctx, text, extra)).message_id;
    throw error;
  }
}

/** Removes the inline keyboard of a message; best effort (all errors ignored). `null` = there is no such message. */
export async function stripKeyboard(ctx: BotContext, messageId: number | null): Promise<void> {
  if (messageId === null) return;
  try {
    await ctx.api.editMessageReplyMarkup(chatIdOf(ctx), messageId);
  } catch {
    // The message is gone, too old, or never had a keyboard: nothing to remove.
  }
}

/** Replaces the inline keyboard of a message; best effort (all errors ignored), like stripKeyboard. */
export async function setKeyboard(ctx: BotContext, messageId: number, keyboard: InlineKeyboardMarkup): Promise<void> {
  try {
    await ctx.api.editMessageReplyMarkup(chatIdOf(ctx), messageId, { reply_markup: keyboard });
  } catch {
    // The message is gone or too old.
  }
}

/** deleteMessage; best effort (bots may delete only messages younger than 48 hours). */
export async function remove(ctx: BotContext, messageId: number | null): Promise<void> {
  if (messageId === null) return;
  try {
    await ctx.api.deleteMessage(chatIdOf(ctx), messageId);
  } catch {
    // Already deleted or too old.
  }
}

/** answerCallbackQuery with an optional toast / alert. Its own errors (the query is too old) are ignored. */
export async function answerCallback(ctx: BotContext, toast?: Toast): Promise<void> {
  const id = ctx.callbackQuery?.id;
  if (id === undefined) return;
  try {
    const other = toast === undefined ? undefined : toast.alert === true ? { text: toast.text, show_alert: true } : { text: toast.text };
    await ctx.api.answerCallbackQuery(id, other);
  } catch {
    // Nothing to do: the spinner on the button has long gone.
  }
}
