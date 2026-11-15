// The client address behind the reverse proxy (7.1 "Proxy", 7.7, TRUST_PROXY of 11.1). In production every connection
// comes from the Caddy container: unless exactly that one hop is believed, all users share one `auth` bucket; and where
// no proxy is configured, nothing a client writes into a header may change who it is.
// These tests listen on a real port and talk over real sockets: app.inject() has no socket whose address could differ.
import { request as httpRequest } from 'node:http';
import type { FastifyRequest } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './support';

let t: TestApp;
afterEach(() => t.close());

interface Seen {
  ip: string;
  /** what the route for the development login looks at */
  hostHeader: string | undefined;
}

interface Listening {
  port: number;
  /** request.ip (and the raw Host header) of every request, in order of arrival */
  seen: Seen[];
}

/** buildApp on a real port of the loopback interface, recording what the app took for the client address. */
async function listen(trustProxy: boolean, config: { devAuth?: boolean } = {}): Promise<Listening> {
  t = await createTestApp({ config: { trustProxy, ...config } });
  const seen: Seen[] = [];
  t.app.addHook('onRequest', async (request: FastifyRequest) => {
    seen.push({ ip: request.ip, hostHeader: request.headers.host });
  });
  await t.app.listen({ port: 0, host: '127.0.0.1' });
  const address = t.app.server.address();
  if (address === null || typeof address === 'string') throw new Error('not listening on a port');
  return { port: address.port, seen };
}

interface Answer {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

/**
 * One HTTP request over its own connection. `headers` is a list of pairs, so a header can be sent twice — which is how
 * a client-supplied X-Forwarded-For and the one of the proxy may arrive.
 */
function send(port: number, method: string, path: string, headers: Array<[string, string]> = [], json?: unknown): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const payload = json === undefined ? undefined : JSON.stringify(json);
    // Headers given as a list are sent as they are: Node adds no Host header of its own then.
    const all: Array<[string, string]> = [...headers, ['Connection', 'close']];
    if (!headers.some(([name]) => name.toLowerCase() === 'host')) all.push(['Host', `127.0.0.1:${port}`]);
    if (payload !== undefined) all.push(['Content-Type', 'application/json'], ['Content-Length', String(Buffer.byteLength(payload))]);
    const req = httpRequest({ host: '127.0.0.1', port, method, path, headers: all.flat() }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end(payload);
  });
}

const forwardedFor = (value: string): [string, string] => ['X-Forwarded-For', value];

/** A login attempt with an initData that is not signed: 401 while the address may still try, 429 once it may not. */
function attempt(port: number, headers: Array<[string, string]> = []): Promise<Answer> {
  return send(port, 'POST', '/api/auth/telegram', headers, { initData: 'not-signed' });
}

