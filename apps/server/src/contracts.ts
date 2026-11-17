// Contracts between the server modules. Written by FOUNDATION, final: no other role edits this file.
// Every service method is SYNCHRONOUS (better-sqlite3 is synchronous) and throws AppError for expected failures.
import type Database from 'better-sqlite3';
import type { FastifyBaseLogger, FastifyInstance } from 'fastify';
import type {
  AddCardsResult,
  AcceptResult,
  AnswerResult,
  AuthResult,
  CardDto,
  CardPage,
  GrammarAnswerResult,
  GrammarRoundState,
  GrammarStartRoundRequest,
  GrammarStopResult,
  GrammarTopicDetail,
  GrammarTopicsResponse,
  LastAdd,
  ModuleWordsAddRequest,
  ModuleWordsAddResult,
  ModuleWordsResponse,
  Mode,
  ModuleWordSplit,
  WordPack,
  SettingsDto,
  Stats,
  StopResult,
  Surface,
  TrainingState,
  UndoAddResult,
  UserDto,
} from '@words/core';
import type { AppConfig, BotMode } from './config';

export type Db = Database.Database;

/** Minimal logger; a pino logger satisfies it. Call as log.info({ ...fields }, 'message') or log.info('message'). */
export interface Logger {
  debug(obj: unknown, msg?: string): void;
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
}

export interface Clock {
  /** Unix epoch milliseconds. */
  now(): number;
}

export interface ServiceDeps {
  db: Db;
  config: AppConfig;
  clock: Clock;
  /** Float in [0, 1). Production: Math.random. */
  rng: () => number;
  /** `bytes` random bytes as base64url (32 bytes -> 43 characters). Production: crypto.randomBytes. */
  randomToken: (bytes: number) => string;
  /** 10 characters of [a-z0-9]; ids of training questions. */
  randomId: () => string;
  /**
   * A German noun must be added and edited with its plural («der Hund, die Hunde»; core missingPlural). Production: true.
   * Off in the test harness by default, whose fixtures predate the rule; the tests of the rule switch it on.
   */
  pluralRequired?: boolean;
}

// ───────────── users & settings ─────────────

export interface TelegramProfile {
  id: number;
  firstName: string;
  username?: string | null;
  languageCode?: string | null;
}

export interface UsersService {
  /**
   * Creates the user on first contact, otherwise refreshes first_name / username / language_code when they changed.
   * `timezone` (when valid) is stored for new AND existing users; an invalid value is ignored.
   */
  upsertFromTelegram(profile: TelegramProfile, opts?: { timezone?: string }): UserDto;
  /** @throws AppError('not_found') */
  get(userId: number): UserDto;
}

export interface SettingsService {
  get(userId: number): SettingsDto;
  /** Changes the mode for both surfaces. Does not touch active training sessions. */
  setMode(userId: number, mode: Mode): SettingsDto;
}

// ───────────── cards ─────────────

export type AddCardsInput = { kind: 'text'; text: string } | { kind: 'pair'; foreign: string; native: string };

/** One module word to put into the user's cards: its id and the two sides as they are in the content. */
export interface ModuleCardInput {
  moduleWordId: string;
  foreign: string;
  native: string;
}

/** What addModuleWords did: new cards (one batch, undoable) and the words that were already the user's. */
export interface ModuleCardsOutcome {
  added: number;
  alreadyHad: number;
  /** the add batch of the new cards; null when nothing was inserted */
  batchId: number | null;
}

export interface ListCardsParams {
  /** raw search query; '' or undefined = all cards */
  query?: string;
  /** default 0 */
  offset?: number;
  /** default LIST_PAGE_SIZE_WEB, clamped to 1..MAX_LIST_LIMIT */
  limit?: number;
}

