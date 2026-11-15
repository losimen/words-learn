// /api/cards* (7.3 rows 9–15).
import {
  AddCardsRequestSchema,
  CardIdParamsSchema,
  ListCardsQuerySchema,
  UndoAddRequestSchema,
  UpdateCardRequestSchema,
  type AddCardsResult,
  type CardPage,
  type CardResponse,
  type LastAddResponse,
  type UndoAddResult,
} from '@words/core';
import type { FastifyInstance } from 'fastify';
import type { Services } from '../../contracts';
import type { Guards } from '../auth';
import { parse } from '../validate';

export function registerCardRoutes(app: FastifyInstance, services: Services, guards: Guards): void {
  const { cards } = services;
  const protect = { preHandler: guards.requireAuth };

  app.get('/api/cards', protect, async (request): Promise<CardPage> => {
    const { query, offset, limit } = parse(ListCardsQuerySchema, request.query);
    return cards.list(request.auth.userId, { query, offset, limit });
  });

  // Bad lines are not a request error: they are reported inside the 200 result.
  app.post('/api/cards', protect, async (request): Promise<AddCardsResult> => {
    const body = parse(AddCardsRequestSchema, request.body);
    return cards.add(
      request.auth.userId,
      'text' in body ? { kind: 'text', text: body.text } : { kind: 'pair', foreign: body.foreign, native: body.native },
    );
  });

  // A static segment: Fastify's router prefers it over `/api/cards/:id`.
  app.get('/api/cards/last-add', protect, async (request): Promise<LastAddResponse> => ({
    lastAdd: cards.getLastAdd(request.auth.userId),
  }));

  app.post('/api/cards/undo', protect, async (request): Promise<UndoAddResult> => {
    const { batchId } = parse(UndoAddRequestSchema, request.body);
    return cards.undoAdd(request.auth.userId, batchId);
  });

  app.get('/api/cards/:id', protect, async (request): Promise<CardResponse> => {
    const { id } = parse(CardIdParamsSchema, request.params);
    return { card: cards.get(request.auth.userId, id) };
  });

  app.patch('/api/cards/:id', protect, async (request): Promise<CardResponse> => {
    const { id } = parse(CardIdParamsSchema, request.params);
    const patch = parse(UpdateCardRequestSchema, request.body);
    return { card: cards.update(request.auth.userId, id, patch) };
  });

  app.delete('/api/cards/:id', protect, async (request, reply) => {
    const { id } = parse(CardIdParamsSchema, request.params);
    cards.remove(request.auth.userId, id);
    return reply.code(204).send();
  });
}
