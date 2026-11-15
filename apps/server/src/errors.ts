import type { ErrorCode, SideErrorCode } from '@words/core';

/** HTTP status of every error code. The bot never sees statuses, only codes. */
export const HTTP_STATUS: Readonly<Record<ErrorCode, number>> = {
  validation: 400,
  unauthorized: 401,
  not_found: 404,
  duplicate: 409,
  stale_question: 409,
  no_session: 409,
  undo_unavailable: 409,
  rate_limited: 429,
  unavailable: 503,
  internal: 500,
};

/** `details` of AppError('validation') thrown by CardsService.update. */
export interface CardFieldErrorDetails {
  field: 'foreign' | 'native';
  reason: SideErrorCode;
}

/** `details` of AppError('duplicate') thrown by CardsService.update. */
export interface DuplicateCardDetails {
  existingId: number;
}

/** `details` of AppError('no_session') thrown by TrainingService.answer / reveal. */
export interface NoSessionDetails {
  /** true when a session existed but had ended by itself after TRAINING_IDLE_MS */
  expired: boolean;
}

/**
 * The only error type that services throw on purpose. Adapters translate it:
 * HTTP -> { error: { code, message, details } } with HTTP_STATUS[code]; bot -> a message from bot/messages.ts.
 * `message` is English and meant for logs/developers, never shown to users as-is.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: unknown;

  constructor(code: ErrorCode, message?: string, details?: unknown) {
    super(message ?? code);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
