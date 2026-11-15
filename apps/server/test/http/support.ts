// Helpers of the HTTP tests (not a test file itself): the real buildApp on the shared harness, driven with app.inject().
import {
  AcceptResultSchema,
  AddCardsResultSchema,
  AnswerResultSchema,
  AuthResultSchema,
  CardPageSchema,
  CardResponseSchema,
  ConfigResponseSchema,
  ErrorResponseSchema,
  GrammarAnswerResultSchema,
  GrammarRoundStateSchema,
  GrammarStopResultSchema,
  GrammarTopicDetailSchema,
  GrammarTopicsResponseSchema,
  HealthResponseSchema,
  ModuleWordsAddResultSchema,
  ModuleWordsResponseSchema,
  LastAddResponseSchema,
  MeResponseSchema,
  SettingsResponseSchema,
  StatsSchema,
  StopResultSchema,
  TrainingStateSchema,
  UndoAddResultSchema,
  type CardDto,
  type ErrorCode,
  type ErrorResponse,
  type Question,
  type TrainingState,
} from '@words/core';
import type { FastifyBaseLogger, FastifyInstance, InjectOptions } from 'fastify';
import { expect } from 'vitest';
import { z, type ZodType } from 'zod';
import type { AppConfig, BotMode } from '../../src/config';
import type { BotRuntime, Services } from '../../src/contracts';
import { buildApp } from '../../src/http/app';
import { createHarness, seedUser, type Harness } from '../helpers/harness';

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** What app.inject() resolves with. */
export type Res = Awaited<ReturnType<FastifyInstance['inject']>>;

export interface TestApp {
  h: Harness;
  app: FastifyInstance;
  /** Closes the app and the harness database. */
  close(): Promise<void>;
}

export interface TestAppOptions {
  config?: Partial<AppConfig>;
  /** default: null (bot disabled) */
  bot?: BotRuntime | null;
  /** default: null (no static files) */
  webDist?: string | null;
  logger?: FastifyBaseLogger;
  /** Replaces services of the harness, e.g. with one that throws. */
  services?: (services: Services) => Services;
  /** Build on an existing harness (a "restart" of the HTTP layer on the same database). */
  harness?: Harness;
}

/**
 * The success body of every endpoint of 7.3 (the first match wins: `/api/cards/last-add` stands before `/api/cards/:id`).
 * 204 routes have no entry: they must not send a body.
 */
const SUCCESS_SCHEMAS: Array<[method: string, path: RegExp, schema: ZodType]> = [
  ['GET', /^\/api\/health$/, HealthResponseSchema],
  ['GET', /^\/api\/config$/, ConfigResponseSchema],
  ['POST', /^\/api\/auth\/(telegram|link|dev)$/, AuthResultSchema],
  ['GET', /^\/api\/me$/, MeResponseSchema],
  ['PATCH', /^\/api\/settings$/, SettingsResponseSchema],
  ['GET', /^\/api\/cards$/, CardPageSchema],
  ['POST', /^\/api\/cards$/, AddCardsResultSchema],
  ['GET', /^\/api\/cards\/last-add$/, LastAddResponseSchema],
  ['POST', /^\/api\/cards\/undo$/, UndoAddResultSchema],
  ['GET', /^\/api\/cards\/[^/]+$/, CardResponseSchema],
  ['PATCH', /^\/api\/cards\/[^/]+$/, CardResponseSchema],
  ['GET', /^\/api\/training$/, TrainingStateSchema],
  ['POST', /^\/api\/training\/start$/, TrainingStateSchema],
  ['POST', /^\/api\/training\/(answer|reveal)$/, AnswerResultSchema],
  ['POST', /^\/api\/training\/accept$/, AcceptResultSchema],
  ['POST', /^\/api\/training\/stop$/, StopResultSchema],
  // the state before the topic pattern: "state" is not a topic
  ['GET', /^\/api\/modules$/, GrammarTopicsResponseSchema],
  ['GET', /^\/api\/modules\/state$/, GrammarRoundStateSchema],
  ['GET', /^\/api\/modules\/[^/]+$/, GrammarTopicDetailSchema],
  ['POST', /^\/api\/modules\/start$/, GrammarRoundStateSchema],
  ['POST', /^\/api\/modules\/(answer|reveal)$/, GrammarAnswerResultSchema],
  ['POST', /^\/api\/modules\/stop$/, GrammarStopResultSchema],
  ['GET', /^\/api\/modules\/[^/]+\/words$/, ModuleWordsResponseSchema],
  ['POST', /^\/api\/modules\/[^/]+\/words\/add$/, ModuleWordsAddResultSchema],
  ['POST', /^\/api\/modules\/[^/]+\/variant$/, GrammarTopicDetailSchema],
  ['GET', /^\/api\/stats$/, StatsSchema],
  ['POST', /^\/api\/tg\/webhook$/, z.object({ ok: z.literal(true) })],
];

