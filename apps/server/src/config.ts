import { createHash } from 'node:crypto';
import { DEFAULT_TIMEZONE, isValidTimeZone } from '@words/core';

export type NodeEnv = 'development' | 'production' | 'test';
export type BotMode = 'polling' | 'webhook';
export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';

/**
 * The product owns two paths of its domain and nothing else: the API under `/api` and the web app under `/web/`.
 * Telegram's webhook is therefore part of `/api`: whatever routes the domain forwards `/api` to this server.
 */
export const WEBHOOK_PATH = '/api/tg/webhook';
/** Where the web app lives, with both slashes. Must equal `base` in apps/web/vite.config.ts. */
export const WEB_BASE_PATH = '/web/';

/**
 * The tenants of one process: the same product for another foreign language, on the same domain and the same build.
 * Each has its own bot, its own database file and its own pair of paths inside the two the product owns:
 * German at `/web/` and `/api`, English at `/web/en/` and `/api/en` (the HTTP server strips the prefix, http/app.ts).
 */
export type Tenant = 'de' | 'en';
/** Path segment of the English tenant under `/web/` and `/api/`. */
export const EN_PREFIX = '/en';

export interface AppConfig {
  nodeEnv: NodeEnv;
  host: string;
  port: number;
  /** SQLite file path, or ':memory:'. Relative paths resolve against the process working directory. */
  databasePath: string;
  /** null = bot disabled. */
  botToken: string | null;
  /** Origin of the domain, without a trailing slash, e.g. "https://words.example.com". The web app is at `${publicUrl}${WEB_BASE_PATH}`. */
  publicUrl: string;
  /** true when publicUrl is https and not a loopback host: Mini App buttons, menu button and URL buttons are allowed. */
  publicUrlIsHttps: boolean;
  /** Resolved update source. Meaningful only when botToken is set. */
  botMode: BotMode;
  /** true when BOT_MODE was given as `polling` or `webhook`; false for `auto` / unset. Polling takes over a foreign webhook only when asked explicitly (9.1). */
  botModeExplicit: boolean;
  /** `${publicUrl}${WEBHOOK_PATH}` */
  webhookUrl: string;
  /** Secret for the X-Telegram-Bot-Api-Secret-Token header; null iff botToken is null. */
  webhookSecret: string | null;
  /** true only outside production, on a loopback HOST, without a public https PUBLIC_URL, and only when DEV_AUTH is set. */
  devAuth: boolean;
  devUserId: number;
  /** Time zone given to newly created users. */
  defaultTimezone: string;
  logLevel: LogLevel;
  /** Directory with the built web app; null = use the default location (decided by main.ts). */
  webDist: string | null;
  trustProxy: boolean;
  /** The foreign language of the cards of this tenant: 'de' or 'en'. New users get it as users.foreign_lang. */
  foreignLang: Tenant;
  /** Grammar modules, word packs and the clock pictures exist only in the German tenant. */
  grammar: boolean;
  /** Public path of this tenant's web app, with both slashes: '/web/' or '/web/en/'. Mini App and login links use it. */
  webBasePath: string;
}

