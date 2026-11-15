import { pino } from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors';
import { signInitData, TEST_BOT_TOKEN, TEST_NOW } from '../helpers/harness';
import { createTestApp, fakeBot, login, type TestApp, type TestAppOptions } from './support';

let t: TestApp;
afterEach(() => t.close());

interface LogLine {
  level: number;
  msg: string;
  reqId?: string;
  method?: string;
  path?: string;
  status?: number;
  ms?: number;
  [key: string]: unknown;
}

const INFO = 30;
const WARN = 40;
const ERROR = 50;

function parseLines(text: string): LogLine[] {
  return text
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as LogLine);
}

interface LoggedApp {
  /** what buildApp itself logged, before the first request */
  startup: LogLine[];
  /** everything logged since buildApp returned, as text */
  raw(): string;
  /** the same, parsed */
  lines(): LogLine[];
}

/** buildApp with a real pino logger (no redaction: the HTTP layer itself must keep secrets out) writing to memory. */
async function createLoggedApp(options: TestAppOptions = {}): Promise<LoggedApp> {
  const chunks: string[] = [];
  const logger = pino({ level: 'debug' }, { write: (chunk: string) => void chunks.push(chunk) });
  t = await createTestApp({ ...options, logger });
  const startup = parseLines(chunks.splice(0).join(''));
  return { startup, raw: () => chunks.join(''), lines: () => parseLines(chunks.join('')) };
}