export interface CardsService {
  /** Never throws for bad lines: they are reported in the result. */
  add(userId: number, input: AddCardsInput): AddCardsResult;
  /** The user's most recent add batch when it can still be undone, otherwise null. */
  getLastAdd(userId: number): LastAdd | null;
  /**
   * Undoes that batch: any batch of the user that is not undone yet and is younger than UNDO_WINDOW_MS, not only the newest.
   * @throws AppError('undo_unavailable')
   */
  undoAdd(userId: number, batchId: number): UndoAddResult;
  list(userId: number, params?: ListCardsParams): CardPage;
  /** @throws AppError('not_found') */
  get(userId: number, cardId: number): CardDto;
  /**
   * @throws AppError('not_found')
   * @throws AppError('validation', _, CardFieldErrorDetails)
   * @throws AppError('duplicate', _, DuplicateCardDetails)
   */
  update(userId: number, cardId: number, patch: { foreign?: string; native?: string }): CardDto;
  /** Deletes the card and returns it as it was. @throws AppError('not_found') */
  remove(userId: number, cardId: number): CardDto;
  /**
   * Puts module words into the user's cards, as one add batch (undoable with undoAdd like any add). A word the user
   * already has (a card linked to it) counts as alreadyHad; an identical card of the user is linked to the word and
   * counts as alreadyHad too, so no duplicate is made. Atomic: the cards limit throws and changes nothing.
   * @throws AppError('validation') when the cards limit would be exceeded
   */
  addModuleWords(userId: number, words: readonly ModuleCardInput[]): ModuleCardsOutcome;
  /**
   * Startup step for the module words split into one meaning each (MODULE_WORD_SPLITS). For every user that has not had
   * it yet, in ONE transaction: a card linked to the old word whose text is still the old combined text is renamed to
   * the first meaning (same card, same progress); when an identical card of the user already exists, the link moves to
   * that card and the old card stays as the user's own card (no progress is lost); the other meanings are added as
   * linked cards in one batch, or linked to an identical card. A user is marked done, so a second run changes nothing.
   */
  reconcileModuleSplits(splits: readonly ModuleWordSplit[]): ModuleSplitsOutcome;
  /**
   * Startup step for WORD_PACKS. Every user that has not had a pack yet gets its words as new cards, one add batch per
   * pack, in ONE transaction. A card of the user with the same translation and the noun written without its article or
   * with another one takes the pack's text instead (same card, same progress), so that no twin accepts the word without
   * its gender. Identical cards stay; at the cards limit the rest of the pack is left out. A user is marked done, so a
   * deleted card does not come back; a user who signs up later gets the pack at the next start.
   */
  reconcileWordPacks(packs: readonly WordPack[]): WordPacksOutcome;
}

/** What reconcileModuleSplits did: users it visited (not marked before), renamed and merged cards, added and linked cards. */
export interface ModuleSplitsOutcome {
  users: number;
  renamed: number;
  merged: number;
  added: number;
  linked: number;
}

/** What reconcileWordPacks did: (user, pack) pairs it visited, new cards, cards that got the article, cards already identical. */
export interface WordPacksOutcome {
  visits: number;
  added: number;
  corrected: number;
  alreadyHad: number;
}

// ───────────── training ─────────────

export interface TrainingService {
  /**
   * Current state; never starts a session. Repairs a session whose asked card was deleted.
   * A session that has been idle for more than TRAINING_IDLE_MS has ended: its row is removed and the state is 'idle'.
   */
  getState(userId: number, surface: Surface): TrainingState;
  /** Starts a session, or returns the current question of the active one (idempotent). 'idle' when there are no cards. */
  start(userId: number, surface: Surface): TrainingState;
  /**
   * Checks the answer to the question `questionId`, updates progress and statistics, asks the next question.
   * Idempotent per question: a repeated call for the question that was answered last returns the recorded outcome
   * with `replayed: true` and writes nothing.
   * @throws AppError('no_session', _, NoSessionDetails) | AppError('stale_question')
   */
  answer(userId: number, surface: Surface, input: { questionId: string; answer: string }): AnswerResult;
  /** "Don't know": counts as wrong, returns the canonical answer and the next question. Same replay rule and errors as answer(). */
  reveal(userId: number, surface: Surface, input: { questionId: string }): AnswerResult;
  /**
   * «Мій переклад теж правильний»: the typed answer to `questionId`, the question answered last, was right after all.
   * Its card gets a synonym card with the answer as the other side (CardsService.add; an identical card is reused),
   * and the answer is graded again as correct: progress, statistics and session counters as if it had been correct.
   * A repeated call returns the accepted outcome with `replayed: true` and writes nothing.
   * @throws AppError('no_session', _, NoSessionDetails) | AppError('stale_question') when it is not the question answered
   *   last, its answer was correct or revealed, or its card was deleted | AppError('validation') at the cards limit
   */
  accept(userId: number, surface: Surface, input: { questionId: string }): AcceptResult;
  /** Ends the session of this surface. Never throws when there is none. */
  stop(userId: number, surface: Surface): StopResult;
}

// ───────────── grammar modules ─────────────

