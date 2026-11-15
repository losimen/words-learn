// /api/modules* (grammar modules). Every call names the surface 'web', like /api/training: the bot has rounds of its own.
import {
  GrammarAnswerRequestSchema,
  GrammarRevealRequestSchema,
  GrammarStartRoundRequestSchema,
  GrammarTopicParamsSchema,
  GrammarVariantRequestSchema,
  ModuleWordsAddRequestSchema,
  type GrammarAnswerResult,
  type GrammarRoundState,
  type GrammarStopResult,
  type GrammarTopicDetail,
  type GrammarTopicsResponse,
  type ModuleWordsAddResult,
  type ModuleWordsResponse,
  type Surface,
} from '@words/core';
import type { FastifyInstance } from 'fastify';
import type { Services } from '../../contracts';
import type { Guards } from '../auth';
import { parse } from '../validate';

const SURFACE: Surface = 'web';

export function registerGrammarRoutes(app: FastifyInstance, services: Services, guards: Guards): void {
  const { grammar } = services;
  const protect = { preHandler: guards.requireAuth };

  app.get('/api/modules', protect, async (request): Promise<GrammarTopicsResponse> => grammar.topics(request.auth.userId));

  // Registered before /api/modules/:topic: "state" is not a topic.
  app.get('/api/modules/state', protect, async (request): Promise<GrammarRoundState> => grammar.state(request.auth.userId, SURFACE));

  app.get('/api/modules/:topic', protect, async (request): Promise<GrammarTopicDetail> => {
    const { topic } = parse(GrammarTopicParamsSchema, request.params);
    return grammar.topic(request.auth.userId, topic);
  });

  app.post('/api/modules/start', protect, async (request): Promise<GrammarRoundState> => {
    const body = parse(GrammarStartRoundRequestSchema, request.body);
    return grammar.start(request.auth.userId, SURFACE, body);
  });

  app.post('/api/modules/answer', protect, async (request): Promise<GrammarAnswerResult> => {
    const { itemId, answer } = parse(GrammarAnswerRequestSchema, request.body);
    return grammar.answer(request.auth.userId, SURFACE, { itemId, answer });
  });

  app.post('/api/modules/reveal', protect, async (request): Promise<GrammarAnswerResult> => {
    const { itemId } = parse(GrammarRevealRequestSchema, request.body);
    return grammar.reveal(request.auth.userId, SURFACE, { itemId });
  });

  app.post('/api/modules/stop', protect, async (request): Promise<GrammarStopResult> => grammar.stop(request.auth.userId, SURFACE));

  // The vocabulary of a module. Words are copied into the user's cards (the only write), trained by the word training.
  app.get('/api/modules/:topic/words', protect, async (request): Promise<ModuleWordsResponse> => {
    const { topic } = parse(GrammarTopicParamsSchema, request.params);
    return grammar.words(request.auth.userId, topic);
  });

  app.post('/api/modules/:topic/words/add', protect, async (request): Promise<ModuleWordsAddResult> => {
    const { topic } = parse(GrammarTopicParamsSchema, request.params);
    const body = parse(ModuleWordsAddRequestSchema, request.body);
    return grammar.addWords(request.auth.userId, topic, body);
  });

  // The variant of a module (informal / official time): one setting per user and topic, the bot reads the same one.
  app.post('/api/modules/:topic/variant', protect, async (request): Promise<GrammarTopicDetail> => {
    const { topic } = parse(GrammarTopicParamsSchema, request.params);
    const { variant } = parse(GrammarVariantRequestSchema, request.body);
    return grammar.setVariant(request.auth.userId, topic, variant);
  });
}
