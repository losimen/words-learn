// Row types, row -> DTO mappers and the queries shared by several services (cards with their progress, items, counts).
// The snake_case of SQL meets the camelCase of the DTOs only in this file.
import { UNDO_WINDOW_MS, cardStage, directionsForMode, isSentence } from '@words/core';
import type {
  CardDto,
  CardProgress,
  DayStat,
  Direction,
  DirectionProgress,
  LastAdd,
  Mode,
  ProgressState,
  Question,
  ScheduleItem,
  SessionCounters,
  SettingsDto,
  Surface,
  Tier,
  TrainingCounts,
  UserDto,
} from '@words/core';
import type { AuthContext, BotState, Db, PendingInput, SessionKind } from '../contracts';
import { AppError } from '../errors';

// ───────────── rows ─────────────

export interface UserRow {
  id: number;
  first_name: string;
  username: string | null;
  language_code: string | null;
  foreign_lang: string;
  native_lang: string;
  mode: Mode;
  timezone: string;
  created_at: number;
  updated_at: number;
}

/** A card together with its two progress rows (`f_*` = foreign_to_native, `n_*` = native_to_foreign; NULL = never asked). */
export interface CardRow {
  id: number;
  foreign_text: string;
  native_text: string;
  foreign_key: string;
  native_key: string;
  batch_id: number | null;
  /** the module word this card is the copy of; null for a card the user typed */
  module_word_id: string | null;
  created_at: number;
  updated_at: number;
  f_box: number | null;
  f_seen: number | null;
  f_due: number | null;
  n_box: number | null;
  n_seen: number | null;
  n_due: number | null;
}

/** An add batch with the number of its cards that still exist. */
export interface BatchRow {
  id: number;
  created_at: number;
  undone_at: number | null;
  remaining: number;
}

export interface ProgressRow {
  box: number;
  due_at: number;
  seen_count: number;
  correct_count: number;
  almost_count: number;
  wrong_count: number;
  last_seen_at: number;
}

export interface SessionRow {
  user_id: number;
  surface: Surface;
  question_id: string;
  card_id: number | null;
  direction: Direction;
  tier: Tier;
  practice_started: number;
  asked_at: number;
  recent_card_ids: string;
  answered: number;
  correct: number;
  almost: number;
  wrong: number;
  last_question_id: string | null;
  last_outcome: string | null;
  /** JSON LastReview: what the answer of last_question_id replaced (migration 6) */
  last_review: string | null;
  started_at: number;
  updated_at: number;
}

export interface DayRow {
  day: string;
  answers: number;
  correct: number;
  almost: number;
  wrong: number;
}

export interface AuthSessionRow {
  token_hash: string;
  user_id: number;
  kind: SessionKind;
  created_at: number;
  last_used_at: number;
  expires_at: number;
}

export interface LoginTokenRow {
  token_hash: string;
  user_id: number;
  created_at: number;
  expires_at: number;
  used_at: number | null;
}

export interface BotStateRow {
  user_id: number;
  pending_kind: PendingInput['kind'] | null;
  pending_card_id: number | null;
  pending_message_id: number | null;
  pending_expires_at: number | null;
  list_ctx: string;
  list_query: string;
  list_offset: number;
  prompt_message_id: number | null;
  prompt_question_id: string | null;
  prompt_first_message_id: number | null;
  grammar_item_id: string | null;
  grammar_message_id: number | null;
  record_until: number | null;
  record_count: number;
  updated_at: number;
}

// ───────────── row -> DTO ─────────────

export function toUserDto(row: UserRow): UserDto {
  return {
    id: row.id,
    firstName: row.first_name,
    username: row.username,
    foreignLang: row.foreign_lang,
    nativeLang: row.native_lang,
    timezone: row.timezone,
  };
}

export function toSettingsDto(row: UserRow): SettingsDto {
  return { mode: row.mode };
}

function directionProgress(box: number | null, seen: number | null, dueAt: number | null): DirectionProgress | null {
  return box === null || seen === null || dueAt === null ? null : { box, seen, dueAt };
}

export function progressOf(row: CardRow): CardProgress {
  return {
    foreign_to_native: directionProgress(row.f_box, row.f_seen, row.f_due),
    native_to_foreign: directionProgress(row.n_box, row.n_seen, row.n_due),
  };
}

/** `stage` depends on the mode of the user who owns the card. */
export function toCardDto(row: CardRow, mode: Mode): CardDto {
  const progress = progressOf(row);
  return {
    id: row.id,
    foreign: row.foreign_text,
    native: row.native_text,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    progress,
    stage: cardStage(progress, mode),
  };
}