/**
 * Runs on EVERY response of every HTTP test: a 2xx answer of the API is parsed with the schema of its endpoint from
 * @words/core and must not carry a field the schema does not know. That is what keeps the contract honest for the web.
 */
function expectContract(method: string, url: string, res: Res): void {
  const path = url.split('?')[0] ?? '';
  if (res.statusCode < 200 || res.statusCode > 299) return;
  if (!path.startsWith('/api/')) return;
  if (res.statusCode === 204 || method === 'HEAD') {
    expect(res.body, `${method} ${path}`).toBe('');
    return;
  }
  expect(res.statusCode, `${method} ${path}`).toBe(200);
  const schema = SUCCESS_SCHEMAS.find(([m, pattern]) => m === method && pattern.test(path))?.[2];
  if (schema === undefined) throw new Error(`${method} ${path} answered 200, but the tests know no schema for it`);
  const raw: unknown = res.json();
  expect(raw, `${method} ${path}`).toEqual(schema.parse(raw));
}

export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const h = options.harness ?? createHarness(options.config === undefined ? undefined : { config: options.config });
  const app = await buildApp({
    config: h.config,
    services: options.services?.(h.services) ?? h.services,
    bot: options.bot ?? null,
    webDist: options.webDist ?? null,
    ...(options.logger === undefined ? {} : { logger: options.logger }),
  });

  const inject = app.inject.bind(app) as (request: InjectOptions) => Promise<Res>;
  app.inject = (async (request: InjectOptions) => {
    const res = await inject(request);
    expectContract(String(request.method ?? 'GET').toUpperCase(), String(request.url ?? request.path ?? ''), res);
    return res;
  }) as FastifyInstance['inject'];

  return {
    h,
    app,
    async close() {
      await app.close();
      if (h.db.open) h.close();
    },
  };
}

export interface Login {
  userId: number;
  token: string;
  headers: { authorization: string };
}

/** Signs a user in through services.auth — the one-time link of a browser — and returns the bearer header. */
export function login(h: Harness, userId = 7): Login {
  seedUser(h, userId);
  const link = h.services.auth.issueLoginLink(userId);
  const { token } = h.services.auth.loginWithLinkToken(link.token);
  return { userId, token, headers: bearer(token) };
}

export function bearer(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

/**
 * Asserts the status and parses the body with its schema from @words/core. The parsed value must equal the raw body:
 * a response that carries a field the contract does not know fails as well.
 */
export function ok<T>(res: Res, schema: ZodType<T>, status = 200): T {
  expect(res.statusCode, res.body).toBe(status);
  expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
  const raw: unknown = res.json();
  const parsed = schema.parse(raw);
  expect(raw).toEqual(parsed);
  return parsed;
}

/** Asserts a 204 without a body. */
export function noContent(res: Res): void {
  expect(res.statusCode, res.body).toBe(204);
  expect(res.body).toBe('');
}

/** Asserts the status and the error envelope of 7.1; returns the error for further assertions. */
export function fail(res: Res, status: number, code: ErrorCode): ErrorResponse['error'] {
  expect(res.statusCode, res.body).toBe(status);
  expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
  const raw: unknown = res.json();
  const parsed = ErrorResponseSchema.parse(raw);
  expect(raw).toEqual(parsed);
  expect(parsed.error.code).toBe(code);
  return parsed.error;
}

/** The question of an 'asking' state; fails the test when the state is idle. */
export function questionOf(state: TrainingState): Question {
  if (state.status !== 'asking') throw new Error(`expected an asking state, got ${state.status}`);
  return state.question;
}

/** The text that is graded 'correct' for that question: the expected side of its card. */
export function rightAnswer(cards: CardDto[], question: Question): string {
  const card = cards.find((c) => c.id === question.cardId);
  if (card === undefined) throw new Error(`no card ${question.cardId}`);
  return question.direction === 'foreign_to_native' ? card.native : card.foreign;
}

export interface FakeBot extends BotRuntime {
  /** every update handed to acceptWebhookUpdate, in order */
  updates: unknown[];
  /** every header value verifyWebhookSecret was asked about */
  secrets: Array<string | undefined>;
}

/** A BotRuntime that records what the HTTP layer hands to it. The secret is 'test-secret' (the harness config). */
export function fakeBot(options: { mode?: BotMode; username?: () => string | null; ready?: boolean } = {}): FakeBot {
  const updates: unknown[] = [];
  const secrets: Array<string | undefined> = [];
  return {
    mode: options.mode ?? 'webhook',
    username: options.username ?? (() => 'words_test_bot'),
    launch: () => undefined,
    verifyWebhookSecret(header) {
      secrets.push(header);
      return header === 'test-secret';
    },
    acceptWebhookUpdate(update) {
      if (options.ready === false) return false;
      updates.push(update);
      return true;
    },
    stop: async () => true,
    updates,
    secrets,
  };
}
