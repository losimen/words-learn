import { randomBytes, randomInt } from 'node:crypto';
import type { AppConfig } from '../config';
import type { Db, ServiceDeps, Services } from '../contracts';
import { createAuthService } from './auth';
import { createBotStateService } from './bot-state';
import { createCardsService } from './cards';
import { createGrammarService } from './grammar';
import { createSharedQueries } from './rows';
import { createStatsService } from './stats';
import { createTrainingService } from './training';
import { createSettingsService, createUserStore, createUsersService } from './users';

/**
 * Builds the seven services on one database connection. Every SQL statement is prepared here, once; the database
 * must therefore be migrated already (openDatabase does that).
 */
export function createServices(deps: ServiceDeps): Services {
  const queries = createSharedQueries(deps.db);
  const userStore = createUserStore(deps, queries);
  const cards = createCardsService(deps, queries);
  return {
    users: createUsersService(deps, queries, userStore),
    settings: createSettingsService(deps, queries),
    cards,
    training: createTrainingService(deps, queries, cards),
    grammar: createGrammarService(deps, queries, cards),
    stats: createStatsService(deps, queries),
    auth: createAuthService(deps, queries, userStore),
    botState: createBotStateService(deps),
  };
}

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Real clock and randomness for production. */
export function systemDeps(db: Db, config: AppConfig): ServiceDeps {
  return {
    db,
    config,
    clock: { now: () => Date.now() },
    rng: Math.random,
    randomToken: (bytes) => randomBytes(bytes).toString('base64url'),
    randomId: () => Array.from({ length: 10 }, () => ID_ALPHABET[randomInt(ID_ALPHABET.length)]).join(''),
    // «der Hund, die Hunde»: a German rule only.
    pluralRequired: config.foreignLang === 'de',
  };
}