export interface GrammarService {
  /** Every topic with the progress, the weakest forms and the word counts of the user. */
  topics(userId: number): GrammarTopicsResponse;
  /** @throws AppError('not_found') for an unknown topic */
  topic(userId: number, topicId: string): GrammarTopicDetail;
  /** The vocabulary of the topic with the status of each word for the user, in list order. @throws AppError('not_found') */
  words(userId: number, topicId: string): ModuleWordsResponse;
  /**
   * Adds module words to the user's cards (CardsService.addModuleWords): the given ids, or every 'available' word.
   * @throws AppError('not_found') for an unknown topic
   * @throws AppError('validation') for an id that is not a word of the topic, or the cards limit
   */
  addWords(userId: number, topicId: string, input: ModuleWordsAddRequest): ModuleWordsAddResult;
  /**
   * The round of that surface. An idle round, or one that has not moved for GRAMMAR_ROUND_IDLE_MS, is 'idle'
   * (an expired row is removed).
   */
  state(userId: number, surface: Surface): GrammarRoundState;
  /**
   * Starts a round of that surface, replacing its previous round, and ends the word training session of that surface.
   * A mistakes or weak round with nothing to ask is 'idle' (and nothing is started). Without `mode`: 'continue'.
   * @throws AppError('not_found') for an unknown topic or exercise
   */
  start(userId: number, surface: Surface, input: GrammarStartRoundRequest): GrammarRoundState;
  /**
   * Checks the answer to `itemId`, the current item of the round. Only the first attempt of an item is recorded
   * (grammar_attempts and daily_stats).
   * @throws AppError('no_session', _, NoSessionDetails) | AppError('stale_question')
   */
  answer(userId: number, surface: Surface, input: { itemId: string; answer: string }): GrammarAnswerResult;
  /** «Не знаю»: a wrong answer with the expected form. Same errors as answer(). */
  reveal(userId: number, surface: Surface, input: { itemId: string }): GrammarAnswerResult;
  /** Ends the round of that surface. Never throws when there is none. */
  stop(userId: number, surface: Surface): GrammarStopResult;
  /**
   * Sets the variant (режим) of a module for the user, on both surfaces; an open round keeps the variant it started
   * with. Returns the topic detail in the new variant.
   * @throws AppError('not_found') for an unknown topic · AppError('validation') for a variant the topic does not have
   */
  setVariant(userId: number, topicId: string, variant: string): GrammarTopicDetail;
}

export interface StatsService {
  get(userId: number): Stats;
}

// ───────────── auth ─────────────

export type SessionKind = 'miniapp' | 'browser' | 'dev';

export interface AuthContext {
  userId: number;
  kind: SessionKind;
  tokenHash: string;
}

export interface LoginLink {
  /** the one-time token itself (also embedded in `url`) */
  token: string;
  /** `${config.publicUrl}${WEB_BASE_PATH}login#token=${token}` */
  url: string;
  expiresAt: number;
}

export interface AuthOptions {
  /** IANA zone reported by the client; stored on the user when valid */
  timezone?: string;
}

export interface AuthService {
  /** @throws AppError('unavailable') without a bot token; AppError('unauthorized') for invalid/stale initData */
  loginWithInitData(initData: string, opts?: AuthOptions): AuthResult;
  /** Issues a new one-time link and invalidates every earlier link of the user. */
  issueLoginLink(userId: number): LoginLink;
  /** Single use. @throws AppError('unauthorized') when unknown, used or expired */
  loginWithLinkToken(token: string, opts?: AuthOptions): AuthResult;
  /** @throws AppError('not_found') unless config.devAuth */
  loginDev(opts?: AuthOptions): AuthResult;
  /** Resolves a bearer token; null when unknown, expired, older than SESSION_MAX_AGE_MS, or a dev session while devAuth is off. Slides the expiry. */
  authenticate(bearerToken: string): AuthContext | null;
  /** Idempotent. */
  logout(bearerToken: string): void;
  /** "Sign out everywhere": deletes every session and every login token of the user; returns the number of sessions deleted. */
  revokeAll(userId: number): number;
  /** Deletes expired sessions and dead login tokens; returns the number of deleted rows. */
  purgeExpired(): number;
}

// ───────────── bot conversation state ─────────────

export type PendingInput =
  | { kind: 'search_query'; messageId: number | null }
  | { kind: 'edit_foreign' | 'edit_native'; cardId: number; messageId: number | null };

export interface BotListView {
  /** '' when the user never opened a list */
  ctx: string;
  /** raw query; '' = all cards */
  query: string;
  offset: number;
}

export interface BotState {
  /** null when nothing is pending or the pending step has expired */
  pending: (PendingInput & { expiresAt: number }) | null;
  /** a pending step whose time ran out and that was not cleared yet; null otherwise. Never set together with `pending`. */
  expiredPending: PendingInput | null;
  list: BotListView;
  /** message id of the latest training prompt that still carries buttons; null = no message has live training buttons */
  promptMessageId: number | null;
  /** id of the question whose prompt was last DELIVERED to the chat; null = none since the session started */
  promptQuestionId: string | null;
  /** message id of the FIRST prompt delivered for promptQuestionId: a text with a smaller message_id was typed before the user saw that question */
  promptFirstMessageId: number | null;
  /** item id of the grammar prompt delivered last; null = none */
  grammarItemId: string | null;
  /** message that carries the buttons of that grammar prompt; null = none */
  grammarMessageId: number | null;
  /** the record mode (режим запису) is on: its expiry is later than now */
  recording: boolean;
}

