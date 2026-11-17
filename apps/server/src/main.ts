// Process entrypoint (13.4): config -> logger -> database -> services -> bot -> HTTP server -> signals.
// The one place that reads the environment, opens the database and ends the process.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { MODULE_WORD_SPLITS, WORD_PACKS } from '@words/core';
import { pino, type DestinationStream, type Logger } from 'pino';
import { createBotRuntime } from './bot';
import { createClockImageRenderer } from './bot/clock-image';
import { ConfigError, EN_PREFIX, loadConfig, loadEnglishConfig, type AppConfig } from './config';
import type { BotRuntime, Db } from './contracts';
import { openDatabase } from './db/database';
import { buildApp } from './http/app';
import { createServices, systemDeps } from './services';

/** Expired sessions and login links are deleted at startup and then this often. */
const PURGE_INTERVAL_MS = 60 * 60_000;
/** A shutdown that has not finished after this long ends the process with exit code 1. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

/**
 * Properties that are removed from every log record, whoever logs it: a grammY BotError carries the whole `ctx`
 * (bot token included), a GrammyError the payload of the failed call (message texts, one-time login links), an
 * HttpError the network error with the request URL, and a logged request its `Authorization` header.
 */
const REDACTED_PATHS = ['err.ctx', 'err.payload', 'err.error', 'error.ctx', 'error.payload', 'req.headers'];

/**
 * The logger of the whole process. It is the second line of defence behind `logBotError` (9.6) and the request log
 * of 7.1: even a careless `logger.error({ err })` cannot print the bot token, a message payload or an
 * `Authorization` header. The last line of defence is textual: the bot token is the one secret known at startup, so
 * it is cut out of every finished line as well — an error message or a stack that quotes a Bot API URL stays harmless.
 * `destination` is for tests; the default is stdout.
 */
export function createLogger(
  config: Pick<AppConfig, 'logLevel' | 'botToken'> & { otherSecrets?: readonly (string | null)[] },
  destination?: DestinationStream,
): Logger {
  const secrets = [config.botToken, ...(config.otherSecrets ?? [])].filter((s): s is string => s !== null && s !== '');
  const options = {
    level: config.logLevel,
    redact: { paths: REDACTED_PATHS, remove: true },
    hooks: { streamWrite: (line: string): string => secrets.reduce((out, secret) => out.replaceAll(secret, '[redacted]'), line) },
  };
  return destination === undefined ? pino(options) : pino(options, destination);
}

/** One tenant of the process: its database, its services, its bot and its HTTP app. */
interface TenantStack {
  config: AppConfig;
  db: Db;
  bot: BotRuntime | null;
  app?: FastifyInstance;
}

