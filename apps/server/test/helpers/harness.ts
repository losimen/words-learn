// Test harness shared by the SERVICES, API and BOT tests (read-only for API and BOT): the real services on an
// in-memory database, with a fake clock and deterministic randomness.
import { createHmac } from 'node:crypto';
import type { CardDto, UserDto } from '@words/core';
import type { AppConfig } from '../../src/config';
import type { Db, Services } from '../../src/contracts';
import { openDatabase } from '../../src/db/database';
import { createServices } from '../../src/services';

export const TEST_NOW = 1_700_000_000_000; // 2023-11-14T22:13:20Z = 2023-11-15 in Europe/Kyiv
export const TEST_BOT_TOKEN = '123456:TEST_TOKEN_abcdefghijklmnopqrstuvwxyz';
export const TEST_PUBLIC_URL = 'https://words.test';

export interface Harness {
  db: Db;
  config: AppConfig;
  services: Services;
  clock: { now(): number; set(ms: number): void; advance(ms: number): void };
  /** Values returned by the next rng() calls, in order; rng() returns 0 when the queue is empty. */
  rng: { push(...values: number[]): void };
  close(): void;
}

const TOKEN_LENGTH = 43;

/**
 * In-memory database with all migrations, fake clock starting at TEST_NOW (or `now`), deterministic ids:
 * randomId() -> 'q000000001', 'q000000002', …; randomToken() -> 'token-000001-' right-padded with 'x' to 43 characters, then 'token-000002-…', ….
 * Default config: nodeEnv 'test', botToken TEST_BOT_TOKEN, publicUrl TEST_PUBLIC_URL (publicUrlIsHttps true),
 * botMode 'polling', botModeExplicit false, webhookUrl 'https://words.test/api/tg/webhook', webhookSecret 'test-secret', devAuth false,
 * devUserId 1, defaultTimezone 'Europe/Kyiv',
 * logLevel 'silent', webDist null, trustProxy false, host '127.0.0.1', port 0, databasePath ':memory:'.
 */
export function createHarness(overrides?: { config?: Partial<AppConfig>; now?: number; pluralRequired?: boolean }): Harness {
  const config: AppConfig = {
    nodeEnv: 'test',
    host: '127.0.0.1',
    port: 0,
    databasePath: ':memory:',
    botToken: TEST_BOT_TOKEN,
    publicUrl: TEST_PUBLIC_URL,
    publicUrlIsHttps: true,
    botMode: 'polling',
    botModeExplicit: false,
    webhookUrl: `${TEST_PUBLIC_URL}/api/tg/webhook`,
    webhookSecret: 'test-secret',
    devAuth: false,
    devUserId: 1,
    defaultTimezone: 'Europe/Kyiv',
    logLevel: 'silent',
    webDist: null,
    trustProxy: false,
    foreignLang: 'de',
    grammar: true,
    webBasePath: '/web/',
    ...overrides?.config,
  };

  let now = overrides?.now ?? TEST_NOW;
  const clock = {
    now: () => now,
    set: (ms: number) => {
      now = ms;
    },
    advance: (ms: number) => {
      now += ms;
    },
  };

  const queued: number[] = [];
  let ids = 0;
  let tokens = 0;

  const db = openDatabase(config.databasePath);
  const services = createServices({
    db,
    config,
    clock,
    rng: () => queued.shift() ?? 0,
    randomToken: () => `token-${String(++tokens).padStart(6, '0')}-`.padEnd(TOKEN_LENGTH, 'x'),
    randomId: () => `q${String(++ids).padStart(9, '0')}`,
    pluralRequired: overrides?.pluralRequired ?? false,
  });

  return {
    db,
    config,
    services,
    clock,
    rng: { push: (...values) => void queued.push(...values) },
    close: () => void db.close(),
  };
}

/** users.upsertFromTelegram({ id, firstName: 'Тест', username: 'tester' }); default id 7. */
export function seedUser(h: Harness, id = 7): UserDto {
  return h.services.users.upsertFromTelegram({ id, firstName: 'Тест', username: 'tester' });
}

/** cards.add(userId, { kind: 'text', text: lines.join('\n') }); returns the added cards in input order. */
export function seedCards(h: Harness, userId: number, lines: string[]): CardDto[] {
  return h.services.cards.add(userId, { kind: 'text', text: lines.join('\n') }).added;
}

/** Builds a correctly signed initData string (8.1) from the given fields; `hash` is appended. */
export function signInitData(fields: Record<string, string>, botToken: string = TEST_BOT_TOKEN): string {
  const dataCheckString = Object.entries(fields)
    .filter(([key]) => key !== 'hash')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  const params = new URLSearchParams(Object.entries(fields).filter(([key]) => key !== 'hash'));
  params.append('hash', hash);
  return params.toString();
}
