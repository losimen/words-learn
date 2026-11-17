// The Fastify application: request log, response headers, error handling and route registration (7.1).
// An adapter and nothing more: every route parses its input, calls the service named in 7.3 and returns the result.
import { createServer, STATUS_CODES, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import type { ErrorCode, ErrorResponse } from '@words/core';
import Fastify, {
  LogController,
  type FastifyBaseLogger,
  type FastifyHttpOptions,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from 'fastify';
import type { HttpDeps, HttpMount } from '../contracts';
import { HTTP_STATUS, isAppError } from '../errors';
import { createGuards } from './auth';
import { createRateLimiter } from './rate-limit';
import { registerAuthRoutes } from './routes/auth';
import { registerCardRoutes } from './routes/cards';
import { registerGrammarRoutes } from './routes/grammar';
import { registerMetaRoutes } from './routes/meta';
import { registerSettingsRoutes } from './routes/settings';
import { registerStatsRoutes } from './routes/stats';
import { registerTrainingRoutes } from './routes/training';
import { CONTENT_SECURITY_POLICY, pathOf, registerStatic } from './static';

/** Largest accepted request body. A bulk add of MAX_BULK_TEXT_LENGTH characters stays well below it. */
export const BODY_LIMIT_BYTES = 131_072;

/**
 * Headers of every response. No `X-Frame-Options` and no `frame-ancestors`, ever: Telegram Web shows Mini Apps inside
 * an iframe.
 */
const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } as const;

/** Does not listen. `main.ts` (or a test) owns the returned instance and closes it. */
export async function buildApp(deps: HttpDeps): Promise<FastifyInstance> {
  const { config, services } = deps;

  const options: FastifyHttpOptions<Server> = {
    ...(deps.logger === undefined ? { logger: false } : { loggerInstance: deps.logger }),
    // Fastify's own request log prints the full URL with its query; the onResponse hook below replaces it.
    // The switch lives in the log controller: as a top-level option it is deprecated and warns on every start.
    logController: new LogController({ disableRequestLogging: true }),
    bodyLimit: BODY_LIMIT_BYTES,
    // Exactly one hop (Caddy): request.ip is then the client address the proxy saw. Only the rate limiter uses it.
    trustProxy: config.trustProxy ? trustOneHop : false,
    // Errors Fastify raises before routing (a malformed URL, an overlong path parameter) never reach the hooks: give
    // them the same headers, log line and error format by hand.
    frameworkErrors(error, request, reply) {
      setResponseHeaders(request, reply);
      sendFailure(error, request, reply);
      logRequest(request, reply);
    },
    // A request that Node's HTTP parser rejects reaches nothing of the above either, only this handler.
    clientErrorHandler(error, socket) {
      answerClientError(deps.logger, error, socket);
    },
    // Other tenants share this server: their requests are handed to their own app before this one routes anything.
    ...(deps.mounts !== undefined && deps.mounts.length > 0 ? { serverFactory: mountedServerFactory(deps.mounts) } : {}),
  };
  const app: FastifyInstance = Fastify(options);

  // JSON is the only request format: without this parser a text/plain body is an unsupported media type (415).
  app.removeContentTypeParser('text/plain');
  app.decorateRequest('auth');

  // The one request log line. Never headers, bodies, initData or tokens — and the path without its query.
  app.addHook('onResponse', (request, reply, done) => {
    logRequest(request, reply);
    done();
  });

  app.addHook('onSend', (request, reply, payload, done) => {
    setResponseHeaders(request, reply);
    done(null, payload);
  });

  app.setErrorHandler(sendFailure);

  const limiter = createRateLimiter();
  app.addHook('onClose', (_instance, done) => {
    limiter.close();
    done();
  });

  const guards = createGuards(services, limiter);
  registerMetaRoutes(app, deps);
  registerAuthRoutes(app, deps, guards);
  registerSettingsRoutes(app, services, guards);
  registerCardRoutes(app, services, guards);
  registerTrainingRoutes(app, services, guards);
  // The grammar modules exist only in the German tenant: elsewhere their routes do not exist.
  if (config.grammar) registerGrammarRoutes(app, services, guards);
  registerStatsRoutes(app, services, guards);

  const spaFallback = await registerStatic(app, deps.webDist);

  // Reached by every request that matched no route — and by a route that answers "as if it did not exist".
  app.setNotFoundHandler((request, reply) => {
    if (spaFallback?.(request, reply)) return;
    sendError(reply, 'not_found', `Route ${request.method} ${pathOf(request.url)} not found`);
  });

  return app;
}

/** Where a request of a mounted tenant goes: its path without the prefix, or a redirect of the bare `/web<prefix>`. */
export type MountTarget = { kind: 'route'; url: string } | { kind: 'redirect'; location: string };

/**
 * `/api/en/me` -> `/api/me` and `/web/en/login` -> `/web/login` for the prefix '/en'; `/web/en` (no slash) redirects
 * to `/web/en/` with its query, as `/web` does to `/web/`. Anything else (`/api/english`, `/web/`) is not the tenant's: null.
 */
export function mountTarget(url: string, prefix: string): MountTarget | null {
  for (const base of ['/api', '/web']) {
    const own = `${base}${prefix}`;
    if (!url.startsWith(own)) continue;
    const rest = url.slice(own.length);
    if (rest === '' || rest.startsWith('?')) {
      return base === '/web' ? { kind: 'redirect', location: `${own}/${rest}` } : { kind: 'route', url: `${base}${rest}` };
    }
    if (rest.startsWith('/')) return { kind: 'route', url: `${base}${rest}` };
  }
  return null;
}

/**
 * The HTTP server of the main app, which first offers each request to the mounted tenants. It is created the way
 * Fastify creates its own (the same timeouts), so that a tenant changes nothing for the requests of the main app.
 */
function mountedServerFactory(mounts: readonly HttpMount[]): NonNullable<FastifyHttpOptions<Server>['serverFactory']> {
  return (handler, opts) => {
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      const url = req.url ?? '/';
      for (const mount of mounts) {
        const target = mountTarget(url, mount.prefix);
        if (target === null) continue;
        if (target.kind === 'redirect') {
          res.writeHead(302, { ...SECURITY_HEADERS, Location: target.location, 'Cache-Control': 'no-cache' }).end();
          return;
        }
        req.url = target.url;
        mount.app.routing(req, res);
        return;
      }
      handler(req, res);
    });
    // Fastify fills these with its defaults before it calls the factory.
    const timeouts = opts as { keepAliveTimeout?: number; requestTimeout?: number; connectionTimeout?: number };
    if (typeof timeouts.keepAliveTimeout === 'number') server.keepAliveTimeout = timeouts.keepAliveTimeout;
    if (typeof timeouts.requestTimeout === 'number') server.requestTimeout = timeouts.requestTimeout;
    if (typeof timeouts.connectionTimeout === 'number') server.setTimeout(timeouts.connectionTimeout);
    return server;
  };
}

