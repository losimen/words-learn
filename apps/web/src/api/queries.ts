// Server state: React Query keys, hooks and the cache updates that follow each mutation (spec 10.7).
import {
  QueryCache,
  QueryClient,
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import {
  GRAMMAR_COPY,
  LIST_PAGE_SIZE_WEB,
  type CardDto,
  type CardPage,
  type GrammarAnswerResult,
  type GrammarModuleCard,
  type GrammarRoundState,
  type GrammarTopicDetail,
  type MeResponse,
  type Mode,
  type ModuleWordCounts,
  type ModuleWordDto,
  type ModuleWordsAddRequest,
  type SettingsDto,
  type TrainingState,
  type UpdateCardRequest,
} from '@words/core';
import { toast } from '../components/Toast';
import { S } from '../strings';
import { ApiError } from './client';
import * as api from './endpoints';

export const keys = {
  config: ['config'] as const,
  me: ['me'] as const,
  training: ['training'] as const,
  /** prefix of every cached list: ['cards', query] */
  cards: ['cards'] as const,
  cardList: (query: string) => ['cards', query] as const,
  /** prefix of every single card opened in the card sheet: ['card', id] */
  cardDetails: ['card'] as const,
  card: (id: number) => ['card', id] as const,
  lastAdd: ['lastAdd'] as const,
  stats: ['stats'] as const,
  /** the module list: ['modules', 'topics'] */
  moduleTopics: ['modules', 'topics'] as const,
  /** prefix of every module page: ['modules', 'topic', id] */
  moduleTopicPrefix: ['modules', 'topic'] as const,
  moduleTopic: (id: string) => ['modules', 'topic', id] as const,
  /** the one round of the grammar surface (the server keeps at most one) */
  moduleState: ['modules', 'state'] as const,
  /** the words of one module: ['modules', 'words', id] (fetched when its list is opened) */
  moduleWords: (id: string) => ['modules', 'words', id] as const,
};

// ── errors ──
export function isApiError(error: unknown, code?: ApiError['code']): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

/** What an ErrorState says when a query failed and there is nothing cached to show. */
export function queryErrorText(error: unknown): string {
  if (isApiError(error, 'network')) return S.errors.network;
  if (isApiError(error, 'rate_limited')) return S.errors.rateLimited;
  return S.errors.loadFailed;
}

/** The toast of a failed mutation, unless the screen has a more specific text for the code. */
export function mutationErrorText(error: unknown): string {
  if (isApiError(error, 'network')) return S.errors.network;
  if (isApiError(error, 'rate_limited')) return S.errors.rateLimited;
  return S.errors.generic;
}

/** Shows the toast of a failed mutation. An expired session is not reported here: the auth provider handles it. */
export function reportMutationError(error: unknown): void {
  if (!isApiError(error, 'unauthorized')) toast.error(mutationErrorText(error));
}

// ── client ──
export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      // A failed refetch keeps the cached data on screen and says so in a toast (10.8).
      onError: (error, query) => {
        if (query.state.data === undefined || query.meta?.silent === true || isApiError(error, 'unauthorized')) return;
        toast.error(queryErrorText(error));
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 5_000,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        // Requests are always sent: an offline request fails with code 'network' and is shown as such,
        // instead of waiting silently for the browser to come back online.
        networkMode: 'always',
        retry: (count, error) => isApiError(error, 'network') && count < 2,
      },
      mutations: { retry: false, networkMode: 'always' },
    },
  });
}

// ── queries ──
const CONFIG_POLL_INTERVAL_MS = 5_000;

export interface ConfigQueryOptions {
  /** Landing: while the bot is unknown, ask again every 5 s until this instant (Unix ms). */
  pollUntil?: number;
}

export function useConfigQuery(options: ConfigQueryOptions = {}) {
  const { pollUntil } = options;
  return useQuery({
    queryKey: keys.config,
    queryFn: api.getConfig,
    staleTime: Infinity,
    meta: { silent: true },
    // The bot may be disabled or still starting right after a deploy: a screen that needs it asks again when it
    // opens (unless the answer is only moments old).
    refetchOnMount: (query) =>
      query.state.data?.botUsername == null && Date.now() - query.state.dataUpdatedAt >= CONFIG_POLL_INTERVAL_MS ? 'always' : false,
    refetchInterval: (query) =>
      pollUntil !== undefined && query.state.data?.botUsername == null && Date.now() < pollUntil ? CONFIG_POLL_INTERVAL_MS : false,
  });
}