export function toProgressState(row: ProgressRow): ProgressState {
  return {
    box: row.box,
    dueAt: row.due_at,
    seenCount: row.seen_count,
    correctCount: row.correct_count,
    almostCount: row.almost_count,
    wrongCount: row.wrong_count,
    lastSeenAt: row.last_seen_at,
  };
}

export function toLastAdd(batch: BatchRow): LastAdd {
  return { batchId: batch.id, count: batch.remaining, createdAt: batch.created_at, undoableUntil: batch.created_at + UNDO_WINDOW_MS };
}

export function toSessionCounters(row: SessionRow): SessionCounters {
  return { answered: row.answered, correct: row.correct, almost: row.almost, wrong: row.wrong, startedAt: row.started_at };
}

/** Recently asked card ids of the session, most recent first. */
export function recentOf(session: SessionRow): number[] {
  return JSON.parse(session.recent_card_ids) as number[];
}

/** What a question shows and expects, read from the card as it is stored right now. */
export interface QuestionSides {
  prompt: string;
  expected: string;
  /** key of the shown side: synonym cards share it */
  promptKey: string;
  promptLang: string;
  answerLang: string;
}

export function sidesOf(card: CardRow, direction: Direction, user: UserRow): QuestionSides {
  if (direction === 'foreign_to_native') {
    return {
      prompt: card.foreign_text,
      expected: card.native_text,
      promptKey: card.foreign_key,
      promptLang: user.foreign_lang,
      answerLang: user.native_lang,
    };
  }
  return {
    prompt: card.native_text,
    expected: card.foreign_text,
    promptKey: card.native_key,
    promptLang: user.native_lang,
    answerLang: user.foreign_lang,
  };
}

/** The question columns of a session row, under the names the statements of TrainingService bind. */
export interface AskedColumns {
  questionId: string;
  cardId: number;
  direction: Direction;
  tier: Tier;
  /** 0 | 1 */
  practiceStarted: number;
  askedAt: number;
}

/** The question a session is asking; `card` is the asked card as it is stored now. */
export function askedOf(session: SessionRow, card: CardRow): AskedColumns {
  return {
    questionId: session.question_id,
    cardId: card.id,
    direction: session.direction,
    tier: session.tier,
    practiceStarted: session.practice_started,
    askedAt: session.asked_at,
  };
}

export function toQuestion(asked: AskedColumns, card: CardRow, user: UserRow): Question {
  const { prompt, promptLang, answerLang } = sidesOf(card, asked.direction, user);
  return {
    id: asked.questionId,
    cardId: card.id,
    direction: asked.direction,
    prompt,
    promptLang,
    answerLang,
    tier: asked.tier,
    practiceStarted: asked.practiceStarted === 1,
    askedAt: asked.askedAt,
  };
}

export function toAuthContext(row: AuthSessionRow): AuthContext {
  return { userId: row.user_id, kind: row.kind, tokenHash: row.token_hash };
}

/** The statistics of one day; zeros when the user gave no answer on that day. */
export function toDayStat(day: string, row: DayRow | undefined): DayStat {
  return { day, answers: row?.answers ?? 0, correct: row?.correct ?? 0, almost: row?.almost ?? 0, wrong: row?.wrong ?? 0 };
}

function pendingOf(row: BotStateRow): PendingInput | null {
  if (row.pending_kind === null) return null;
  if (row.pending_kind === 'search_query') return { kind: 'search_query', messageId: row.pending_message_id };
  if (row.pending_card_id === null) return null;
  return { kind: row.pending_kind, cardId: row.pending_card_id, messageId: row.pending_message_id };
}

/** `row` undefined = the user has no bot state yet: the defaults. A pending step whose time ran out becomes `expiredPending`. */
export function toBotState(row: BotStateRow | undefined, now: number): BotState {
  const step = row ? pendingOf(row) : null;
  const expiresAt = row?.pending_expires_at ?? 0;
  const active = step !== null && expiresAt > now;
  return {
    pending: step !== null && active ? { ...step, expiresAt } : null,
    expiredPending: step !== null && !active ? step : null,
    list: { ctx: row?.list_ctx ?? '', query: row?.list_query ?? '', offset: row?.list_offset ?? 0 },
    promptMessageId: row?.prompt_message_id ?? null,
    promptQuestionId: row?.prompt_question_id ?? null,
    promptFirstMessageId: row?.prompt_first_message_id ?? null,
    grammarItemId: row?.grammar_item_id ?? null,
    grammarMessageId: row?.grammar_message_id ?? null,
    recording: row?.record_until != null && row.record_until > now,
  };
}

// ───────────── shared SQL ─────────────

/**
 * Every read of cards goes through this statement head: a card always comes with its two progress rows and is always
 * scoped by its owner. Callers append their own filter (`AND …`) and ordering.
 */
