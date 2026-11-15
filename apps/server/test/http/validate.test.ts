import { AddCardsRequestSchema, AnswerRequestSchema, CardIdParamsSchema, ListCardsQuerySchema, UpdateCardRequestSchema, UpdateSettingsRequestSchema } from '@words/core';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from '../../src/errors';
import { parse, type ValidationIssue } from '../../src/http/validate';

function validationError(fn: () => unknown): AppError {
  let thrown: unknown;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(AppError);
  const error = thrown as AppError;
  expect(error.code).toBe('validation');
  return error;
}

describe('parse', () => {
  it('returns the parsed value: defaults applied, strings coerced', () => {
    expect(parse(ListCardsQuerySchema, {})).toEqual({ query: '', offset: 0, limit: 30 });
    expect(parse(ListCardsQuerySchema, { query: 'hund', offset: '5', limit: '50' })).toEqual({ query: 'hund', offset: 5, limit: 50 });
    expect(parse(CardIdParamsSchema, { id: '41' })).toEqual({ id: 41 });
  });

  it('ignores unknown keys of an ordinary object schema', () => {
    expect(parse(AnswerRequestSchema, { questionId: 'q1', answer: 'x', extra: true })).toEqual({ questionId: 'q1', answer: 'x' });
    expect(parse(UpdateSettingsRequestSchema, { mode: 'random', userId: 1 })).toEqual({ mode: 'random' });
  });

  it('rejects unknown keys in the two schemas declared with strictObject', () => {
    validationError(() => parse(AddCardsRequestSchema, { text: 'a --- б', extra: true }));
    validationError(() => parse(UpdateCardRequestSchema, { foreign: 'a', extra: true }));
  });

  it("throws AppError('validation') with details [{ path, message }] built from the zod issues", () => {
    const error = validationError(() => parse(ListCardsQuerySchema, { limit: '51', offset: '-1' }));

    const details = error.details as ValidationIssue[];
    expect(details.map((issue) => issue.path).sort()).toEqual(['limit', 'offset']);
    for (const issue of details) expect(issue.message).toEqual(expect.any(String));
    expect(Object.keys(details[0] ?? {}).sort()).toEqual(['message', 'path']);
  });

  it('joins a nested path with dots', () => {
    const schema = z.object({ a: z.object({ b: z.string() }), list: z.array(z.object({ n: z.number() })) });

    const error = validationError(() => parse(schema, { a: { b: 5 }, list: [{ n: 1 }, { n: 'x' }] }));

    expect((error.details as ValidationIssue[]).map((issue) => issue.path)).toEqual(['a.b', 'list.1.n']);
  });

  it("uses the path '' for the value itself", () => {
    for (const value of [undefined, null, 'text', 5, []]) {
      const error = validationError(() => parse(AnswerRequestSchema, value));
      expect(error.details).toEqual([{ path: '', message: expect.any(String) }]);
    }
  });

  it('carries the message of a refinement', () => {
    const error = validationError(() => parse(UpdateCardRequestSchema, {}));
    expect(error.details).toEqual([{ path: '', message: 'foreign or native is required' }]);
  });

  it('summarises the issues in the developer message', () => {
    const error = validationError(() => parse(AnswerRequestSchema, { questionId: 'q1' }));
    expect(error.message).toMatch(/^Invalid request: answer: /);
  });

  it('does not echo the rejected value', () => {
    const error = validationError(() => parse(AnswerRequestSchema, { questionId: 'q1', answer: `my-secret-${'x'.repeat(5000)}` }));
    expect(JSON.stringify([error.message, error.details])).not.toContain('my-secret');
  });
});
