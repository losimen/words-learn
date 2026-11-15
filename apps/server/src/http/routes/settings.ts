// /api/settings (7.3 row 8).
import { UpdateSettingsRequestSchema, type SettingsResponse } from '@words/core';
import type { FastifyInstance } from 'fastify';
import type { Services } from '../../contracts';
import type { Guards } from '../auth';
import { parse } from '../validate';

export function registerSettingsRoutes(app: FastifyInstance, services: Services, guards: Guards): void {
  app.patch('/api/settings', { preHandler: guards.requireAuth }, async (request): Promise<SettingsResponse> => {
    const { mode } = parse(UpdateSettingsRequestSchema, request.body);
    return { settings: services.settings.setMode(request.auth.userId, mode) };
  });
}