export const CARD_SELECT = `
  SELECT c.id, c.foreign_text, c.native_text, c.foreign_key, c.native_key, c.batch_id, c.module_word_id, c.created_at, c.updated_at,
         pf.box AS f_box, pf.seen_count AS f_seen, pf.due_at AS f_due,
         pn.box AS n_box, pn.seen_count AS n_seen, pn.due_at AS n_due
  FROM cards c
  LEFT JOIN progress pf ON pf.card_id = c.id AND pf.direction = 'foreign_to_native'
  LEFT JOIN progress pn ON pn.card_id = c.id AND pn.direction = 'native_to_foreign'
  WHERE c.user_id = @userId`;

/** SQL twin of foldGerman() for a key column: ä->ae, ö->oe, ü->ue, ß->ss. */
export function foldedKeySql(column: string): string {
  return `replace(replace(replace(replace(${column}, 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss')`;
}

/** SQL twin of stripUmlauts() for a key column: ä->a, ö->o, ü->u, ß->ss. */
export function bareKeySql(column: string): string {
  return `replace(replace(replace(replace(${column}, 'ä', 'a'), 'ö', 'o'), 'ü', 'u'), 'ß', 'ss')`;
}

// ───────────── items and counts ─────────────

/** A ScheduleItem plus the key of the side that is shown: synonym cards share it. */
export interface TrainingItem extends ScheduleItem {
  promptKey: string;
}

export interface LoadedItems {
  /** every card of the user, oldest first */
  cards: CardRow[];
  /** one item per card and direction of the mode */
  items: TrainingItem[];
}

export function itemsOf(cards: readonly CardRow[], mode: Mode): TrainingItem[] {
  const directions = directionsForMode(mode);
  const items: TrainingItem[] = [];
  for (const card of cards) {
    for (const direction of directions) {
      const foreignShown = direction === 'foreign_to_native';
      const box = foreignShown ? card.f_box : card.n_box;
      const dueAt = foreignShown ? card.f_due : card.n_due;
      items.push({
        cardId: card.id,
        direction,
        box: box ?? 0,
        dueAt: box === null ? null : dueAt,
        batchId: card.batch_id ?? 0,
        promptKey: foreignShown ? card.foreign_key : card.native_key,
      });
    }
  }
  return items;
}

/** What the word training asks: the cards without the sentences (isSentence), and their items. */
export function trainableOf(loaded: LoadedItems): LoadedItems {
  const cards = loaded.cards.filter((card) => !isSentence(card.foreign_text));
  if (cards.length === loaded.cards.length) return loaded;
  const ids = new Set(cards.map((card) => card.id));
  return { cards, items: loaded.items.filter((item) => ids.has(item.cardId)) };
}

/** `due` and `fresh` count QUESTIONS ((card, direction) items of the mode); `total` counts cards. */
export function countsOf(items: readonly ScheduleItem[], totalCards: number, now: number): TrainingCounts {
  let due = 0;
  let fresh = 0;
  for (const item of items) {
    if (item.dueAt === null) fresh += 1;
    else if (item.dueAt <= now) due += 1;
  }
  return { total: totalCards, due, fresh };
}

// ───────────── shared queries ─────────────

export interface SharedQueries {
  findUser(userId: number): UserRow | undefined;
  /** @throws AppError('not_found') */
  requireUser(userId: number): UserRow;
  /** The user's own card; undefined also when the id belongs to somebody else. */
  findCard(userId: number, cardId: number): CardRow | undefined;
  /** All cards of the user and the items the mode trains. */
  loadItems(userId: number, mode: Mode): LoadedItems;
}

/** Prepares the statements that more than one service needs. Called once by createServices. */
export function createSharedQueries(db: Db): SharedQueries {
  const userById = db.prepare<{ userId: number }, UserRow>('SELECT * FROM users WHERE id = @userId');
  const cardById = db.prepare<{ userId: number; cardId: number }, CardRow>(`${CARD_SELECT} AND c.id = @cardId`);
  const cardsOfUser = db.prepare<{ userId: number }, CardRow>(`${CARD_SELECT} ORDER BY c.id`);

  const findUser = (userId: number): UserRow | undefined => userById.get({ userId });

  return {
    findUser,
    requireUser(userId) {
      const row = findUser(userId);
      if (!row) throw new AppError('not_found', `user ${userId} not found`);
      return row;
    },
    findCard: (userId, cardId) => cardById.get({ userId, cardId }),
    loadItems(userId, mode) {
      const cards = cardsOfUser.all({ userId });
      return { cards, items: itemsOf(cards, mode) };
    },
  };
}
