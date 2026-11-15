// Requests that never become requests: Node's HTTP parser rejects them before Fastify routes anything, so no hook and
// no error handler of the app sees them. They are still answered in the error format of 7.1 with the headers of every
// response, and — unlike with Fastify's default handler — the raw bytes of the request never reach the log (7.1:
// "never log headers, request bodies, initData or tokens").
import { connect, type Socket } from 'node:net';
import { ErrorResponseSchema } from '@words/core';
import { pino } from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './support';

let t: TestApp;
afterEach(() => t.close());

const TOKEN = 'raw-secret-token-00000000000000000000';

interface Listening {
  port: number;
  /** everything the app logged, as text */
  log(): string;
  lines(): Array<Record<string, unknown>>;
}

/** buildApp with a logger at the most talkative level, on a real port. */
async function listen(): Promise<Listening> {
  const chunks: string[] = [];
  const logger = pino({ level: 'trace' }, { write: (chunk: string) => void chunks.push(chunk) });
  t = await createTestApp({ logger });
  await t.app.listen({ port: 0, host: '127.0.0.1' });
  const address = t.app.server.address();
  if (address === null || typeof address === 'string') throw new Error('not listening on a port');
  chunks.splice(0);
  return {
    port: address.port,
    log: () => chunks.join(''),
    lines: () =>
      chunks
        .join('')
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

/** Writes bytes to a new connection and resolves with everything the server answered until it closed the connection. */
function exchange(port: number, bytes: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, '127.0.0.1');
    let answer = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk: string) => (answer += chunk));
    socket.on('close', () => resolve(answer));
    socket.on('error', reject);
    socket.write(bytes);
  });
}

interface RawAnswer {
  statusLine: string;
  headers: Record<string, string>;
  body: string;
}

function parseAnswer(text: string): RawAnswer {
  const split = text.indexOf('\r\n\r\n');
  const [statusLine = '', ...headerLines] = text.slice(0, split).split('\r\n');
  const headers: Record<string, string> = {};
  for (const line of headerLines) headers[line.slice(0, line.indexOf(':')).toLowerCase()] = line.slice(line.indexOf(':') + 1).trim();
  return { statusLine, headers, body: text.slice(split + 4) };
}

function expectErrorAnswer(answer: RawAnswer, statusLine: string, message: string): void {
  expect(answer.statusLine).toBe(statusLine);
  expect(answer.headers['content-type']).toBe('application/json; charset=utf-8');
  expect(answer.headers['content-length']).toBe(String(Buffer.byteLength(answer.body)));
  expect(answer.headers['x-content-type-options']).toBe('nosniff');
  expect(answer.headers['referrer-policy']).toBe('no-referrer');
  expect(answer.headers.connection).toBe('close');
  expect(answer.headers['x-frame-options']).toBeUndefined();
  const raw: unknown = JSON.parse(answer.body);
  expect(raw).toEqual(ErrorResponseSchema.parse(raw));
  expect(raw).toEqual({ error: { code: 'validation', message } });
}

