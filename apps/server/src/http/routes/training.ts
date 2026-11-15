// /api/training* (7.3 rows 16–20). Every call names the surface 'web': the chat has a session of its own.
import {
  AcceptRequestSchema,
  AnswerRequestSchema,
  RevealRequestSchema,
  type AcceptResult,
  type AnswerResult,
  type StopResult,
  type Surface,
  type TrainingState,
} from '@words/core';
import type { FastifyInstance } from 'fastify';
import type { Services } from '../../contracts';
import type { Guards } from '../auth';
import { parse } from '../validate';

const SURFACE: Surface = 'web';

export function registerTrainingRoutes(app: FastifyInstance, services: Services, guards: Guards): void {
  const { training } = services;
  const protect = { preHandler: guards.requireAuth };

  app.get('/api/training', protect, async (request): Promise<TrainingState> => training.getState(request.auth.userId, SURFACE));

  app.post('/api/training/start', protect, async (request): Promise<TrainingState> => training.start(request.auth.userId, SURFACE));

  // Idempotent per question: a repeated request gets the recorded outcome back with `replayed: true`.
  app.post('/api/training/answer', protect, async (request): Promise<AnswerResult> => {
    const { questionId, answer } = parse(AnswerRequestSchema, request.body);
    return training.answer(request.auth.userId, SURFACE, { questionId, answer });
  });

  app.post('/api/training/reveal', protect, async (request): Promise<AnswerResult> => {
    const { questionId } = parse(RevealRequestSchema, request.body);
    return training.reveal(request.auth.userId, SURFACE, { questionId });
  });

  // "My translation is right too" for the question answered last. Idempotent: a repeat gets `replayed: true`.
  app.post('/api/training/accept', protect, async (request): Promise<AcceptResult> => {
    const { questionId } = parse(AcceptRequestSchema, request.body);
    return training.accept(request.auth.userId, SURFACE, { questionId });
  });

  app.post('/api/training/stop', protect, async (request): Promise<StopResult> => training.stop(request.auth.userId, SURFACE));
}
