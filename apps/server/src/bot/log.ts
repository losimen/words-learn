// The only way an error from the bot reaches the logger.
//
// A BotError carries the whole ctx, and ctx.api.token is the bot token (which is also the HMAC key of every initData).
// A GrammyError carries the payload of the failed call: message texts, button URLs, one-time login links.
// An HttpError wraps the network error, whose message may contain the request URL. None of these objects is ever
// handed to the logger: a flat record of harmless fields is built here instead.
import { BotError, GrammyError, HttpError } from 'grammy';
import type { Logger } from '../contracts';

/** Logs a safe, flat record of a bot error. `where` names the place ('handler', 'webhook', 'polling', 'setup', 'self-check'). */
export function logBotError(logger: Logger, level: 'debug' | 'warn' | 'error', where: string, error: unknown, updateId?: number): void {
  const cause = error instanceof BotError ? error.error : error;
  const record: Record<string, unknown> = { where, update_id: updateId };

  if (cause instanceof GrammyError) {
    record.name = cause.name;
    record.method = cause.method;
    record.error_code = cause.error_code;
    record.description = cause.description;
  } else if (cause instanceof HttpError) {
    record.name = cause.name;
    record.message = cause.message;
  } else if (cause instanceof Error) {
    record.name = cause.name;
    record.message = cause.message;
    record.stack = cause.stack;
  } else {
    record.name = typeof cause;
    record.message = String(cause);
  }

  logger[level](record, `bot error (${where})`);
}