describe('a request that the HTTP parser rejects', () => {
  it('malformed HTTP -> 400 validation in the usual format, with the headers of every response', async () => {
    const { port } = await listen();

    const answer = parseAnswer(
      await exchange(port, `GET /api/me?q=query-secret HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${TOKEN}\r\nNot A Header Line\r\n\r\n`),
    );

    expectErrorAnswer(answer, 'HTTP/1.1 400 Bad Request', 'Malformed HTTP request');
  });

  it('request headers over the size limit of Node -> 431 validation', async () => {
    const { port } = await listen();

    const answer = parseAnswer(
      await exchange(port, `GET /api/me HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${TOKEN}\r\nX-Padding: ${'x'.repeat(20_000)}\r\n\r\n`),
    );

    expectErrorAnswer(answer, 'HTTP/1.1 431 Request Header Fields Too Large', 'The request headers are too large');
  });

  it('logs the parser code at trace level and nothing of the request: no header, no token, no URL, no raw bytes', async () => {
    const { port, log, lines } = await listen();

    await exchange(port, `GET /api/me?q=query-secret HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${TOKEN}\r\nNot A Header Line\r\n\r\n`);
    await exchange(port, `POST /api/auth/link?q=query-secret HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${TOKEN}\r\nX-Padding: ${'x'.repeat(20_000)}\r\n\r\n`);

    expect(lines().map((line) => [line.level, line.msg, line.code, line.status])).toEqual([
      [10, 'client error', 'HPE_INVALID_HEADER_TOKEN', 400],
      [10, 'client error', 'HPE_HEADER_OVERFLOW', 431],
    ]);
    for (const line of lines()) expect(Object.keys(line).sort()).toEqual(['code', 'hostname', 'level', 'msg', 'pid', 'status', 'time']);
    const raw = log();
    // The bytes of the request as text, and as the array of numbers a logged Buffer would turn into.
    const tokenAsBytes = [...Buffer.from(TOKEN)].join(',');
    for (const secret of [TOKEN, 'raw-secret', 'query-secret', 'Authorization', 'authorization', 'rawPacket', 'Buffer', tokenAsBytes, '/api/me', '/api/auth/link']) {
      expect(raw).not.toContain(secret);
    }
  });

  it('the app keeps serving afterwards', async () => {
    const { port } = await listen();

    await exchange(port, 'GET / HTTP/1.1\r\nNot A Header Line\r\n\r\n');
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});

describe('client errors without a parser message', () => {
  interface FakeSocket {
    writable: boolean;
    destroyed: boolean;
    written: string[];
    destroyedWith: unknown[];
    write(chunk: string): boolean;
    destroy(error?: unknown): void;
  }

  function fakeSocket(state: { writable?: boolean; destroyed?: boolean } = {}): FakeSocket {
    const socket: FakeSocket = {
      writable: state.writable ?? true,
      destroyed: state.destroyed ?? false,
      written: [],
      destroyedWith: [],
      write(chunk) {
        socket.written.push(chunk);
        return true;
      },
      destroy(error) {
        socket.destroyedWith.push(error);
      },
    };
    return socket;
  }

  /** Hands an error to the app the way Node's HTTP server does. */
  function emitClientError(code: string, socket: FakeSocket): Error {
    const error = Object.assign(new Error(`about ${code}`), { code, rawPacket: Buffer.from(`Authorization: Bearer ${TOKEN}`) });
    t.app.server.emit('clientError', error, socket as unknown as Socket);
    return error;
  }

  it('a client that stopped sending its request -> 408 validation', async () => {
    const { lines, log } = await listen();
    const socket = fakeSocket();

    const error = emitClientError('ERR_HTTP_REQUEST_TIMEOUT', socket);

    expect(socket.written).toHaveLength(1);
    expectErrorAnswer(parseAnswer(socket.written[0] ?? ''), 'HTTP/1.1 408 Request Timeout', 'The request took too long to arrive');
    expect(socket.destroyedWith).toEqual([error]);
    expect(lines().map((line) => [line.msg, line.code, line.status])).toEqual([['client error', 'ERR_HTTP_REQUEST_TIMEOUT', 408]]);
    expect(log()).not.toContain('raw-secret');
  });

  it('a connection that was reset, or is gone already, is left alone: nothing is written, nothing is logged', async () => {
    const { lines } = await listen();
    const reset = fakeSocket();
    const gone = fakeSocket({ destroyed: true });

    emitClientError('ECONNRESET', reset);
    emitClientError('HPE_INVALID_METHOD', gone);

    expect(reset.written).toEqual([]);
    expect(reset.destroyedWith).toEqual([]);
    expect(gone.written).toEqual([]);
    expect(gone.destroyedWith).toEqual([]);
    expect(lines()).toEqual([]);
  });

  it('a socket that can no longer be written to is only closed', async () => {
    await listen();
    const socket = fakeSocket({ writable: false });

    const error = emitClientError('HPE_INVALID_METHOD', socket);

    expect(socket.written).toEqual([]);
    expect(socket.destroyedWith).toEqual([error]);
  });

  it('works without a logger', async () => {
    t = await createTestApp();
    await t.app.ready();
    const socket = fakeSocket();

    emitClientError('HPE_INVALID_METHOD', socket);

    expectErrorAnswer(parseAnswer(socket.written[0] ?? ''), 'HTTP/1.1 400 Bad Request', 'Malformed HTTP request');
  });
});
