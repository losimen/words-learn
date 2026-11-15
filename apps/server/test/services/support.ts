// Helpers of the service tests (not a test file itself).
import { expect } from 'vitest';
import type { AnswerResult, Direction, ErrorCode, Question, Surface, TrainingState } from '@words/core';
import { AppError } from '../../src/errors';
import type { Harness } from '../helpers/harness';

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** Runs `fn`, expects it to throw an AppError with that code and returns the error for further assertions. */
export function expectAppError(fn: () => unknown, code: ErrorCode): AppError {
  let thrown: unknown;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  expect(thrown, `expected AppError('${code}')`).toBeInstanceOf(AppError);
  const error = thrown as AppError;
  expect(error.code).toBe(code);
  return error;
}

/** The question of an 'asking' state; fails the test when the state is idle. */
export function questionOf(state: TrainingState): Question {
  if (state.status !== 'asking') throw new Error(`expected an asking state, got ${state.status}`);
  return state.question;
}

/** Starts (or resumes) training and returns the current question. */
export function ask(h: Harness, userId: number, surface: Surface = 'web'): Question {
  return questionOf(h.services.training.start(userId, surface));
}

/** The text that is graded 'correct' for that question: the expected side of its card as stored. */
export function rightAnswer(h: Harness, userId: number, question: Question): string {
  const card = h.services.cards.get(userId, question.cardId);
  return question.direction === 'foreign_to_native' ? card.native : card.foreign;
}

/** Answers the current question of the surface correctly. */
export function answerRight(h: Harness, userId: number, surface: Surface = 'web'): AnswerResult {
  const question = ask(h, userId, surface);
  return h.services.training.answer(userId, surface, { questionId: question.id, answer: rightAnswer(h, userId, question) });
}

/** Answers the current question of the surface with a text that matches nothing. */
export function answerWrong(h: Harness, userId: number, surface: Surface = 'web'): AnswerResult {
  const question = ask(h, userId, surface);
  return h.services.training.answer(userId, surface, { questionId: question.id, answer: 'qqqq' });
}

/** `1F:new`, `3N:practice`, … - the notation of the simulations of spec 4.6.4. */
export function label(question: Question): string {
  return `${question.cardId}${question.direction === 'foreign_to_native' ? 'F' : 'N'}:${question.tier}`;
}

export interface ProgressSnapshot {
  box: number;
  due_at: number;
  seen_count: number;
  correct_count: number;
  almost_count: number;
  wrong_count: number;
  last_seen_at: number;
}

export function progressRow(h: Harness, cardId: number, direction: Direction): ProgressSnapshot | undefined {
  return h.db
    .prepare<[number, string], ProgressSnapshot>(
      'SELECT box, due_at, seen_count, correct_count, almost_count, wrong_count, last_seen_at FROM progress WHERE card_id = ? AND direction = ?',
    )
    .get(cardId, direction);
}

/** Writes a progress row directly: the quickest way to put an item into a given box. */
export function setProgress(h: Harness, cardId: number, direction: Direction, box: number, dueAt: number, seen = 1): void {
  h.db
    .prepare(
      `INSERT INTO progress (card_id, direction, box, due_at, seen_count, correct_count, almost_count, wrong_count, last_seen_at)
       VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?)
       ON CONFLICT(card_id, direction) DO UPDATE SET box = excluded.box, due_at = excluded.due_at, seen_count = excluded.seen_count`,
    )
    .run(cardId, direction, box, dueAt, seen, h.clock.now());
}

export function sessionRow(h: Harness, userId: number, surface: Surface): Record<string, unknown> | undefined {
  return h.db
    .prepare<[number, string], Record<string, unknown>>('SELECT * FROM training_sessions WHERE user_id = ? AND surface = ?')
    .get(userId, surface);
}

export function rowCount(h: Harness, table: string, where = '1 = 1'): number {
  return h.db.prepare<[], { n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get()?.n ?? 0;
}

/** Everything an answer may change, as one comparable value: progress, statistics and training sessions. */
export function recorded(h: Harness): unknown {
  return {
    progress: h.db.prepare('SELECT * FROM progress ORDER BY card_id, direction').all(),
    days: h.db.prepare('SELECT * FROM daily_stats ORDER BY user_id, day').all(),
    sessions: h.db.prepare('SELECT * FROM training_sessions ORDER BY user_id, surface').all(),
  };
}