/** The signed-in user and their settings; seeded by the auth provider, refreshed on focus (the mode may change in the bot). */
export function useMeQuery() {
  return useQuery({ queryKey: keys.me, queryFn: api.getMe });
}

export function useTrainingQuery() {
  return useQuery({ queryKey: keys.training, queryFn: api.getTraining, refetchOnMount: 'always' });
}

export interface CardList {
  /** all loaded pages, de-duplicated by id (a card added meanwhile shifts the offsets by one) */
  items: CardDto[];
  /** number of cards matching the query on the server */
  total: number;
  /** the query as the server applied it */
  query: string;
}

export function flattenCardPages(data: InfiniteData<CardPage>): CardList {
  const seen = new Set<number>();
  const items: CardDto[] = [];
  for (const page of data.pages) {
    for (const card of page.items) {
      if (seen.has(card.id)) continue;
      seen.add(card.id);
      items.push(card);
    }
  }
  const last = data.pages[data.pages.length - 1];
  return { items, total: last?.total ?? 0, query: last?.query ?? '' };
}

/**
 * The word list, 30 per page, newest first. `fetchNextPage()` asks with offset = items loaded so far.
 * While another search is on its way the previous list stays on screen (`isPlaceholderData`), so typing in the
 * search field does not flash a skeleton at every pause.
 */
export function useCardsQuery(query: string) {
  return useInfiniteQuery({
    queryKey: keys.cardList(query),
    queryFn: ({ pageParam }) => api.listCards({ query, offset: pageParam, limit: LIST_PAGE_SIZE_WEB }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
      return lastPage.items.length > 0 && loaded < lastPage.total ? loaded : undefined;
    },
    select: flattenCardPages,
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  });
}

/**
 * One card for the card sheet: shown at once from the list row (`initial`), then refreshed from the server.
 * Nothing is kept once the sheet is closed: the next opening starts from the row again, which may be newer than
 * what an earlier visit left behind.
 */
export function useCardQuery(id: number | null, initial?: CardDto) {
  return useQuery({
    queryKey: keys.card(id ?? 0),
    queryFn: () => api.getCard(id ?? 0).then((response) => response.card),
    enabled: id !== null,
    initialData: initial,
    initialDataUpdatedAt: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    // A failed refresh is not worth a toast: the sheet keeps showing the card as the list has it.
    meta: { silent: true },
  });
}

export function useLastAddQuery() {
  return useQuery({
    queryKey: keys.lastAdd,
    queryFn: () => api.getLastAdd().then((response) => response.lastAdd),
    refetchOnMount: 'always',
  });
}

export function useStatsQuery() {
  return useQuery({ queryKey: keys.stats, queryFn: api.getStats, refetchOnMount: 'always' });
}

export function useModuleTopicsQuery() {
  return useQuery({ queryKey: keys.moduleTopics, queryFn: api.getModuleTopics, refetchOnMount: 'always' });
}

export function useModuleTopicQuery(topic: string) {
  return useQuery({ queryKey: keys.moduleTopic(topic), queryFn: () => api.getModuleTopic(topic), refetchOnMount: 'always' });
}

export function useModuleStateQuery() {
  return useQuery({ queryKey: keys.moduleState, queryFn: api.getModuleState, refetchOnMount: 'always' });
}

/** The words of a module. Read only while its list is open: `enabled` is false until then. */
export function useModuleWordsQuery(topic: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.moduleWords(topic),
    queryFn: () => api.getModuleWords(topic).then((response) => response.words),
    enabled,
    refetchOnMount: 'always',
  });
}

// ── cache updates (the "after success" column of 10.7) ──
function invalidate(client: QueryClient, queryKeys: ReadonlyArray<readonly unknown[]>, refetchType?: 'none'): void {
  for (const queryKey of queryKeys) void client.invalidateQueries({ queryKey, refetchType });
}

/** After add / undo / delete: the list, the undo banner, the statistics and the trainer's counts have changed. */
export function invalidateCards(client: QueryClient): void {
  invalidate(client, [keys.cards, keys.lastAdd, keys.stats, keys.training]);
}

