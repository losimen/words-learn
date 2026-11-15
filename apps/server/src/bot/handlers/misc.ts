// Everything around the conversation itself: the error boundary, the private-chat gate (groups), edited messages
// and non-text messages.
import { looksLikeCardInput } from '@words/core';
import { GrammyError } from 'grammy';
import type { MiddlewareFn } from 'grammy';
import type { Message } from 'grammy/types';
import type { BotDeps } from '../../contracts';
import type { BotContext } from '../context';
import { logBotError } from '../log';
import { M } from '../messages';
import { answerCallback, send } from '../telegram';
import type { TrainingFlow } from './training';

/** An edit is answered only while it is this fresh: Telegram also reports changes the bot cannot see. */
const EDIT_REPLY_WINDOW_S = 60;
/** How many answered edits are remembered, so that a second edit of the same message stays unanswered. */
const EDIT_MEMORY_SIZE = 200;

/** Message kinds that get the "text only" reply; other messages without text are service messages and are ignored. */
const NON_TEXT_KINDS = [
  'photo',
  'video',
  'animation',
  'audio',
  'voice',
  'video_note',
  'document',
  'sticker',
  'location',
  'venue',
  'contact',
  'poll',
  'dice',
] as const satisfies ReadonlyArray<keyof Message>;

/**
 * The error boundary is a middleware and not `bot.catch`: grammY consults that handler only inside its polling loop,
 * while `bot.handleUpdate()` — webhook mode and every test — simply rejects. It never rethrows, so a handler can
 * neither crash the process nor leave a rejected promise behind.
 */
export function createErrorBoundary({ logger }: BotDeps): MiddlewareFn<BotContext> {
  return async (ctx, next) => {
    ctx.flags = { sentMessage: false, sentPrompt: false };
    try {
      await next();
    } catch (error) {
      const updateId = ctx.update.update_id;
      // The user blocked the bot: there is nobody to tell.
      if (error instanceof GrammyError && error.error_code === 403) {
        logBotError(logger, 'debug', 'handler', error, updateId);
        return;
      }
      logBotError(logger, 'error', 'handler', error, updateId);
      if (ctx.chat?.type === 'private') await send(ctx, M.error).catch(() => undefined);
    }
  };
}

/** True for a group message that starts with `/start` or with a command addressed to this bot (`/cmd@username`). */
function addressesBot(message: Message, username: string): boolean {
  const entity = message.entities?.[0];
  if (entity === undefined || entity.type !== 'bot_command' || entity.offset !== 0) return false;
  const command = (message.text ?? '').slice(1, entity.length);
  const at = command.indexOf('@');
  if (at === -1) return command === 'start';
  return command.slice(at + 1).toLowerCase() === username.toLowerCase();
}

/**
 * Lets only private-chat updates through. Elsewhere the bot does nothing, with two exceptions that say where it
 * works; no user row is created. Membership updates are ignored everywhere.
 */
export function createPrivateGate(): MiddlewareFn<BotContext> {
  return async (ctx, next) => {
    if (ctx.myChatMember !== undefined) return;
    if (ctx.chat?.type === 'private') {
      await next();
      return;
    }
    if (ctx.callbackQuery !== undefined) {
      await answerCallback(ctx, { text: M.groupOnlyShort, alert: true });
      return;
    }
    const message = ctx.message;
    if (message !== undefined && addressesBot(message, ctx.me.username)) await send(ctx, M.groupOnly(ctx.me.username));
  };
}

/**
 * An edit is never processed: an edited answer is not re-checked and an edited card line does not change the card.
 * A real, recent edit is answered once, and the reply never asks to "send it again" — a resent old answer would be
 * graded against the next card.
 */
export function createEditedHandler(training: TrainingFlow): (ctx: BotContext) => Promise<void> {
  const answered = new Set<string>();

  return async (ctx) => {
    const edited = ctx.editedMessage;
    if (edited === undefined) return;
    const { text, edit_date: editDate } = edited;
    if (typeof text !== 'string') return;
    if (editDate === undefined || Date.now() / 1000 - editDate > EDIT_REPLY_WINDOW_S) return;

    // An LRU: a Set iterates in insertion order, so re-inserting a key makes it the most recently used one.
    const key = `${edited.chat.id}:${edited.message_id}`;
    const answeredBefore = answered.delete(key);
    answered.add(key);
    if (answeredBefore) return;
    if (answered.size > EDIT_MEMORY_SIZE) {
      const oldest = answered.values().next().value;
      if (oldest !== undefined) answered.delete(oldest);
    }

    const reply = looksLikeCardInput(text) ? M.editedCardLine : training.sessionActive(ctx) ? M.editedAnswer : M.editedOther;
    await send(ctx, reply, { reply_parameters: { message_id: edited.message_id, allow_sending_without_reply: true } });
  };
}

/** Photos, stickers, voice messages and the like; captions are not parsed. */
export function createNonTextHandler({ services }: BotDeps): (ctx: BotContext) => Promise<void> {
  return async (ctx) => {
    const message = ctx.message;
    if (message === undefined || !NON_TEXT_KINDS.some((kind) => message[kind] !== undefined)) return;
    const pendingActive = services.botState.get(ctx.user.id).pending !== null;
    await send(ctx, pendingActive ? M.pendingNeedsText : M.nonText);
  };
}
