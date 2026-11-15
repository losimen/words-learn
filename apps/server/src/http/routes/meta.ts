// /api/health, /api/config and the Telegram webhook (7.3 rows 1, 2, 22; 7.6).
import type { ConfigResponse, HealthResponse } from '@words/core';
import type { FastifyInstance } from 'fastify';
import { WEBHOOK_PATH } from '../../config';
import type { HttpDeps } from '../../contracts';
import { AppError } from '../../errors';

const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

export function registerMetaRoutes(app: FastifyInstance, deps: Pick<HttpDeps, 'config' | 'bot'>): void {
  const { config, bot } = deps;

  // Liveness only: the process is up and serving. No database access.
  app.get('/api/health', async (): Promise<HealthResponse> => ({ ok: true }));

  app.get('/api/config', async (): Promise<ConfigResponse> => ({
    botUsername: bot?.username() ?? null,
    devAuth: config.devAuth,
  }));

  // Telegram's door: its secret header instead of bearer auth, no rate limit, and the body is never logged.
  app.post(WEBHOOK_PATH, async (request, reply) => {
    if (bot === null || bot.mode !== 'webhook') return reply.callNotFound();

    const secret = request.headers[SECRET_HEADER];
    if (!bot.verifyWebhookSecret(typeof secret === 'string' ? secret : undefined)) {
      request.log.warn('webhook request with a missing or wrong secret token');
      throw new AppError('unauthorized', 'Invalid webhook secret');
    }

    // false = getMe has not succeeded yet (a matter of a second after boot); Telegram retries later.
    if (!bot.acceptWebhookUpdate(request.body)) throw new AppError('unavailable', 'The bot is not ready yet');

    // The update is processed after this response (9.2).
    return { ok: true };
  });
}
