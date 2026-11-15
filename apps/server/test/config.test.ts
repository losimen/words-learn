import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config';
import type { AppConfig } from '../src/config';

// The configuration table of spec 12.2: one row = one test, in the order and with the numbers of the document.

const T = '123456:TEST_TOKEN_abcdefghijklmnopqrstuvwxyz';

type Env = Readonly<Record<string, string | undefined>>;

/** The environment is valid and the resolved config has these fields. */
interface ValidCase {
  env: Env;
  config: Partial<AppConfig>;
}

/** loadConfig throws a ConfigError: `includes` is a fragment of one of its problems, `count` the exact number of problems. */
interface InvalidCase {
  env: Env;
  error: { includes?: string; count?: number };
}

type Case = ValidCase | InvalidCase;

interface Row {
  n: number;
  title: string;
  cases: readonly Case[];
}

const ROWS: readonly Row[] = [
  {
    n: 1,
    title: 'an empty environment gives the development defaults',
    cases: [
      {
        env: {},
        config: {
          nodeEnv: 'development',
          host: '127.0.0.1',
          port: 3000,
          databasePath: './data/words.db',
          botToken: null,
          publicUrl: 'http://localhost:5173',
          publicUrlIsHttps: false,
          botMode: 'polling',
          botModeExplicit: false,
          webhookSecret: null,
          devAuth: false,
          devUserId: 1,
          defaultTimezone: 'Europe/Kyiv',
          logLevel: 'info',
          webDist: null,
          trustProxy: false,
        },
      },
    ],
  },
  {
    n: 2,
    title: 'production defaults',
    cases: [
      {
        env: { NODE_ENV: 'production' },
        config: { host: '0.0.0.0', publicUrl: 'http://localhost:3000', trustProxy: true, botMode: 'polling' },
      },
    ],
  },
  {
    n: 3,
    title: 'the production default of PUBLIC_URL follows PORT',
    cases: [{ env: { NODE_ENV: 'production', PORT: '8080' }, config: { publicUrl: 'http://localhost:8080' } }],
  },
  {
    n: 4,
    title: 'production with a token and a public https URL resolves to webhook mode',
    cases: [
      {
        env: { NODE_ENV: 'production', BOT_TOKEN: T, PUBLIC_URL: 'https://words.example.com/' },
        config: {
          publicUrl: 'https://words.example.com',
          publicUrlIsHttps: true,
          botMode: 'webhook',
          webhookUrl: 'https://words.example.com/api/tg/webhook',
          webhookSecret: '05a5e825279958309dacc38a54204bc73c760b9d4dd0c77d4c8d2d50bb2a93b1',
        },
      },
    ],
  },
  {
    n: 5,
    title: 'development with a public https URL (a tunnel) keeps polling',
    cases: [
      {
        env: { BOT_TOKEN: T, PUBLIC_URL: 'https://x.trycloudflare.com' },
        config: { botMode: 'polling', publicUrlIsHttps: true },
      },
    ],
  },
  {
    n: 6,
    title: 'an explicit webhook mode with a token needs a public https URL',
    cases: [
      {
        env: { BOT_TOKEN: T, BOT_MODE: 'webhook' },
        error: { includes: 'BOT_MODE=webhook requires PUBLIC_URL to be a public https:// URL' },
      },
    ],
  },
  {
    n: 7,
    title: 'an explicit webhook mode without a token is not an error',
    cases: [{ env: { BOT_MODE: 'webhook' }, config: { botToken: null } }],
  },
  {
    n: 8,
    title: 'https on localhost is not a public https URL',
    cases: [{ env: { PUBLIC_URL: 'https://localhost:5173' }, config: { publicUrlIsHttps: false } }],
  },
  {
    n: 9,
    title: 'PUBLIC_URL with a path is rejected',
    cases: [
      {
        env: { PUBLIC_URL: 'https://a.example/path' },
        error: { includes: 'PUBLIC_URL must not contain a path, query or fragment' },
      },
    ],
  },
  {
    n: 10,
    title: 'PUBLIC_URL with a scheme other than http(s) is rejected',
    cases: [{ env: { PUBLIC_URL: 'ftp://a.example' }, error: { includes: 'PUBLIC_URL must start with http:// or https://' } }],
  },
  {
    n: 11,
    title: 'PUBLIC_URL that is not a URL is rejected',
    cases: [{ env: { PUBLIC_URL: 'not a url' }, error: { includes: 'PUBLIC_URL must be an absolute URL' } }],
  },
  {
    n: 12,
    title: 'DEV_AUTH=1 enables the development login',
    cases: [{ env: { DEV_AUTH: '1' }, config: { devAuth: true } }],
  },
  {
    n: 13,
    title: 'DEV_AUTH is refused in production',
    cases: [
      {
        env: { DEV_AUTH: '1', NODE_ENV: 'production' },
        error: { includes: 'DEV_AUTH must not be enabled when NODE_ENV=production' },
      },
    ],
  },
  {
    n: 14,
    title: 'DEV_AUTH must be a boolean',
    cases: [{ env: { DEV_AUTH: 'maybe' }, error: { includes: 'DEV_AUTH must be one of 1/0/true/false/yes/no/on/off' } }],
  },
  {
    n: 15,
    title: 'a malformed BOT_TOKEN is rejected',
    cases: [{ env: { BOT_TOKEN: 'abc' }, error: { includes: 'BOT_TOKEN does not look like a Telegram bot token' } }],
  },
  {
    n: 16,
    title: 'a blank BOT_TOKEN counts as unset',
    cases: [{ env: { BOT_TOKEN: '   ' }, config: { botToken: null } }],
  },
  {
    n: 17,
    title: 'PORT must be an integer between 1 and 65535',
    cases: [
      { env: { PORT: '0' }, error: { includes: 'PORT must be an integer between 1 and 65535' } },
      { env: { PORT: 'abc' }, error: { includes: 'PORT must be an integer between 1 and 65535' } },
      { env: { PORT: '70000' }, error: { includes: 'PORT must be an integer between 1 and 65535' } },
    ],
  },
  {
    n: 18,
    title: 'WEBHOOK_SECRET is validated and, when valid, used as given',
    cases: [
      { env: { BOT_TOKEN: T, WEBHOOK_SECRET: 'bad!char' }, error: { includes: 'WEBHOOK_SECRET may contain only' } },
      { env: { BOT_TOKEN: T, WEBHOOK_SECRET: 'my_secret-1' }, config: { webhookSecret: 'my_secret-1' } },
    ],
  },
  {
    n: 19,
    title: 'DEFAULT_TIMEZONE must be an IANA zone',
    cases: [{ env: { DEFAULT_TIMEZONE: 'Mars/Olympus' }, error: { includes: 'DEFAULT_TIMEZONE must be an IANA time zone' } }],
  },
  {
    n: 20,
    title: 'tests are silent by default',
    cases: [{ env: { NODE_ENV: 'test' }, config: { logLevel: 'silent' } }],
  },
  {
    n: 21,
    title: 'an unknown NODE_ENV is rejected',
    cases: [{ env: { NODE_ENV: 'staging' }, error: { includes: 'NODE_ENV must be development, production or test' } }],
  },
  {
    n: 22,
    title: 'every problem is collected into one ConfigError',
    cases: [{ env: { BOT_TOKEN: 'abc', PORT: 'abc', DEV_AUTH: 'maybe' }, error: { count: 3 } }],
  },
  {
    n: 23,
    title: 'WEB_DIST and an explicit TRUST_PROXY are taken as given',
    cases: [
      {
        env: { WEB_DIST: '/srv/web', TRUST_PROXY: '0', NODE_ENV: 'production' },
        config: { webDist: '/srv/web', trustProxy: false },
      },
    ],
  },
  {
    n: 24,
    title: 'botModeExplicit is true only for an explicitly chosen mode',
    cases: [
      { env: { BOT_TOKEN: T, BOT_MODE: 'polling' }, config: { botMode: 'polling', botModeExplicit: true } },
      { env: { BOT_TOKEN: T, BOT_MODE: 'auto' }, config: { botModeExplicit: false } },
      { env: { BOT_TOKEN: T }, config: { botModeExplicit: false } },
    ],
  },
  {
    n: 25,
    title: 'DEV_AUTH is refused together with a public https PUBLIC_URL',
    cases: [
      {
        env: { DEV_AUTH: '1', PUBLIC_URL: 'https://x.trycloudflare.com' },
        error: { includes: 'DEV_AUTH must not be combined with a public https PUBLIC_URL' },
      },
    ],
  },
  {
    n: 26,
    title: 'DEV_AUTH is refused on a non-loopback HOST',
    cases: [
      { env: { DEV_AUTH: '1', HOST: '0.0.0.0' }, error: { includes: 'DEV_AUTH requires HOST to be a loopback address' } },
    ],
  },
  {
    n: 27,
    title: 'DEV_AUTH works on every loopback HOST',
    cases: [
      { env: { DEV_AUTH: '1', HOST: 'localhost' }, config: { devAuth: true } },
      { env: { DEV_AUTH: '1', HOST: '::1' }, config: { devAuth: true } },
    ],
  },
  {
    n: 28,
    title: 'DEV_AUTH in production reports only the production problem',
    cases: [
      {
        env: { DEV_AUTH: '1', NODE_ENV: 'production' },
        error: { count: 1, includes: 'DEV_AUTH must not be enabled when NODE_ENV=production' },
      },
    ],
  },
];

