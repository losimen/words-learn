// /api/stats (7.3 row 21).
import type { Stats } from '@words/core';
import type { FastifyInstance } from 'fastify';
import type { Services } from '../../contracts';
import type { Guards } from '../auth';

export function registerStatsRoutes(app: FastifyInstance, services: Services, guards: Guards): void {
  app.get('/api/stats', { preHandler: guards.requireAuth }, async (request): Promise<Stats> => services.stats.get(request.auth.userId));
}
