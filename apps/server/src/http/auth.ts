// Request authentication (7.4) and the two rate-limit buckets (7.7), as preHandler hooks.
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthContext, Services } from '../contracts';
import { AppError } from '../errors';
import { enforceRateLimit, type RateLimiter } from './rate-limit';

/** Who is calling a protected route: the resolved session plus the bearer token it was resolved from. */
export type RequestAuth = AuthContext & { token: string };

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by `requireAuth`; read only by routes that carry that preHandler. */
    auth: RequestAuth;
  }
}

const BEARER = /^Bearer ([A-Za-z0-9_-]{20,200})$/;

export type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

export interface Guards {
  /** preHandler of every bearer route: resolves the session into `request.auth`, then counts the `user` bucket. */
  requireAuth: Guard;
  /** preHandler of the public `POST /api/auth/*` routes: counts the `auth` bucket of the client address. */
  limitAuth: Guard;
}

export function createGuards(services: Services, limiter: RateLimiter): Guards {
  return {
    async requireAuth(request, reply) {
      const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
      if (token === undefined) throw new AppError('unauthorized', 'A bearer token is required');
      const ctx = services.auth.authenticate(token);
      if (ctx === null) throw new AppError('unauthorized', 'The session is unknown or has expired');
      request.auth = { ...ctx, token };
      enforceRateLimit(limiter, 'user', String(ctx.userId), reply);
    },

    async limitAuth(request, reply) {
      enforceRateLimit(limiter, 'auth', request.ip, reply);
    },
  };
}
