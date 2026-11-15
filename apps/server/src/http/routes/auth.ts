// /api/auth/* and /api/me (7.3 rows 3–7 and 23).
import {
  AuthDevRequestSchema,
  AuthLinkRequestSchema,
  AuthTelegramRequestSchema,
  type AuthResult,
  type MeResponse,
} from '@words/core';
import type { FastifyInstance } from 'fastify';
import type { HttpDeps } from '../../contracts';
import type { Guard, Guards } from '../auth';
import { parse } from '../validate';

/** Host names under which the development login answers: the request did not come through a tunnel or a proxy. */
const LOCAL_HOST_NAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

/** `localhost:3000` -> `localhost`, `[::1]:3000` -> `[::1]`; null for a missing or malformed Host header. */
function hostNameOf(header: string | undefined): string | null {
  const match = /^(\[[^\]]*\]|[^:]*)(?::\d*)?$/.exec((header ?? '').trim().toLowerCase());
  const name = match?.[1];
  return name === undefined || name === '' ? null : name;
}

/**
 * Headers that a tunnel or a reverse proxy adds to what it forwards. A tunnel can be told to rewrite `Host` to
 * `localhost` (ngrok `--host-header=rewrite`, cloudflared `--http-host-header`), but it still announces itself here;
 * a request made on this machine — a browser on the Vite dev server included — carries none of them.
 */
const FORWARDING_HEADERS = ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto'] as const;

/**
 * Makes the route answer the generic 404 unless the request names this machine in its `Host` header and was not
 * forwarded by anything (8.4): a request that arrived through a tunnel or a reverse proxy can never log in, and is
 * not even counted by the rate limiter.
 */
const localHostOnly: Guard = async (request, reply) => {
  const name = hostNameOf(request.headers.host);
  const forwarded = FORWARDING_HEADERS.some((header) => request.headers[header] !== undefined);
  // Awaiting the reply waits until the 404 has been sent; Fastify then skips the remaining hooks and the handler.
  if (name === null || !LOCAL_HOST_NAMES.has(name) || forwarded) await reply.callNotFound();
};

export function registerAuthRoutes(app: FastifyInstance, deps: Pick<HttpDeps, 'config' | 'services'>, guards: Guards): void {
  const { auth, users, settings } = deps.services;

  app.post('/api/auth/telegram', { preHandler: guards.limitAuth }, async (request): Promise<AuthResult> => {
    const { initData, timezone } = parse(AuthTelegramRequestSchema, request.body);
    return auth.loginWithInitData(initData, { timezone });
  });

  app.post('/api/auth/link', { preHandler: guards.limitAuth }, async (request): Promise<AuthResult> => {
    const { token, timezone } = parse(AuthLinkRequestSchema, request.body);
    return auth.loginWithLinkToken(token, { timezone });
  });

  // Registered only with DEV_AUTH; otherwise the path is as unknown as any other.
  if (deps.config.devAuth) {
    app.post('/api/auth/dev', { preHandler: [localHostOnly, guards.limitAuth] }, async (request): Promise<AuthResult> => {
      const { timezone } = parse(AuthDevRequestSchema, request.body);
      return auth.loginDev({ timezone });
    });
  }

  app.post('/api/auth/logout', { preHandler: guards.requireAuth }, async (request, reply) => {
    auth.logout(request.auth.token);
    return reply.code(204).send();
  });

  // Also ends the session that made the request.
  app.post('/api/auth/logout-all', { preHandler: guards.requireAuth }, async (request, reply) => {
    auth.revokeAll(request.auth.userId);
    return reply.code(204).send();
  });

  app.get('/api/me', { preHandler: guards.requireAuth }, async (request): Promise<MeResponse> => ({
    user: users.get(request.auth.userId),
    settings: settings.get(request.auth.userId),
  }));
}
