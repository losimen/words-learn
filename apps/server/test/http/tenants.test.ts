// The English tenant: its configuration, the path dispatch of the shared HTTP server and the separation of the data.
// The dispatch lives in the server (not in Fastify's router), so these tests listen and talk real HTTP.
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigError, loadConfig, loadEnglishConfig } from '../../src/config';
import { buildApp, mountTarget } from '../../src/http/app';
import { createHarness, type Harness } from '../helpers/harness';

const T = '123456:TEST_TOKEN_abcdefghijklmnopqrstuvwxyz';
const T_EN = '654321:TEST_TOKEN_EN_abcdefghijklmnopqrstuvwxyz';

describe('loadEnglishConfig', () => {
  it('derives the English tenant from the German one', () => {
    const env = { NODE_ENV: 'production', PUBLIC_URL: 'https://words.example.com', BOT_TOKEN: T, BOT_TOKEN_EN: T_EN, DATABASE_PATH: '/data/words.db' };
    const de = loadConfig(env);
    const en = loadEnglishConfig(env, de);
    expect(de).toMatchObject({ foreignLang: 'de', grammar: true, webBasePath: '/web/', webhookUrl: 'https://words.example.com/api/tg/webhook' });
    expect(en).toMatchObject({
      foreignLang: 'en',
      grammar: false,
      webBasePath: '/web/en/',
      botToken: T_EN,
      botMode: 'webhook',
      databasePath: '/data/words-en.db',
      webhookUrl: 'https://words.example.com/api/en/tg/webhook',
      publicUrl: 'https://words.example.com',
      port: de.port,
    });
    expect(en.webhookSecret).not.toBe(de.webhookSecret);
    expect(en.webhookSecret).toMatch(/^[0-9a-f]{64}$/);
  });

  it('has no bot without BOT_TOKEN_EN, and takes DATABASE_PATH_EN and WEBHOOK_SECRET_EN', () => {
    const de = loadConfig({});
    expect(loadEnglishConfig({}, de)).toMatchObject({ botToken: null, webhookSecret: null, databasePath: './data/words-en.db' });
    const env = { BOT_TOKEN_EN: T_EN, DATABASE_PATH_EN: '/x/en.db', WEBHOOK_SECRET_EN: 'abc' };
    expect(loadEnglishConfig(env, loadConfig(env))).toMatchObject({ databasePath: '/x/en.db', webhookSecret: 'abc' });
    expect(loadEnglishConfig({}, loadConfig({ DATABASE_PATH: ':memory:' })).databasePath).toBe(':memory:');
  });

  it('refuses a malformed token, the German token and the German database', () => {
    const problems = (env: Record<string, string>): readonly string[] => {
      try {
        loadEnglishConfig(env, loadConfig(env));
      } catch (error) {
        if (error instanceof ConfigError) return error.problems;
        throw error;
      }
      return [];
    };
    expect(problems({ BOT_TOKEN_EN: 'nope' })).toEqual([expect.stringContaining('BOT_TOKEN_EN does not look like')]);
    expect(problems({ BOT_TOKEN: T, BOT_TOKEN_EN: T })).toEqual([expect.stringContaining('another bot')]);
    expect(problems({ DATABASE_PATH: '/d/a.db', DATABASE_PATH_EN: '/d/a.db' })).toEqual([expect.stringContaining('must differ')]);
    expect(problems({ BOT_TOKEN_EN: T_EN, WEBHOOK_SECRET_EN: 'a b' })).toEqual([expect.stringContaining('WEBHOOK_SECRET_EN')]);
  });
});

describe('mountTarget', () => {
  it.each([
    ['/api/en/me', { kind: 'route', url: '/api/me' }],
    ['/api/en/cards?limit=5', { kind: 'route', url: '/api/cards?limit=5' }],
    ['/api/en/tg/webhook', { kind: 'route', url: '/api/tg/webhook' }],
    ['/api/en', { kind: 'route', url: '/api' }],
    ['/web/en/', { kind: 'route', url: '/web/' }],
    ['/web/en/login', { kind: 'route', url: '/web/login' }],
    ['/web/en', { kind: 'redirect', location: '/web/en/' }],
    ['/web/en?x=1', { kind: 'redirect', location: '/web/en/?x=1' }],
    ['/api/english', null],
    ['/web/english/', null],
    ['/api/me', null],
    ['/web/', null],
    ['/web/assets/app.js', null],
    ['/en/web/', null],
  ])('%s', (url, expected) => {
    expect(mountTarget(url, '/en')).toStrictEqual(expected);
  });
});