/** After an edit: the card is replaced wherever it is cached; the trainer may still hold its old text. */
export function replaceCard(client: QueryClient, card: CardDto): void {
  client.setQueriesData<InfiniteData<CardPage>>({ queryKey: keys.cards }, (data) =>
    data === undefined
      ? data
      : { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map((item) => (item.id === card.id ? card : item)) })) },
  );
  client.setQueryData(keys.card(card.id), card);
  invalidate(client, [keys.training]);
}

/** After a mode change: stages, statistics and the queue depend on the mode. */
export function applySettings(client: QueryClient, settings: SettingsDto): void {
  client.setQueryData<MeResponse>(keys.me, (me) => (me === undefined ? me : { ...me, settings }));
  invalidate(client, [keys.cards, keys.cardDetails, keys.stats, keys.training]);
}

/** After start / answer / reveal / stop: the returned state is the truth; lists and statistics are merely outdated. */
export function writeTrainingState(client: QueryClient, state: TrainingState): void {
  client.setQueryData(keys.training, state);
  // a word answer or start ends a module round on the server, so the cached round is outdated too
  invalidate(client, [keys.stats, keys.cards, keys.cardDetails, keys.moduleState], 'none');
}

/** After a module answer, reveal or stop: the round state is the returned one; statistics and the module pages are outdated. */
function writeModuleState(client: QueryClient, state: GrammarRoundState): void {
  client.setQueryData(keys.moduleState, state);
  invalidate(client, [keys.stats, keys.moduleTopics, keys.moduleTopicPrefix], 'none');
}

// ── module mutations ──
/** Starting a module round ends the word session on the server: the training state is refetched when it is read next. */
export function useStartModuleRound() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.startModuleRound,
    onSuccess: (state) => {
      client.setQueryData(keys.moduleState, state);
      void client.invalidateQueries({ queryKey: keys.training, refetchType: 'none' });
    },
  });
}

/** Answer and reveal: both return the round state after the item (the next prompt is in it). */
function useModuleVerdict<TInput>(mutationFn: (input: TInput) => Promise<GrammarAnswerResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result) => writeModuleState(client, result.state),
    // the round may have moved on without this screen: the state is read again
    onError: () => void client.invalidateQueries({ queryKey: keys.moduleState }),
  });
}

export function useModuleAnswer() {
  return useModuleVerdict(api.answerModule);
}

export function useModuleReveal() {
  return useModuleVerdict(api.revealModule);
}

/**
 * Switches the variant (режим) of a module. The response is the module page in the new variant; the module list shows
 * the progress of the variant, so it is read again. An open round keeps the variant it started with.
 */
export function useSetModuleVariant(topic: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (variant: string) => api.setModuleVariant(topic, { variant }),
    onSuccess: (detail) => {
      client.setQueryData(keys.moduleTopic(topic), detail);
      invalidate(client, [keys.moduleTopics]);
    },
    onError: reportMutationError,
  });
}

/** The counts of a module's words as the server defines them: `added` includes the learned ones. */
export function moduleWordCounts(words: readonly ModuleWordDto[]): ModuleWordCounts {
  return {
    total: words.length,
    added: words.filter((word) => word.status !== 'available').length,
    learned: words.filter((word) => word.status === 'learned').length,
  };
}

/**
 * Copies module words into the user's cards (`{}` = every available one, `{ids}` = those). The response is the whole
 * list again: it replaces the cached words, and the counts of the module card and of the module page follow from it.
 * The new cards are a normal add batch, so the undo banner of the words screen offers «Скасувати» (the lastAdd query
 * is refreshed with the cards). A toast says how many were added; when nothing was, the bulk text says so.
 */
export function useAddModuleWords(topic: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (request: ModuleWordsAddRequest) => api.addModuleWords(topic, request),
    onSuccess: (result, request) => {
      const counts = moduleWordCounts(result.words);
      client.setQueryData(keys.moduleWords(topic), result.words);
      client.setQueryData<GrammarTopicDetail>(keys.moduleTopic(topic), (data) => (data === undefined ? data : { ...data, words: counts }));
      client.setQueryData<{ topics: GrammarModuleCard[] }>(keys.moduleTopics, (data) =>
        data === undefined ? data : { topics: data.topics.map((card) => (card.id === topic ? { ...card, words: counts } : card)) },
      );
      invalidate(client, [keys.moduleTopics, keys.moduleTopicPrefix]);
      invalidateCards(client);
      if (result.added > 0) toast.show(GRAMMAR_COPY.wordsAdded(result.added));
      else if (request.ids === undefined) toast.show(GRAMMAR_COPY.wordsAllAdded);
    },
    // the server may have added some of them before failing: the list is read again
    onError: (error) => {
      reportMutationError(error);
      void client.invalidateQueries({ queryKey: keys.moduleWords(topic) });
    },
  });
}