/**
 * Trust function for `trustProxy`: the peer that connected (hop 0, the reverse proxy) is believed, nothing behind it.
 * request.ip is therefore the last entry of `X-Forwarded-For` — the address the proxy itself saw — however many
 * entries a client put in front of it. A plain hop count (`trustProxy: 1`) is not usable: Fastify 5.12 no longer
 * accepts it in its types and treats it as "trust nobody", which would put all users into one rate-limit bucket;
 * `true` would believe the FIRST entry, which the client writes.
 * TRUST_PROXY therefore requires that the app is reachable only through the proxy (the production compose file does
 * not publish its port): whoever connects directly is believed like the proxy.
 */
function trustOneHop(_address: string, hop: number): boolean {
  return hop === 0;
}

/**
 * `/api/…` is the API; the web app lives under `/web/` (static.ts) and everything else is not found.
 * A request that matched a route is judged by that route, not by its spelling: the router decodes the path, so
 * `/%61pi/me` is answered by `/api/me` and its response is an API response all the same.
 */
function isApiRequest(request: FastifyRequest): boolean {
  return (request.routeOptions.url ?? pathOf(request.url)).startsWith('/api/');
}

function setResponseHeaders(request: FastifyRequest, reply: FastifyReply): void {
  reply.headers(SECURITY_HEADERS);
  if (isApiRequest(request)) reply.header('Cache-Control', 'no-store');
  if (String(reply.getHeader('content-type') ?? '').toLowerCase().startsWith('text/html')) {
    reply.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  }
}

