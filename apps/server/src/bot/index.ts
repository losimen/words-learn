// createBotRuntime: launches the bot in the background, retries with backoff, guards polling against a token that
// has a webhook elsewhere, registers the webhook and checks it periodically, and stops gracefully.
//
// One token, one process: a polling process deletes the webhook before it polls and rewrites the bot-wide commands,
// descriptions and Menu Button. The polling guard refuses the common accident (a local run with the production
// token); the webhook self-check repairs production within five minutes when someone forces it.
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Bot } from 'grammy';
import type { Update, WebhookInfo } from 'grammy/types';
import type { BotDeps, BotRuntime } from '../contracts';
import { createBot, whenIdle } from './bot';
import type { BotContext } from './context';
import { logBotError } from './log';
import { ALLOWED_UPDATES, SETUP_STEPS, isTelegramError, registerWebhook, setup } from './setup';
import type { SetupStep } from './setup';

const RETRY_BASE_MS = 2_000;
const RETRY_MAX_MS = 60_000;
/** After a 409 from getUpdates the sequence is run again from the polling guard. */
const CONFLICT_RETRY_MS = 30_000;
const SELF_CHECK_FIRST_MS = 30_000;
const SELF_CHECK_INTERVAL_MS = 5 * 60_000;
/** A delivery error that Telegram reports is worth a warning while it is this recent. */
const WEBHOOK_ERROR_WINDOW_S = 10 * 60;
/** How long stop() waits for running handlers. */
const STOP_DRAIN_MS = 5_000;

type Timer = ReturnType<typeof setTimeout>;

/** Host of a webhook URL; the whole URL is never logged (its path may be a secret of the other deployment). */
function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'an unreadable URL';
  }
}

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/**
 * `makeBot` is a test seam: the runtime tests pass a factory whose bot has a fake API installed.
 * `main.ts` passes `deps` only, which is the call that `CreateBotRuntime` describes.
 */