interface Reply {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

describe('one server, two tenants', () => {
  let de: Harness;
  let en: Harness;
  let apps: FastifyInstance[] = [];
  let port = 0;

  afterEach(async () => {
    for (const app of apps) await app.close();
    apps = [];
    de.close();
    en.close();
  });

  async function start(): Promise<void> {
    const local = { devAuth: true, publicUrl: 'http://localhost:5173', publicUrlIsHttps: false } as const;
    de = createHarness({ config: local });
    en = createHarness({ config: { ...local, foreignLang: 'en', grammar: false, webBasePath: '/web/en/' } });
    const enApp = await buildApp({ config: en.config, services: en.services, bot: null, webDist: null });
    await enApp.ready();
    const deApp = await buildApp({ config: de.config, services: de.services, bot: null, webDist: null, mounts: [{ prefix: '/en', app: enApp }] });
    apps = [deApp, enApp];
    await deApp.listen({ host: '127.0.0.1', port: 0 });
    port = (deApp.server.address() as AddressInfo).port;
  }

  function call(method: string, path: string, body?: unknown, token?: string): Promise<Reply> {
    return new Promise((resolve, reject) => {
      const payload = body === undefined ? undefined : JSON.stringify(body);
      const req = httpRequest(
        {
          host: '127.0.0.1',
          port,
          method,
          path,
          headers: {
            host: 'localhost',
            ...(payload === undefined ? {} : { 'content-type': 'application/json' }),
            ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
          },
        },
        (res) => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => (data += chunk));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: data }));
        },
      );
      req.on('error', reject);
      req.end(payload);
    });
  }

  async function login(prefix: string): Promise<string> {
    const res = await call('POST', `${prefix}/auth/dev`, {});
    expect(res.status).toBe(200);
    return (JSON.parse(res.body) as { token: string }).token;
  }

  it('routes /api/en to the English tenant with its own users, cards and language', async () => {
    await start();
    const tokenDe = await login('/api');
    const tokenEn = await login('/api/en');

    const added = await call('POST', '/api/en/cards', { text: 'scowled - нахмурився\nhurriedly - квапливо' }, tokenEn);
    expect(added.status).toBe(200);
    expect(JSON.parse(added.body)).toMatchObject({ added: [{ foreign: 'scowled', native: 'нахмурився' }, { foreign: 'hurriedly', native: 'квапливо' }] });

    const meEn = JSON.parse((await call('GET', '/api/en/me', undefined, tokenEn)).body) as { user: { foreignLang: string } };
    expect(meEn.user.foreignLang).toBe('en');
    const meDe = JSON.parse((await call('GET', '/api/me', undefined, tokenDe)).body) as { user: { foreignLang: string } };
    expect(meDe.user.foreignLang).toBe('de');

    expect(JSON.parse((await call('GET', '/api/en/cards', undefined, tokenEn)).body)).toMatchObject({ total: 2 });
    expect(JSON.parse((await call('GET', '/api/cards', undefined, tokenDe)).body)).toMatchObject({ total: 0 });
    // A session of one tenant means nothing to the other. (The harness tokens are a counter per database: the second
    // German login has a token the English database never issued.)
    const secondDe = await login('/api');
    expect(secondDe).not.toBe(tokenEn);
    expect((await call('GET', '/api/me', undefined, secondDe)).status).toBe(200);
    expect((await call('GET', '/api/en/me', undefined, secondDe)).status).toBe(401);
  });

  it('has no grammar modules in English, redirects the bare /web/en and leaves other paths alone', async () => {
    await start();
    const tokenEn = await login('/api/en');
    expect((await call('GET', '/api/en/modules', undefined, tokenEn)).status).toBe(404);
    const tokenDe = await login('/api');
    expect((await call('GET', '/api/modules', undefined, tokenDe)).status).toBe(200);

    const bare = await call('GET', '/web/en?from=bot');
    expect(bare.status).toBe(302);
    expect(bare.headers.location).toBe('/web/en/?from=bot');
    expect((await call('GET', '/api/en/health')).body).toBe('{"ok":true}');
    expect((await call('GET', '/api/english/health')).status).toBe(404);
  });
});