function logRequest(request: FastifyRequest, reply: FastifyReply): void {
  request.log.info(
    { method: request.method, path: pathOf(request.url), status: reply.statusCode, ms: Math.round(reply.elapsedTime) },
    'request',
  );
}

function sendError(reply: FastifyReply, code: ErrorCode, message: string, details?: unknown, status: number = HTTP_STATUS[code]): void {
  const body: ErrorResponse = { error: { code, message, details } };
  reply.code(status).send(body);
}

/** The 4xx status of an error that Fastify (or a plugin) raised about the request itself; null for anything else. */
function clientErrorStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('statusCode' in error)) return null;
  const status = error.statusCode;
  return typeof status === 'number' && Number.isInteger(status) && status >= 400 && status <= 499 ? status : null;
}

/** Translates whatever was thrown into the error format of 7.1. */
function sendFailure(error: unknown, request: FastifyRequest, reply: FastifyReply): void {
  if (isAppError(error)) {
    // No service throws 'internal' on purpose; should one appear, the 500 must not pass without a trace in the log.
    if (error.code === 'internal') request.log.error({ err: error }, 'internal error');
    sendError(reply, error.code, error.message, error.details);
    return;
  }

  // Fastify's own client errors keep their status: malformed JSON 400, body too large 413, unsupported media type 415.
  const status = clientErrorStatus(error);
  if (status !== null) {
    sendError(reply, 'validation', error instanceof Error ? error.message : 'Bad request', undefined, status);
    return;
  }

  // Anything else is a bug: the cause goes to the log, the client learns nothing about it.
  request.log.error({ err: error }, 'unhandled error');
  sendError(reply, 'internal', 'Internal error');
}

/** Status and developer message of a request that Node's HTTP parser gave up on, by the parser's error code. */
function clientErrorOf(code: string | undefined): { status: number; message: string } {
  if (code === 'ERR_HTTP_REQUEST_TIMEOUT') return { status: 408, message: 'The request took too long to arrive' };
  if (code === 'HPE_HEADER_OVERFLOW') return { status: 431, message: 'The request headers are too large' };
  return { status: 400, message: 'Malformed HTTP request' };
}

/**
 * Answers a request that never became a request: malformed HTTP, oversized headers, a client that stopped sending.
 * There is no Fastify request or reply at this point, only the socket, so the error format of 7.1 and the headers of
 * every response are written by hand. Fastify's default handler must not be used: it logs the error object, which
 * carries the raw bytes of the request — the `Authorization` header and the URL with its query among them.
 */
function answerClientError(logger: FastifyBaseLogger | undefined, error: Error & { code?: string }, socket: Socket): void {
  // The connection was reset or is gone already: there is nobody to answer.
  if (error.code === 'ECONNRESET' || socket.destroyed) return;

  const { status, message } = clientErrorOf(error.code);
  // Only the parser's code is logged, never the error itself.
  logger?.trace({ code: error.code, status }, 'client error');

  if (socket.writable) {
    const body: ErrorResponse = { error: { code: 'validation', message } };
    const payload = JSON.stringify(body);
    const head = [
      `HTTP/1.1 ${status} ${STATUS_CODES[status]}`,
      'Content-Type: application/json; charset=utf-8',
      `Content-Length: ${Buffer.byteLength(payload)}`,
      ...Object.entries(SECURITY_HEADERS).map(([name, value]) => `${name}: ${value}`),
      'Connection: close',
    ];
    socket.write(`${head.join('\r\n')}\r\n\r\n${payload}`);
  }
  socket.destroy(error);
}