/** Runs the server until a signal ends it. Resolves once the process is serving (or has refused its configuration). */
export async function main(): Promise<void> {
  // 1. Configuration: every problem at once, before anything is opened.
  let config: AppConfig;
  let configEn: AppConfig;
  try {
    config = loadConfig(process.env);
    configEn = loadEnglishConfig(process.env, config);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    // Nothing is open yet, so the process ends by itself as soon as stderr is flushed: process.exit() could cut the
    // message short when stderr is a pipe.
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  // 2. Logger: both bot tokens are secrets of every line.
  const logger = createLogger({ ...config, otherSecrets: [configEn.botToken] });

  const stacks: TenantStack[] = [];
  let app: FastifyInstance | undefined;
  let stopping = false;

  const die = (error: unknown, message: string): never => {
    logger.fatal({ err: error }, message);
    process.exit(1);
  };

  // Idempotent: a second signal is ignored.
  const shutdown = (signal: NodeJS.Signals): void => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'shutting down');
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    void (async () => {
      // Stop accepting HTTP, webhook deliveries included: Telegram retries them later.
      await app?.close();
      for (const stack of stacks) if (stack.app !== app) await stack.app?.close();
      // Stop polling and the self-check and let running handlers finish. The webhooks stay registered.
      const drained = await Promise.all(stacks.map(async (stack) => (await stack.bot?.stop()) ?? true));
      // A handler that is still running must never find the connection closed under it; SQLite in WAL mode loses
      // nothing when the process ends without close().
      stacks.forEach((stack, i) => {
        if (drained[i]) stack.db.close();
      });
      process.exit(0);
    })().catch((error: unknown) => die(error, 'shutdown failed'));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  // Docker restarts the container.
  process.on('uncaughtException', (error) => die(error, 'uncaught exception'));
  process.on('unhandledRejection', (reason) => die(reason, 'unhandled rejection'));

  try {
    // The web build: `apps/web/dist`, both from `src/` (tsx) and from `dist/` (the bundle). One build for both tenants.
    const webDist = config.webDist ?? resolve(dirname(fileURLToPath(import.meta.url)), '../../web/dist');

    const de = await startTenant(config, logger);
    stacks.push(de.stack);
    const en = await startTenant(configEn, logger.child({ tenant: 'en' }));
    stacks.push(en.stack);
    if (config.devAuth) logger.warn(`DEV_AUTH is on: anyone who can reach this server can log in as user ${config.devUserId}`);

    // 7. HTTP: the English app never listens itself; the German app's server hands it `/api/en/…` and `/web/en/…`.
    const enApp = await buildApp({ config: configEn, services: en.services, bot: en.stack.bot, logger: en.logger, webDist });
    en.stack.app = enApp;
    await enApp.ready();
    app = await buildApp({ config, services: de.services, bot: de.stack.bot, logger, webDist, mounts: [{ prefix: EN_PREFIX, app: enApp }] });
    de.stack.app = app;
    await app.listen({ host: config.host, port: config.port });

    // 8. Only now: in webhook mode the route must exist when Telegram starts delivering.
    if (!stopping) for (const stack of stacks) stack.bot?.launch();
  } catch (error) {
    die(error, 'startup failed');
  }
}

/** Steps 3-5 for one tenant: database (directory and migrations), services and their startup work, the bot. */
async function startTenant(
  config: AppConfig,
  logger: Logger,
): Promise<{ stack: TenantStack; services: ReturnType<typeof createServices>; logger: Logger }> {
  // 3. Database: creates the directory and applies the migrations.
  const db = openDatabase(config.databasePath);

  // 4. Services.
  const services = createServices(systemDeps(db, config));
  if (config.grammar) {
    // Module words that were one comma list are split into a card per meaning: once per user (a marker row), in one transaction.
    const splits = services.cards.reconcileModuleSplits(MODULE_WORD_SPLITS);
    if (splits.users > 0) logger.info(splits, 'module word splits reconciled');
    // Word packs go into the cards of every user: once per user and pack (a marker row), in one transaction.
    const packs = services.cards.reconcileWordPacks(WORD_PACKS);
    if (packs.visits > 0) logger.info(packs, 'word packs reconciled');
  }
  services.auth.purgeExpired();
  setInterval(() => {
    try {
      services.auth.purgeExpired();
    } catch (error) {
      logger.error({ err: error }, 'purging expired sessions failed');
    }
  }, PURGE_INTERVAL_MS).unref();

  // 5. Bot. The dial images of «Годинник» are optional: without the renderer the bot describes the hands in text.
  const clockImage =
    config.botToken === null || !config.grammar
      ? undefined
      : await createClockImageRenderer().catch((error: unknown) => {
          logger.warn({ err: error }, 'clock images off');
          return undefined;
        });
  const bot = config.botToken === null ? null : createBotRuntime({ config, services, logger, ...(clockImage === undefined ? {} : { clockImage }) });
  if (bot === null) logger.warn(`${config.foreignLang === 'de' ? 'BOT_TOKEN' : 'BOT_TOKEN_EN'} is not set \u{2014} the Telegram bot is disabled`);
  return { stack: { config, db, bot }, services, logger };
}

// Importing this module (tests) starts nothing; running it does.
if (import.meta.main) await main();