describe('request.ip with TRUST_PROXY (one proxy hop in front of the app)', () => {
  it('is the address the proxy saw: the entry the proxy itself wrote into X-Forwarded-For', async () => {
    const { port, seen } = await listen(true);

    await send(port, 'GET', '/api/health', [forwardedFor('203.0.113.9')]);
    await send(port, 'GET', '/api/health', [forwardedFor('2001:db8::17')]);

    expect(seen.map((request) => request.ip)).toEqual(['203.0.113.9', '2001:db8::17']);
  });

  it('believes exactly one hop: whatever the client put in front of the entry of the proxy is ignored', async () => {
    const { port, seen } = await listen(true);

    // The proxy appended its entry to a header the client had sent,
    await send(port, 'GET', '/api/health', [forwardedFor('198.51.100.1, 203.0.113.9')]);
    await send(port, 'GET', '/api/health', [forwardedFor('127.0.0.1, 10.0.0.1, 198.51.100.1, 203.0.113.9')]);
    // or it passed the header of the client on and added a second one.
    await send(port, 'GET', '/api/health', [forwardedFor('198.51.100.1'), forwardedFor('203.0.113.9')]);

    expect(seen.map((request) => request.ip)).toEqual(['203.0.113.9', '203.0.113.9', '203.0.113.9']);
  });

  it('falls back to the peer when the header is absent (the health check inside the container)', async () => {
    const { port, seen } = await listen(true);

    await send(port, 'GET', '/api/health');

    expect(seen.map((request) => request.ip)).toEqual(['127.0.0.1']);
  });

  it('reads no other header: Forwarded, X-Real-IP and X-Client-IP are not sources of the address', async () => {
    const { port, seen } = await listen(true);

    await send(port, 'GET', '/api/health', [
      ['Forwarded', 'for=198.51.100.1'],
      ['X-Real-IP', '198.51.100.2'],
      ['X-Client-IP', '198.51.100.3'],
    ]);

    expect(seen.map((request) => request.ip)).toEqual(['127.0.0.1']);
  });

  it('gives every client behind the proxy its own auth bucket', async () => {
    const { port } = await listen(true);
    const alice = [forwardedFor('203.0.113.5')];
    const bob = [forwardedFor('203.0.113.6')];

    for (let i = 0; i < 20; i++) expect((await attempt(port, alice)).status).toBe(401);
    const limited = await attempt(port, alice);

    expect(limited.status).toBe(429);
    expect(JSON.parse(limited.body)).toEqual({ error: { code: 'rate_limited', message: 'Too many requests' } });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    // All of these connections came from the same peer (the proxy): Bob is not locked out by Alice.
    expect((await attempt(port, bob)).status).toBe(401);
  });

  it('a client cannot leave its bucket by inventing forwarded addresses', async () => {
    const { port } = await listen(true);

    // The proxy's own entry stays the last one, whatever the client claims in front of it.
    for (let i = 0; i < 20; i++) expect((await attempt(port, [forwardedFor(`198.51.100.${i}, 203.0.113.5`)])).status).toBe(401);

    expect((await attempt(port, [forwardedFor('198.51.100.99, 203.0.113.5')])).status).toBe(429);
    expect((await attempt(port, [forwardedFor('198.51.100.77'), forwardedFor('203.0.113.5')])).status).toBe(429);
  });

  it('does not let X-Forwarded-Host open the development login: the Host header itself is judged', async () => {
    const { port, seen } = await listen(true, { devAuth: true });

    const tunnelled = await send(port, 'POST', '/api/auth/dev', [['Host', 'x.trycloudflare.com'], ['X-Forwarded-Host', 'localhost'], forwardedFor('127.0.0.1')], {});
    const local = await send(port, 'POST', '/api/auth/dev', [['Host', `127.0.0.1:${port}`]], {});

    expect(seen.map((request) => request.hostHeader)).toEqual(['x.trycloudflare.com', `127.0.0.1:${port}`]);
    expect(tunnelled.status).toBe(404);
    expect(JSON.parse(tunnelled.body)).toMatchObject({ error: { code: 'not_found' } });
    expect(local.status).toBe(200);
  });
});

describe('request.ip without TRUST_PROXY (the app is reached directly)', () => {
  it('is the address of the socket: no header can change it', async () => {
    const { port, seen } = await listen(false);

    await send(port, 'GET', '/api/health');
    await send(port, 'GET', '/api/health', [forwardedFor('203.0.113.9')]);
    await send(port, 'GET', '/api/health', [forwardedFor('198.51.100.1, 203.0.113.9')]);
    await send(port, 'GET', '/api/health', [
      ['Forwarded', 'for=198.51.100.1'],
      ['X-Real-IP', '198.51.100.2'],
    ]);

    expect(seen.map((request) => request.ip)).toEqual(['127.0.0.1', '127.0.0.1', '127.0.0.1', '127.0.0.1']);
  });

  it('a client cannot escape the auth bucket by sending X-Forwarded-For', async () => {
    const { port } = await listen(false);

    for (let i = 0; i < 20; i++) expect((await attempt(port, [forwardedFor(`203.0.113.${i}`)])).status).toBe(401);

    expect((await attempt(port, [forwardedFor('203.0.113.99')])).status).toBe(429);
    expect((await attempt(port)).status).toBe(429);
    // The limit is on the login routes only.
    expect((await send(port, 'GET', '/api/health', [forwardedFor('203.0.113.99')])).status).toBe(200);
  });
});