export interface BotStateService {
  get(userId: number): BotState;
  /** Replaces any previous pending step; expires PENDING_TTL_MS from now. */
  setPending(userId: number, pending: PendingInput): void;
  /** Clears an active or an expired pending step. */
  clearPending(userId: number): void;
  setList(userId: number, list: BotListView): void;
  /**
   * Call only AFTER the prompt message was sent successfully. `messageId` now carries the training buttons.
   * When `questionId` differs from the stored one, it becomes promptQuestionId and `messageId` its first message;
   * a re-sent prompt of the same question keeps promptFirstMessageId.
   */
  setPrompt(userId: number, messageId: number, questionId: string): void;
  /** 'buttons': the prompt message lost its keyboard, the question binding stays. 'all': also forget the question (session stopped). */
  clearPrompt(userId: number, scope: 'buttons' | 'all'): void;
  /** Call only AFTER the grammar prompt was sent; null/null forgets it. */
  setGrammarPrompt(userId: number, itemId: string | null, messageId: number | null): void;
  /** Turns the record mode on (or restarts it): 0 cards so far, expires RECORD_TTL_MS from now. */
  startRecording(userId: number): void;
  /** One recorded message: adds `added` to the count (0 is allowed) and extends the expiry. */
  recordAdded(userId: number, added: number): void;
  /** Turns the record mode off. Returns the cards added since it started, or null when it was not on. */
  stopRecording(userId: number): number | null;
}

export interface Services {
  users: UsersService;
  settings: SettingsService;
  cards: CardsService;
  training: TrainingService;
  grammar: GrammarService;
  stats: StatsService;
  auth: AuthService;
  botState: BotStateService;
}

// ───────────── module entry points (each is implemented by exactly one role) ─────────────

/** apps/server/src/db/database.ts — `export function openDatabase`. Applies pragmas and pending migrations. */
export type OpenDatabase = (path: string) => Db;

/** apps/server/src/services/index.ts — `export function createServices`. */
export type CreateServices = (deps: ServiceDeps) => Services;

/** Renders an SVG (a clock dial) to PNG bytes for the bot; apps/server/src/bot/clock-image.ts. */
export interface ClockImageRenderer {
  render(svg: string): Uint8Array;
}

export interface BotDeps {
  /** config.botToken is non-null whenever a runtime is created */
  config: AppConfig;
  services: Services;
  logger: Logger;
  /** the dial images of «Годинник»; absent = the bot describes the hands in text */
  clockImage?: ClockImageRenderer;
}

export interface BotRuntime {
  readonly mode: BotMode;
  /** @username without '@' once getMe has succeeded; null before that */
  username(): string | null;
  /**
   * Non-blocking. Initialises the bot (getMe), configures it (commands, menu button, descriptions) and starts receiving
   * updates: a long-polling loop, or setWebhook plus a periodic self-check in webhook mode. Retries with backoff on
   * failures. Never throws.
   */
  launch(): void;
  /** Constant-time comparison with config.webhookSecret. */
  verifyWebhookSecret(header: string | undefined): boolean;
  /** Webhook mode: hands one update to the bot. false = getMe has not succeeded yet (answer 503). Never throws. */
  acceptWebhookUpdate(update: unknown): boolean;
  /** Stops polling and the self-check and waits (max 5 s) for running handlers; resolves false when they did not finish in time. Does NOT delete the webhook. */
  stop(): Promise<boolean>;
}

/** apps/server/src/bot/index.ts — `export function createBotRuntime`. */
export type CreateBotRuntime = (deps: BotDeps) => BotRuntime;

export interface HttpDeps {
  config: AppConfig;
  services: Services;
  /** null = bot disabled */
  bot: BotRuntime | null;
  /** pino instance for request logging; omitted in tests (logging off) */
  logger?: FastifyBaseLogger;
  /** directory of the built web app; null = do not serve static files */
  webDist: string | null;
  /**
   * Other tenants served by the server of this app (main.ts: the English one). A request under `/api<prefix>/` or
   * `/web<prefix>/` goes to that tenant's app with the prefix cut off; everything else stays here.
   */
  mounts?: readonly HttpMount[];
}

/** A tenant's app (built, ready, never listening) and its path segment, e.g. '/en'. */
export interface HttpMount {
  prefix: string;
  app: FastifyInstance;
}

/** apps/server/src/http/app.ts — `export function buildApp`. Does not listen. */
export type BuildApp = (deps: HttpDeps) => Promise<FastifyInstance>;
