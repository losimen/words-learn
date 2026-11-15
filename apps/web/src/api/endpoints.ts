// One typed function per endpoint of the HTTP API (spec 7.3). Types only from @words/core — never a schema value.
import type {
  AddCardsRequest,
  AddCardsResult,
  AcceptRequest,
  AcceptResult,
  AnswerRequest,
  AnswerResult,
  AuthDevRequest,
  AuthLinkRequest,
  AuthResult,
  AuthTelegramRequest,
  CardPage,
  CardResponse,
  ConfigResponse,
  GrammarAnswerRequest,
  GrammarAnswerResult,
  GrammarRevealRequest,
  GrammarRoundState,
  GrammarStartRoundRequest,
  GrammarVariantRequest,
  GrammarStopResult,
  GrammarTopicDetail,
  GrammarTopicsResponse,
  HealthResponse,
  LastAddResponse,
  MeResponse,
  ModuleWordsAddRequest,
  ModuleWordsAddResult,
  ModuleWordsResponse,
  RevealRequest,
  SettingsResponse,
  Stats,
  StopResult,
  TrainingState,
  UndoAddRequest,
  UndoAddResult,
  UpdateCardRequest,
  UpdateSettingsRequest,
} from '@words/core';
import { apiFetch, type RequestOptions } from './client';

/** Routes that need no session: sent without the bearer token, and their 401 never triggers a re-login. */
const PUBLIC: RequestOptions = { token: null };

// ── meta ──
export const getHealth = (): Promise<HealthResponse> => apiFetch('GET', '/api/health', undefined, PUBLIC);
export const getConfig = (): Promise<ConfigResponse> => apiFetch('GET', '/api/config', undefined, PUBLIC);

// ── auth ──
export const authTelegram = (request: AuthTelegramRequest): Promise<AuthResult> => apiFetch('POST', '/api/auth/telegram', request, PUBLIC);
export const authLink = (request: AuthLinkRequest): Promise<AuthResult> => apiFetch('POST', '/api/auth/link', request, PUBLIC);
export const authDev = (request: AuthDevRequest): Promise<AuthResult> => apiFetch('POST', '/api/auth/dev', request, PUBLIC);
/** Ends the current session, or — with `token` — the session of that token (a session a link login replaced). */
export const logout = (token?: string): Promise<void> =>
  apiFetch('POST', '/api/auth/logout', undefined, token === undefined ? undefined : { token });
/** Revokes every session and unused login link of the user, this session included. */
export const logoutAll = (): Promise<void> => apiFetch('POST', '/api/auth/logout-all');
export const getMe = (): Promise<MeResponse> => apiFetch('GET', '/api/me');

// ── settings ──
export const updateSettings = (request: UpdateSettingsRequest): Promise<SettingsResponse> => apiFetch('PATCH', '/api/settings', request);

// ── cards ──
export interface ListCardsParams {
  query?: string;
  offset?: number;
  limit?: number;
}
export const listCards = (params: ListCardsParams = {}): Promise<CardPage> => {
  const search = new URLSearchParams();
  if (params.query) search.set('query', params.query);
  if (params.offset) search.set('offset', String(params.offset));
  if (params.limit !== undefined) search.set('limit', String(params.limit));
  const suffix = search.toString();
  return apiFetch('GET', suffix ? `/api/cards?${suffix}` : '/api/cards');
};
export const addCards = (request: AddCardsRequest): Promise<AddCardsResult> => apiFetch('POST', '/api/cards', request);
export const getLastAdd = (): Promise<LastAddResponse> => apiFetch('GET', '/api/cards/last-add');
export const undoAdd = (request: UndoAddRequest): Promise<UndoAddResult> => apiFetch('POST', '/api/cards/undo', request);
export const getCard = (id: number): Promise<CardResponse> => apiFetch('GET', `/api/cards/${id}`);
export const updateCard = (id: number, request: UpdateCardRequest): Promise<CardResponse> => apiFetch('PATCH', `/api/cards/${id}`, request);
export const deleteCard = (id: number): Promise<void> => apiFetch('DELETE', `/api/cards/${id}`);

// ── training ──
export const getTraining = (): Promise<TrainingState> => apiFetch('GET', '/api/training');
export const startTraining = (): Promise<TrainingState> => apiFetch('POST', '/api/training/start');
export const answer = (request: AnswerRequest): Promise<AnswerResult> => apiFetch('POST', '/api/training/answer', request);
export const reveal = (request: RevealRequest): Promise<AnswerResult> => apiFetch('POST', '/api/training/reveal', request);
export const acceptAnswer = (request: AcceptRequest): Promise<AcceptResult> => apiFetch('POST', '/api/training/accept', request);
export const stopTraining = (): Promise<StopResult> => apiFetch('POST', '/api/training/stop');

// ── modules (grammar) ──
export const getModuleTopics = (): Promise<GrammarTopicsResponse> => apiFetch('GET', '/api/modules');
export const getModuleTopic = (topic: string): Promise<GrammarTopicDetail> => apiFetch('GET', `/api/modules/${encodeURIComponent(topic)}`);
export const getModuleState = (): Promise<GrammarRoundState> => apiFetch('GET', '/api/modules/state');
export const startModuleRound = (request: GrammarStartRoundRequest): Promise<GrammarRoundState> => apiFetch('POST', '/api/modules/start', request);
export const answerModule = (request: GrammarAnswerRequest): Promise<GrammarAnswerResult> => apiFetch('POST', '/api/modules/answer', request);
export const revealModule = (request: GrammarRevealRequest): Promise<GrammarAnswerResult> => apiFetch('POST', '/api/modules/reveal', request);
export const stopModuleRound = (): Promise<GrammarStopResult> => apiFetch('POST', '/api/modules/stop');
/** The whole vocabulary of a module, in list order, each word with its status for this user. */
export const getModuleWords = (topic: string): Promise<ModuleWordsResponse> => apiFetch('GET', `/api/modules/${encodeURIComponent(topic)}/words`);
/** The variant (режим) of a module; the bot reads the same setting. Returns the module page in the new variant. */
export const setModuleVariant = (topic: string, request: GrammarVariantRequest): Promise<GrammarTopicDetail> =>
  apiFetch('POST', `/api/modules/${encodeURIComponent(topic)}/variant`, request);
/** `ids` absent = every word of the module that is still available. */
export const addModuleWords = (topic: string, request: ModuleWordsAddRequest): Promise<ModuleWordsAddResult> =>
  apiFetch('POST', `/api/modules/${encodeURIComponent(topic)}/words/add`, request);

// ── stats ──
export const getStats = (): Promise<Stats> => apiFetch('GET', '/api/stats');
