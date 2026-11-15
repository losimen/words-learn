// The one place where a request is checked against its schema of @words/core (7.1).
import type { ZodType } from 'zod';
import { AppError } from '../errors';

/** `details` of the AppError('validation') thrown by parse(). */
export interface ValidationIssue {
  /** dotted path of the offending value, '' for the value itself */
  path: string;
  message: string;
}

/**
 * Parses `request.body` / `request.query` / `request.params` with a zod schema and returns the typed value.
 * @throws AppError('validation', _, ValidationIssue[]) -> 400
 */
export function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const details: ValidationIssue[] = result.error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
  const summary = details.map((issue) => (issue.path === '' ? issue.message : `${issue.path}: ${issue.message}`)).join('; ');
  throw new AppError('validation', `Invalid request: ${summary}`, details);
}
