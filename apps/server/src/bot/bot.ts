// createBot: the grammY Bot with the whole middleware pipeline. The services reach the handlers by closure.
// Tests drive it with bot.handleUpdate() and a recording API transformer; the runtime (index.ts) feeds it real updates.
import { Bot } from 'grammy';
import type { MiddlewareFn } from 'grammy';
import type { UserFromGetMe } from 'grammy/types';
import type { BotDeps } from '../contracts';
import type { BotContext } from './context';
import { createCallbackRouter } from './handlers/callbacks';
import { createCardFlows } from './handlers/cards';
import { createCommands } from './handlers/commands';
import { createGrammarFlow } from './handlers/grammar';
import { createEditedHandler, createErrorBoundary, createNonTextHandler, createPrivateGate } from './handlers/misc';
import { createRecordFlow } from './handlers/record';
import { createTextRouter } from './handlers/text';
import { createTrainingFlow } from './handlers/training';
import { logBotError } from './log';
import { KeyedQueue } from './queue';

/** How many updates of one user may wait behind the one being handled; a further one is dropped. */
export const QUEUE_LIMIT = 20;
/** An update whose update_id was among the last this many is a redelivery and is dropped. */
const DEDUPE_SIZE = 1000;

/** The per-user queue of every bot built here, for the runtime's graceful stop. */
const queues = new WeakMap<Bot<BotContext>, KeyedQueue>();

/** Resolves when no update of that bot is being handled or waiting. */
export function whenIdle(bot: Bot<BotContext>): Promise<void> {
  return queues.get(bot)?.idle() ?? Promise.resolve();
}

function createDeduplication(): MiddlewareFn<BotContext> {
  const seen = new Set<number>();
  return async (ctx, next) => {
    const id = ctx.update.update_id;
    if (seen.has(id)) return;
    seen.add(id);
    if (seen.size > DEDUPE_SIZE) {
      const oldest = seen.values().next().value;
      if (oldest !== undefined) seen.delete(oldest);
    }
    await next();
  };
}

/** `botInfo` is passed by tests so that no network call (getMe) is needed. */
export function createBot(deps: BotDeps, botInfo?: UserFromGetMe): Bot<BotContext> {
  const { config, services, logger } = deps;
  if (config.botToken === null) throw new Error('createBot requires config.botToken');

  const bot = new Bot<BotContext>(config.botToken, botInfo ? { botInfo } : undefined);
  const queue = new KeyedQueue(QUEUE_LIMIT);
  queues.set(bot, queue);

  const training = createTrainingFlow(deps);
  const cards = createCardFlows(deps, training);
  const grammar = createGrammarFlow(deps, training);
  const record = createRecordFlow(deps, training);
  const onCallback = createCallbackRouter(deps, training, cards, grammar, record);
  const onText = createTextRouter(deps, training, cards, grammar, record);
  const onEdited = createEditedHandler(training);
  const onNonText = createNonTextHandler(deps);

  // 1. De-duplication: redelivered updates are dropped here, for polling and webhook alike.
  bot.use(createDeduplication());

  // 2. Per-user queue: the updates of one user are handled strictly one after another, in arrival order, also across
  //    the awaits of Telegram calls inside a handler. A flood from one account cannot grow the process without bound.
  bot.use(async (ctx, next) => {
    const accepted = await queue.run(ctx.from?.id ?? ctx.chat?.id ?? 0, next);
    if (!accepted) logger.debug({ where: 'queue', update_id: ctx.update.update_id }, 'too many updates are waiting for this user: dropped');
  });

  // 3. Error boundary: inside the queue, so its reply is sent while the user's slot is still held.
  bot.use(createErrorBoundary(deps));

  // 4. Private-chat gate: non-private updates and membership updates end here.
  bot.use(createPrivateGate());

  // 5. User: created on first contact; updates from bots are dropped.
  bot.use(async (ctx, next) => {
    const from = ctx.from;
    if (from === undefined || from.is_bot) return;
    ctx.user = services.users.upsertFromTelegram({
      id: from.id,
      firstName: from.first_name,
      username: from.username ?? null,
      languageCode: from.language_code ?? null,
    });
    ctx.flags = { sentMessage: false, sentPrompt: false };
    await next();
  });

  // 6. Prompt sync: after the handler has returned, the current question is made the newest message again.
  //    When the handler throws this step is skipped, so the delivered question stays the one the user really saw.
  bot.use(async (ctx, next) => {
    await next();
    await training.sync(ctx);
  });

  // 7. Edited messages.
  bot.on('edited_message', onEdited);

  // 8. Inline buttons.
  bot.on('callback_query', onCallback);

  // 9. Commands.
  bot.use(createCommands(deps, training, cards, grammar, record));

  // 10. Text: an unknown command, or the text router.
  bot.on('message:text', (ctx) => onText(ctx, ctx.message.text));

  // 11. Other messages: media kinds get a reply, service messages are ignored.
  bot.on('message', onNonText);

  // A log-only safety net for the polling loop; errors of handlers end in the error boundary above.
  bot.catch((error) => logBotError(logger, 'error', 'polling', error));

  return bot;
}