/** Runs loadConfig and returns what it threw (failing the test when it did not throw a ConfigError). */
function configErrorOf(env: Env): ConfigError {
  let thrown: unknown;
  try {
    loadConfig(env);
  } catch (error) {
    thrown = error;
  }
  expect(thrown, `loadConfig(${JSON.stringify(env)}) must throw`).toBeInstanceOf(ConfigError);
  return thrown as ConfigError;
}

function check(testCase: Case): void {
  const label = JSON.stringify(testCase.env);
  if ('config' in testCase) {
    expect(loadConfig(testCase.env), label).toMatchObject(testCase.config);
    return;
  }
  const error = configErrorOf(testCase.env);
  const { includes, count } = testCase.error;
  expect(error.name, label).toBe('ConfigError');
  expect(error.problems.length, label).toBeGreaterThan(0);
  if (includes !== undefined) {
    expect(error.problems.some((problem) => problem.includes(includes)), `${label}: ${error.problems.join(' | ')}`).toBe(true);
    // The message lists every problem, so one failed start shows everything that has to be fixed.
    expect(error.message, label).toContain(includes);
  }
  if (count !== undefined) expect(error.problems, label).toHaveLength(count);
}

describe('loadConfig (spec 12.2)', () => {
  // One test per table row; a row that names several environments checks each of them.
  it.each(ROWS)('#$n $title', ({ cases }) => {
    expect(cases.length).toBeGreaterThan(0);
    for (const testCase of cases) check(testCase);
  });
});