export function useStopModuleRound() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.stopModuleRound,
    onSuccess: (result) => writeModuleState(client, result.state),
  });
}

// ── mutations ──
export function useAddCards() {
  const client = useQueryClient();
  return useMutation({ mutationFn: api.addCards, onSuccess: () => invalidateCards(client) });
}

/**
 * Undo of one add batch, with its toasts — the same wherever the undo is offered: the banner above the list, the
 * result panel of a bulk add and the toast after a single add. The toasts are options of the mutation, not of one
 * `mutate()` call, because that toast outlives the form that showed it.
 * The undo banner is refreshed whatever the outcome (an `undo_unavailable` batch is gone).
 */
export function useUndoAdd() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (batchId: number) => api.undoAdd({ batchId }),
    onSuccess: (result) => {
      invalidateCards(client);
      toast.show(S.words.undone(result.removed));
    },
    onError: (error) => {
      invalidate(client, [keys.lastAdd]);
      if (isApiError(error, 'undo_unavailable')) toast.show(S.words.undoUnavailable);
      else reportMutationError(error);
    },
  });
}

export function useUpdateCard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: number; changes: UpdateCardRequest }) => api.updateCard(input.id, input.changes).then((response) => response.card),
    onSuccess: (card) => replaceCard(client, card),
  });
}

/**
 * The cached copy of the deleted card is left to the garbage collector: removing it here, while the card sheet that
 * shows it is still mounted, would make that sheet ask the server for a card that has just been deleted.
 */
export function useDeleteCard() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (id: number) => api.deleteCard(id), onSuccess: () => invalidateCards(client) });
}

/**
 * A read of ['me'] that is on its way while the mode is being changed (the screen has just opened, the window got
 * the focus) may carry the old mode and arrive last: it is dropped, so the saved choice is not put back.
 */
export function useSetMode() {
  const client = useQueryClient();
  const dropReads = (): Promise<void> => client.cancelQueries({ queryKey: keys.me });
  return useMutation({
    mutationFn: (mode: Mode) => api.updateSettings({ mode }).then((response) => response.settings),
    onMutate: dropReads,
    onSuccess: async (settings) => {
      await dropReads();
      applySettings(client, settings);
    },
  });
}

/**
 * A training request and a refetch of ['training'] must not race: the mutation's answer is the newer truth. Reads
 * that are on their way are dropped both when the request is sent and when its answer is written.
 */
function useTrainingMutation<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
  stateOf: (result: TResult) => TrainingState,
  options: { resendOnce?: boolean } = {},
) {
  const client = useQueryClient();
  const dropReads = (): Promise<void> => client.cancelQueries({ queryKey: keys.training });
  return useMutation({
    mutationFn,
    onMutate: dropReads,
    onSuccess: async (result) => {
      await dropReads();
      writeTrainingState(client, stateOf(result));
    },
    // answer and reveal are idempotent per questionId: after a network failure the same payload is sent once more.
    retry: options.resendOnce ? (failures, error) => isApiError(error, 'network') && failures < 1 : false,
    retryDelay: 1_000,
  });
}

export function useStartTraining() {
  return useTrainingMutation<void, TrainingState>(api.startTraining, (state) => state);
}

export function useAnswer() {
  return useTrainingMutation(api.answer, (result) => result.state, { resendOnce: true });
}

export function useReveal() {
  return useTrainingMutation(api.reveal, (result) => result.state, { resendOnce: true });
}

/** «Мій переклад теж правильний»: idempotent per questionId like answer and reveal. */
export function useAcceptAnswer() {
  return useTrainingMutation(api.acceptAnswer, (result) => result.state, { resendOnce: true });
}

export function useStopTraining() {
  return useTrainingMutation<void, Awaited<ReturnType<typeof api.stopTraining>>>(api.stopTraining, (result) => result.state);
}