describe('request log', () => {
  it('writes one line per request: method, path without the query, status and duration', async () => {
    const log = await createLoggedApp();
    const user = login(t.h);

    await t.app.inject({ method: 'GET', url: '/api/cards?query=secret', headers: user.headers });

    const lines = log.lines();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: INFO, method: 'GET', path: '/api/cards', status: 200, msg: 'request' });
    expect(Number.isInteger(lines[0]?.ms)).toBe(true);
    expect(lines[0]?.ms).toBeGreaterThanOrEqual(0);
    expect(log.raw()).not.toContain('secret');
  });

  it('has exactly the fields method, path, status and ms besides what pino adds', async () => {
    const log = await createLoggedApp();

    await t.app.inject({ method: 'GET', url: '/api/health' });

    expect(Object.keys(log.lines()[0] ?? {}).sort()).toEqual(['hostname', 'level', 'method', 'ms', 'msg', 'path', 'pid', 'reqId', 'status', 'time']);
  });

  it('logs every kind of request once, with its real status', async () => {
    const log = await createLoggedApp({ bot: fakeBot() });
    const user = login(t.h);

    await t.app.inject({ method: 'GET', url: '/api/health' });
    await t.app.inject({ method: 'GET', url: '/api/me' });
    await t.app.inject({ method: 'GET', url: '/api/nope?x=1' });
    await t.app.inject({ method: 'GET', url: '/api/cards?limit=0', headers: user.headers });
    await t.app.inject({ method: 'POST', url: '/api/auth/logout', headers: user.headers });
    await t.app.inject({ method: 'POST', url: '/api/tg/webhook', headers: { 'x-telegram-bot-api-secret-token': 'test-secret' }, payload: { update_id: 1 } });
    await t.app.inject({ method: 'GET', url: '/api/cards/%zz?x=1' });

    expect(log.lines().map((line) => [line.level, line.method, line.path, line.status])).toEqual([
      [INFO, 'GET', '/api/health', 200],
      [INFO, 'GET', '/api/me', 401],
      [INFO, 'GET', '/api/nope', 404],
      [INFO, 'GET', '/api/cards', 400],
      [INFO, 'POST', '/api/auth/logout', 204],
      [INFO, 'POST', '/api/tg/webhook', 200],
      [INFO, 'GET', '/api/cards/%zz', 400],
    ]);
  });

  it('never logs the authorization value, a request body, initData or a token', async () => {
    const log = await createLoggedApp({ bot: fakeBot() });
    const user = login(t.h);
    const link = t.h.services.auth.issueLoginLink(user.userId);
    const initData = signInitData({ auth_date: String(TEST_NOW / 1000), user: JSON.stringify({ id: 9, first_name: 'Privat' }) });

    await t.app.inject({ method: 'GET', url: '/api/me', headers: user.headers });
    await t.app.inject({ method: 'POST', url: '/api/cards', headers: user.headers, payload: { text: 'das Geheimnis --- таємниця' } });
    await t.app.inject({ method: 'PATCH', url: '/api/cards/1', headers: user.headers, payload: { native: 'приватне' } });
    await t.app.inject({ method: 'POST', url: '/api/cards', headers: user.headers, payload: { text: '' } });
    const start = await t.app.inject({ method: 'POST', url: '/api/training/start', headers: user.headers });
    const questionId = (start.json() as { question: { id: string } }).question.id;
    await t.app.inject({ method: 'POST', url: '/api/training/answer', headers: user.headers, payload: { questionId, answer: 'meine-antwort' } });
    const telegram = await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData } });
    const linked = await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: link.token } });
    await t.app.inject({ method: 'POST', url: '/api/auth/link', payload: { token: 'wrong-link-token-0000000000000000' } });
    await t.app.inject({ method: 'POST', url: '/api/tg/webhook', headers: { 'x-telegram-bot-api-secret-token': 'test-secret' }, payload: { message: { text: 'chat-text' } } });
    await t.app.inject({ method: 'POST', url: '/api/tg/webhook', headers: { 'x-telegram-bot-api-secret-token': 'guessed-secret' }, payload: { message: { text: 'chat-text' } } });
    await t.app.inject({ method: 'GET', url: '/api/me', headers: { authorization: 'Bearer stolen-token-00000000000000000000' } });

    expect(telegram.statusCode).toBe(200);
    expect(linked.statusCode).toBe(200);
    const raw = log.raw();
    expect(log.lines()).toHaveLength(13);
    for (const secret of [
      user.token,
      (telegram.json() as { token: string }).token,
      (linked.json() as { token: string }).token,
      link.token,
      'wrong-link-token',
      'stolen-token',
      'Bearer',
      'authorization',
      'Geheimnis',
      'таємниця',
      'приватне',
      'meine-antwort',
      'Privat',
      'auth_date',
      initData,
      'chat-text',
      'guessed-secret',
      'test-secret',
      TEST_BOT_TOKEN,
      'headers',
    ]) {
      expect(raw).not.toContain(secret);
    }
  });

  it('a wrong webhook secret is logged at warn, without the header value', async () => {
    const log = await createLoggedApp({ bot: fakeBot() });

    await t.app.inject({ method: 'POST', url: '/api/tg/webhook', headers: { 'x-telegram-bot-api-secret-token': 'guessed-secret' }, payload: { update_id: 1 } });

    const lines = log.lines();
    expect(lines.map((line) => line.level)).toEqual([WARN, INFO]);
    expect(lines[0]?.msg).toBe('webhook request with a missing or wrong secret token');
    expect(lines[1]).toMatchObject({ method: 'POST', path: '/api/tg/webhook', status: 401 });
    expect(log.raw()).not.toContain('guessed-secret');
  });

  it('a bug is logged at error with its cause, and the request line still follows', async () => {
    const log = await createLoggedApp({
      services: (services) => ({
        ...services,
        stats: {
          get() {
            throw new TypeError('cause of the bug');
          },
        },
      }),
    });
    const user = login(t.h);

    const res = await t.app.inject({
      method: 'GET',
      url: '/api/stats?query=secret',
      headers: { ...user.headers, cookie: 'private-cookie' },
    });

    expect(res.statusCode).toBe(500);
    const lines = log.lines();
    expect(lines.map((line) => line.level)).toEqual([ERROR, INFO]);
    expect(lines[0]).toMatchObject({ msg: 'unhandled error', err: { type: 'TypeError', message: 'cause of the bug' } });
    expect(lines[1]).toMatchObject({ method: 'GET', path: '/api/stats', status: 500 });
    const raw = log.raw();
    for (const secret of [user.token, 'secret', 'private-cookie', 'authorization']) expect(raw).not.toContain(secret);
  });

  it("an AppError('internal') leaves an error line as well: no 500 passes without a trace", async () => {
    const log = await createLoggedApp({
      services: (services) => ({
        ...services,
        stats: {
          get() {
            throw new AppError('internal', 'the invariant that broke');
          },
        },
      }),
    });

    const res = await t.app.inject({ method: 'GET', url: '/api/stats', headers: login(t.h).headers });

    expect(res.statusCode).toBe(500);
    const lines = log.lines();
    expect(lines.map((line) => line.level)).toEqual([ERROR, INFO]);
    expect(lines[0]).toMatchObject({ msg: 'internal error', err: { type: 'AppError', message: 'the invariant that broke', code: 'internal' } });
    expect(lines[1]).toMatchObject({ method: 'GET', path: '/api/stats', status: 500 });
  });

  it('an expected 503 (no bot token) is not an error in the log', async () => {
    const log = await createLoggedApp({ config: { botToken: null, webhookSecret: null } });

    const res = await t.app.inject({ method: 'POST', url: '/api/auth/telegram', payload: { initData: 'x' } });

    expect(res.statusCode).toBe(503);
    expect(log.lines().map((line) => [line.level, line.status])).toEqual([[INFO, 503]]);
  });

  it('expected failures (4xx) are not logged as errors', async () => {
    const log = await createLoggedApp();
    const user = login(t.h);

    await t.app.inject({ method: 'GET', url: '/api/cards/999', headers: user.headers });
    await t.app.inject({ method: 'POST', url: '/api/cards', headers: user.headers, payload: {} });
    await t.app.inject({ method: 'POST', url: '/api/training/answer', headers: user.headers, payload: { questionId: 'q1', answer: 'x' } });
    await t.app.inject({ method: 'POST', url: '/api/cards', headers: { ...user.headers, 'content-type': 'application/json' }, payload: '{' });

    expect(log.lines().map((line) => [line.level, line.status])).toEqual([
      [INFO, 404],
      [INFO, 400],
      [INFO, 409],
      [INFO, 400],
    ]);
  });

  it.each([
    ['the directory does not exist', '/nonexistent/words-web-dist'],
    ['no directory was given', null],
  ])('says once at warn level that there is no web build: %s', async (_name, webDist) => {
    const log = await createLoggedApp({ webDist });

    await t.app.inject({ method: 'GET', url: '/api/health' });
    await t.app.inject({ method: 'GET', url: '/' });

    expect(log.startup.map((line) => [line.level, line.msg])).toEqual([[WARN, 'web build not found, serving API only']]);
    expect(log.lines().map((line) => [line.level, line.status])).toEqual([
      [INFO, 200],
      [INFO, 404],
    ]);
  });

  it("Fastify's own request log stays off: no line carries the URL with its query, whatever the outcome", async () => {
    const log = await createLoggedApp({
      services: (services) => ({
        ...services,
        stats: {
          get() {
            throw new Error('boom');
          },
        },
      }),
    });
    const user = login(t.h);

    await t.app.inject({ method: 'GET', url: '/api/cards?query=query-secret', headers: user.headers });
    await t.app.inject({ method: 'GET', url: '/api/stats?query=query-secret', headers: user.headers });
    await t.app.inject({ method: 'GET', url: '/api/nope?query=query-secret' });
    await t.app.inject({ method: 'GET', url: '/api/cards/%zz?query=query-secret' });
    await t.app.inject({ method: 'GET', url: `/api/cards/${'1'.repeat(101)}?query=query-secret` });

    const lines = log.lines();
    expect(lines.map((line) => line.msg)).toEqual(['request', 'unhandled error', 'request', 'request', 'request', 'request']);
    expect(lines.filter((line) => line.msg === 'request').map((line) => line.status)).toEqual([200, 500, 404, 400, 414]);
    for (const line of lines) {
      expect(line.req).toBeUndefined();
      expect(line.res).toBeUndefined();
      expect(line.url).toBeUndefined();
    }
    expect(log.raw()).not.toContain('query-secret');
  });

  it('building and starting the app raises no process warning (a deprecated Fastify option would warn on every start)', async () => {
    const warnings: string[] = [];
    const onWarning = (warning: Error): void => void warnings.push(`${warning.name}: ${warning.message}`);
    process.on('warning', onWarning);
    try {
      await createLoggedApp({ bot: fakeBot(), config: { trustProxy: true, devAuth: true } });
      await t.app.ready();
      expect((await t.app.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
      // Node delivers warnings on a later tick.
      await new Promise((resolve) => setImmediate(resolve));
    } finally {
      process.off('warning', onWarning);
    }

    expect(warnings).toEqual([]);
  });

  it('works without a logger (tests, logging off)', async () => {
    t = await createTestApp();
    expect((await t.app.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
  });
});
