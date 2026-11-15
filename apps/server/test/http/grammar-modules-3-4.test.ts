// /api/modules* for modules 3 and 4 over HTTP: a table round of a separable verb, a picture round of emotions, the
// prefix hint in the answer, and the 404 of an exercise the topic does not have.
import { GrammarAnswerResultSchema, GrammarRoundStateSchema, GrammarTopicDetailSchema, getGrammarItem } from '@words/core';
import type { GrammarRoundState } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, login, ok, type Login, type Res, type TestApp } from './support';

let t: TestApp;
let alice: Login;

beforeEach(async () => {
  t = await createTestApp();
  alice = login(t.h, 7);
});
afterEach(() => t.close());

function call(method: 'GET' | 'POST', url: string, payload?: unknown): Promise<Res> {
  return t.app.inject({ method, url, headers: alice.headers, ...(payload === undefined ? {} : { payload: payload as object }) });
}

function activeItem(state: GrammarRoundState): string {
  if (state.status !== 'active') throw new Error(`expected an active round, got ${state.status}`);
  return state.current.itemId;
}

describe('modules 3 and 4 over HTTP', () => {
  it('the topic page of emotions has no reference and asks for no table; separable-verbs has its reference', async () => {
    const emo = ok(await call('GET', '/api/modules/emotions'), GrammarTopicDetailSchema);
    expect(emo.reference).toBeNull();
    expect(emo.weakExercise).toBe('sentences');
    const sep = ok(await call('GET', '/api/modules/separable-verbs'), GrammarTopicDetailSchema);
    expect(sep.reference!.verbs).toHaveLength(20);
    expect(sep.weakExercise).toBe('forms');
    expect((await call('POST', '/api/modules/start', { topic: 'emotions', exercise: 'table' })).statusCode).toBe(404);
  });

  it('a table round of a separable verb: the cell takes the two-part form in any spelling', async () => {
    const started = ok(await call('POST', '/api/modules/start', { topic: 'separable-verbs', exercise: 'table' }), GrammarRoundStateSchema);
    const item = getGrammarItem(activeItem(started))!;
    const answer = ok(await call('POST', '/api/modules/answer', { itemId: item.id, answer: item.answer.replace(' ', ' ... ') }), GrammarAnswerResultSchema);
    expect(answer).toMatchObject({ verdict: 'correct', expected: item.answer });
  });

  it('a picture round of emotions: the prompt carries the drawing as SVG, and the answer is the word', async () => {
    const started = ok(await call('POST', '/api/modules/start', { topic: 'emotions', exercise: 'pictures' }), GrammarRoundStateSchema);
    if (started.status !== 'active' || started.current.exercise !== 'pictures') throw new Error('expected a pictures round');
    expect(started.current.svg.startsWith('<svg')).toBe(true);
    const item = getGrammarItem(started.current.itemId)!;
    const answer = ok(await call('POST', '/api/modules/answer', { itemId: item.id, answer: item.answer }), GrammarAnswerResultSchema);
    expect(answer).toMatchObject({ verdict: 'correct', expected: item.answer, otherFormHint: null, formTranslation: null });
  });
});