export class ConfigError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`Invalid configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

const TRUE_VALUES = new Set(['1', 'true', 'yes', 'on']);
const FALSE_VALUES = new Set(['0', 'false', 'no', 'off']);
const LOG_LEVELS: readonly LogLevel[] = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '0.0.0.0']);
/** Listen addresses under which the development login may exist: nothing outside this machine can reach them. */
const DEV_AUTH_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/** Parses and validates the environment. Collects every problem and throws one ConfigError. Pure: no I/O. */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): AppConfig {
  const problems: string[] = [];
  const read = (name: string): string | undefined => {
    const value = env[name]?.trim();
    return value === undefined || value === '' ? undefined : value;
  };
  const readBool = (name: string, fallback: boolean): boolean => {
    const value = read(name)?.toLowerCase();
    if (value === undefined) return fallback;
    if (TRUE_VALUES.has(value)) return true;
    if (FALSE_VALUES.has(value)) return false;
    problems.push(`${name} must be one of 1/0/true/false/yes/no/on/off`);
    return fallback;
  };
  const readInt = (name: string, fallback: number, min: number, max: number): number => {
    const value = read(name);
    if (value === undefined) return fallback;
    const n = Number(value);
    if (!Number.isInteger(n) || n < min || n > max) {
      problems.push(`${name} must be an integer between ${min} and ${max}`);
      return fallback;
    }
    return n;
  };

  const rawEnv = read('NODE_ENV') ?? 'development';
  let nodeEnv: NodeEnv = 'development';
  if (rawEnv === 'development' || rawEnv === 'production' || rawEnv === 'test') nodeEnv = rawEnv;
  else problems.push('NODE_ENV must be development, production or test');
  const production = nodeEnv === 'production';

  const port = readInt('PORT', 3000, 1, 65535);
  const host = read('HOST') ?? (production ? '0.0.0.0' : '127.0.0.1');
  const databasePath = read('DATABASE_PATH') ?? './data/words.db';

  const botToken = read('BOT_TOKEN') ?? null;
  if (botToken !== null && !/^\d+:[A-Za-z0-9_-]{30,}$/.test(botToken)) {
    problems.push('BOT_TOKEN does not look like a Telegram bot token (expected "<digits>:<35 characters>")');
  }

  let publicUrl = production ? `http://localhost:${port}` : 'http://localhost:5173';
  let publicUrlIsHttps = false;
  const rawUrl = read('PUBLIC_URL');
  if (rawUrl !== undefined) {
    let parsed: URL | null = null;
    try {
      parsed = new URL(rawUrl);
    } catch {
      problems.push('PUBLIC_URL must be an absolute URL such as https://words.example.com');
    }
    if (parsed) {
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') problems.push('PUBLIC_URL must start with http:// or https://');
      else if (parsed.pathname !== '/' || parsed.search !== '' || parsed.hash !== '') problems.push('PUBLIC_URL must not contain a path, query or fragment');
      else {
        publicUrl = parsed.origin;
        publicUrlIsHttps = parsed.protocol === 'https:' && !LOOPBACK_HOSTS.has(parsed.hostname);
      }
    }
  }

  const rawMode = (read('BOT_MODE') ?? 'auto').toLowerCase();
  let botMode: BotMode = 'polling';
  if (rawMode === 'auto') botMode = production && publicUrlIsHttps ? 'webhook' : 'polling';
  else if (rawMode === 'polling' || rawMode === 'webhook') botMode = rawMode;
  else problems.push('BOT_MODE must be auto, polling or webhook');
  if (botToken !== null && botMode === 'webhook' && !publicUrlIsHttps) {
    problems.push('BOT_MODE=webhook requires PUBLIC_URL to be a public https:// URL');
  }

  let webhookSecret: string | null = null;
  if (botToken !== null) {
    const explicit = read('WEBHOOK_SECRET');
    if (explicit !== undefined && !/^[A-Za-z0-9_-]{1,256}$/.test(explicit)) {
      problems.push('WEBHOOK_SECRET may contain only A-Z, a-z, 0-9, _ and - (1-256 characters)');
    }
    webhookSecret = explicit ?? createHash('sha256').update(`words-learn:webhook:${botToken}`).digest('hex');
  }

  // The development login fails closed: any sign that the server is reachable from outside refuses to start.
  const devAuthRequested = readBool('DEV_AUTH', false);
  if (devAuthRequested && production) problems.push('DEV_AUTH must not be enabled when NODE_ENV=production');
  if (devAuthRequested && !production && publicUrlIsHttps) {
    problems.push('DEV_AUTH must not be combined with a public https PUBLIC_URL (remove DEV_AUTH before starting a tunnel)');
  }
  if (devAuthRequested && !production && !DEV_AUTH_HOSTS.has(host)) {
    problems.push('DEV_AUTH requires HOST to be a loopback address (127.0.0.1, ::1 or localhost)');
  }
  const devUserId = readInt('DEV_USER_ID', 1, 1, Number.MAX_SAFE_INTEGER);

  const defaultTimezone = read('DEFAULT_TIMEZONE') ?? DEFAULT_TIMEZONE;
  if (!isValidTimeZone(defaultTimezone)) problems.push('DEFAULT_TIMEZONE must be an IANA time zone such as Europe/Kyiv');

  const rawLevel = (read('LOG_LEVEL') ?? (nodeEnv === 'test' ? 'silent' : 'info')).toLowerCase();
  let logLevel: LogLevel = 'info';
  if ((LOG_LEVELS as readonly string[]).includes(rawLevel)) logLevel = rawLevel as LogLevel;
  else problems.push(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}`);

  const trustProxy = readBool('TRUST_PROXY', production);
  const webDist = read('WEB_DIST') ?? null;

  if (problems.length > 0) throw new ConfigError(problems);

  return {
    nodeEnv,
    host,
    port,
    databasePath,
    botToken,
    publicUrl,
    publicUrlIsHttps,
    botMode,
    botModeExplicit: rawMode === 'polling' || rawMode === 'webhook',
    webhookUrl: `${publicUrl}${WEBHOOK_PATH}`,
    webhookSecret,
    devAuth: devAuthRequested && !production,
    devUserId,
    defaultTimezone,
    logLevel,
    webDist,
    trustProxy,
    foreignLang: 'de',
    grammar: true,
    webBasePath: WEB_BASE_PATH,
  };
}

/**
 * The English tenant, derived from the German one (`loadConfig`): the same server, domain, mode and login rules, its
 * own bot (`BOT_TOKEN_EN`), database (`DATABASE_PATH_EN`, default `words-en.db` next to `DATABASE_PATH`) and paths.
 * Always present: without `BOT_TOKEN_EN` its bot is off and the web app under `/web/en/` still answers.
 */
export function loadEnglishConfig(env: Readonly<Record<string, string | undefined>>, de: AppConfig): AppConfig {
  const problems: string[] = [];
  const read = (name: string): string | undefined => {
    const value = env[name]?.trim();
    return value === undefined || value === '' ? undefined : value;
  };

  const botToken = read('BOT_TOKEN_EN') ?? null;
  if (botToken !== null && !/^\d+:[A-Za-z0-9_-]{30,}$/.test(botToken)) {
    problems.push('BOT_TOKEN_EN does not look like a Telegram bot token (expected "<digits>:<35 characters>")');
  }
  if (botToken !== null && botToken === de.botToken) problems.push('BOT_TOKEN_EN must be the token of another bot than BOT_TOKEN');
  if (botToken !== null && de.botMode === 'webhook' && !de.publicUrlIsHttps) {
    problems.push('BOT_MODE=webhook requires PUBLIC_URL to be a public https:// URL');
  }

  let webhookSecret: string | null = null;
  if (botToken !== null) {
    const explicit = read('WEBHOOK_SECRET_EN');
    if (explicit !== undefined && !/^[A-Za-z0-9_-]{1,256}$/.test(explicit)) {
      problems.push('WEBHOOK_SECRET_EN may contain only A-Z, a-z, 0-9, _ and - (1-256 characters)');
    }
    webhookSecret = explicit ?? createHash('sha256').update(`words-learn:webhook:${botToken}`).digest('hex');
  }

  const databasePath =
    read('DATABASE_PATH_EN') ??
    (de.databasePath === ':memory:' ? ':memory:' : de.databasePath.replace(/(\.db)?$/u, (ext) => `-en${ext || ''}`));
  if (databasePath === de.databasePath && databasePath !== ':memory:') problems.push('DATABASE_PATH_EN must differ from DATABASE_PATH');

  if (problems.length > 0) throw new ConfigError(problems);

  return {
    ...de,
    databasePath,
    botToken,
    webhookUrl: `${de.publicUrl}/api${EN_PREFIX}/tg/webhook`,
    webhookSecret,
    foreignLang: 'en',
    grammar: false,
    webBasePath: `${WEB_BASE_PATH}${EN_PREFIX.slice(1)}/`,
  };
}