export function createBotRuntime(deps: BotDeps, makeBot: (deps: BotDeps) => Bot<BotContext> = createBot): BotRuntime {
  const { config, logger } = deps;
  const bot = makeBot(deps);
  const polling = config.botMode === 'polling';

  let launched = false;
  /** stop() was called, the token was rejected, or polling was refused: nothing more is tried. */
  let halted = false;
  /** Webhook mode has no guard. */
  let guardPassed = !polling;
  let setupTodo: readonly SetupStep[] = SETUP_STEPS;
  let receiving = false;
  let attempt = 0;
  let retryTimer: Timer | undefined;
  let checkTimer: Timer | undefined;
  /** Runs of the launch sequence and of the self-check never overlap. */
  let chain: Promise<void> = Promise.resolve();

  function enqueue(step: () => Promise<void>): void {
    chain = chain.then(step).catch((error: unknown) => logBotError(logger, 'error', 'launch', error));
  }

  function halt(): void {
    halted = true;
    clearTimeout(retryTimer);
    clearTimeout(checkTimer);
  }

  function retryIn(delayMs: number): void {
    if (halted) return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => enqueue(advance), delayMs);
    retryTimer.unref();
  }

  /** min(60 s, 2 s x 2^attempt) */
  function backoff(): number {
    const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** attempt);
    attempt += 1;
    return delay;
  }

  function fail(where: string, error: unknown): void {
    if (halted) return;
    if (isTelegramError(error, 401)) {
      halt();
      logger.error({ where }, 'BOT_TOKEN was rejected by Telegram');
      return;
    }
    logBotError(logger, 'warn', where, error);
    retryIn(backoff());
  }

  /** Step 2. A webhook on this token means that another deployment — in practice production — receives its updates. */
  async function mayPoll(): Promise<boolean> {
    const info = await bot.api.getWebhookInfo();
    const url = info.url ?? '';
    if (url === '') return true;
    const host = hostOf(url);
    if (config.botModeExplicit) {
      logger.warn({ where: 'launch' }, `BOT_TOKEN has a webhook at ${host}; BOT_MODE=polling was set explicitly \u{2014} taking the bot over`);
      return true;
    }
    logger.error(
      { where: 'launch' },
      `BOT_TOKEN has an active webhook at ${host} \u{2014} this looks like the production bot. ` +
        'Refusing to poll: use a separate bot for development, or set BOT_MODE=polling to take this one over.',
    );
    return false;
  }

  function pollingEnded(error: unknown): void {
    receiving = false;
    if (halted) return;
    if (isTelegramError(error, 409)) {
      logger.error(
        { where: 'polling' },
        'Polling was stopped by Telegram (409): another process polls with the same BOT_TOKEN, or a webhook was registered meanwhile. ' +
          'Checking again in 30 s.',
      );
      // From step 2: the guard decides whether this process may poll.
      guardPassed = false;
      setupTodo = SETUP_STEPS;
      retryIn(CONFLICT_RETRY_MS);
      return;
    }
    fail('polling', error);
  }

  /** Step 5. 30 s after the first successful setWebhook and then every 5 minutes. */
  function startSelfCheck(): void {
    if (checkTimer !== undefined || halted) return;
    const schedule = (delayMs: number): void => {
      checkTimer = setTimeout(() => {
        enqueue(selfCheck);
        schedule(SELF_CHECK_INTERVAL_MS);
      }, delayMs);
      checkTimer.unref();
    };
    schedule(SELF_CHECK_FIRST_MS);
  }

  /** Step 4. */
  async function receive(): Promise<void> {
    if (polling) {
      receiving = true;
      // Not awaited: the promise settles only when polling stops. grammY itself deletes the webhook before it polls.
      void bot.start({ allowed_updates: ALLOWED_UPDATES }).then(() => {
        receiving = false;
      }, pollingEnded);
    } else {
      await registerWebhook(bot, config);
      receiving = true;
      startSelfCheck();
    }
    logger.info({ where: 'launch', mode: config.botMode, username: bot.botInfo.username }, 'the Telegram bot is receiving updates');
  }

  /** The launch sequence. Every step that has succeeded is skipped, so a retry repeats only what failed. */
  async function advance(): Promise<void> {
    if (halted) return;
    try {
      // 1. getMe. From this moment acceptWebhookUpdate accepts updates: a webhook registered by an earlier run
      //    delivers as soon as the HTTP server listens.
      //    Not `bot.init()`: grammY retries a failing getMe inside it — silently and without bound (network errors,
      //    5xx, 429) — so a network that is down at boot would never be logged and never follow the backoff below.
      //    Setting `botInfo` is all that init() does besides.
      if (!bot.isInited()) bot.botInfo = await bot.api.getMe();
      // 2. Polling guard.
      if (!guardPassed) {
        if (!(await mayPoll())) {
          halt();
          return;
        }
        guardPassed = true;
      }
      if (halted) return;
      // 3. Commands, Menu Button, descriptions: a failed step is logged there and retried later.
      setupTodo = await setup(bot, config, logger, setupTodo);
      if (halted) return;
      // 4. Updates.
      if (!receiving) await receive();
    } catch (error) {
      fail('launch', error);
      return;
    }
    if (setupTodo.length > 0) retryIn(backoff());
    else attempt = 0;
  }

  async function selfCheck(): Promise<void> {
    if (halted) return;
    let info: WebhookInfo;
    try {
      info = await bot.api.getWebhookInfo();
    } catch (error) {
      // Tried again at the next tick.
      if (isTelegramError(error, 401)) fail('self-check', error);
      else logBotError(logger, 'warn', 'self-check', error);
      return;
    }
    if (halted) return;

    if (info.url !== config.webhookUrl) {
      logger.error(
        { where: 'self-check' },
        `Telegram webhook is not registered for this server (found: ${info.url ? hostOf(info.url) : 'none'}) \u{2014} ` +
          'is another process running with the same BOT_TOKEN? Re-registering.',
      );
      // A polling process deletes the webhook AND overwrites commands, descriptions and the Menu Button.
      setupTodo = SETUP_STEPS;
      receiving = false;
      await advance();
      return;
    }

    // A certificate that was not issued, DNS pointing elsewhere and an IPv6-only address surface here and nowhere else.
    const failedAt = info.last_error_date;
    if (failedAt !== undefined && Date.now() / 1000 - failedAt <= WEBHOOK_ERROR_WINDOW_S) {
      const reason = info.last_error_message ?? 'no reason given';
      logger.warn(
        { where: 'self-check', last_error_message: reason, pending_update_count: info.pending_update_count },
        `Telegram could not deliver updates to the webhook: ${reason}`,
      );
    }
  }

  /** Waits for the per-user queue to drain, at most STOP_DRAIN_MS. */
  function drained(): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), STOP_DRAIN_MS);
      void whenIdle(bot).then(() => {
        clearTimeout(timer);
        resolve(true);
      });
    });
  }

  return {
    mode: config.botMode,

    username: () => (bot.isInited() ? bot.botInfo.username : null),

    launch() {
      if (launched) return;
      launched = true;
      enqueue(advance);
    },

    verifyWebhookSecret(header) {
      const secret = config.webhookSecret;
      if (secret === null || typeof header !== 'string') return false;
      // Digests have the same length, so the comparison reveals neither the secret nor its length.
      return timingSafeEqual(digest(header), digest(secret));
    },

    acceptWebhookUpdate(update) {
      if (!bot.isInited()) return false;
      const updateId = typeof update === 'object' && update !== null ? (update as { update_id?: unknown }).update_id : undefined;
      if (typeof updateId !== 'number') {
        // Nothing to retry: Telegram would only send the same body again.
        logger.warn({ where: 'webhook' }, 'ignored a webhook body that is not a Telegram update');
        return true;
      }
      void bot.handleUpdate(update as Update).catch((error: unknown) => logBotError(logger, 'error', 'webhook', error, updateId));
      return true;
    },

    async stop() {
      halt();
      if (bot.isRunning()) await bot.stop().catch((error: unknown) => logBotError(logger, 'warn', 'stop', error));
      // The webhook stays registered: Telegram buffers updates while the process restarts.
      return drained();
    },
  };
}
