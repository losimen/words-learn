// /api/modules* for modules 5 («Години») and 6 («Імператив»): the variant endpoint, a round of every new kind
// answered over HTTP, and the shape of a soft reject (never the expected answer).
import { GrammarAnswerResultSchema, GrammarRoundStateSchema, GrammarTopicDetailSchema, GrammarTopicsResponseSchema, getGrammarItem } from '@words/core';
import type { GrammarExerciseKind, GrammarRoundState } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, fail, login, ok, type Login, type Res, type TestApp } from './support';

let t: TestApp;
let alice: Login;

beforeEach(async () => {
  t = await createTestApp();
  alice = login(t.h, 7);
});
afterEach(() => t.close());

function call(method: 'GET' | 'POST', url: string, payload?: unknown, headers: Record<string, string> = alice.headers): Promise<Res> {
  return t.app.inject({ method, url, headers, ...(payload === undefined ? {} : { payload: payload as object }) });
}

function activeItem(state: GrammarRoundState): string {
  if (state.status !== 'active') throw new Error(`expected an active round, got ${state.status}`);
  return state.current.itemId;
}

describe('the variant of a module over HTTP', () => {
  it('POST /api/modules/clock/variant answers the page in the new variant; the list shows it too', async () => {
    const page = ok(await call('POST', '/api/modules/clock/variant', { variant: 'official' }), GrammarTopicDetailSchema);
    expect(page).toMatchObject({ id: 'clock', variant: 'official' });
    expect(page.variants.map((v) => v.id)).toEqual(['informal', 'official']);
    expect(ok(await call('GET', '/api/modules/clock'), GrammarTopicDetailSchema).variant).toBe('official');
    const list = ok(await call('GET', '/api/modules'), GrammarTopicsResponseSchema);
    expect(list.topics.find((m) => m.id === 'clock')!.variant).toBe('official');
    expect(list.topics.find((m) => m.id === 'modal-verbs')!.variant).toBeNull();
  });

  it('400 on a variant the module does not have or a bad body, 404 on an unknown module, 401 without a login', async () => {
    fail(await call('POST', '/api/modules/clock/variant', { variant: 'loud' }), 400, 'validation');
    fail(await call('POST', '/api/modules/clock/variant', { variant: '' }), 400, 'validation');
    fail(await call('POST', '/api/modules/clock/variant', {}), 400, 'validation');
    fail(await call('POST', '/api/modules/nope/variant', { variant: 'official' }), 404, 'not_found');
    fail(await call('POST', '/api/modules/clock/variant', { variant: 'official' }, {}), 401, 'unauthorized');
  });
});

describe('the new kinds over HTTP', () => {
  const KINDS: Array<[string, GrammarExerciseKind]> = [
    ['clock', 'clock-face'], ['clock', 'set-clock'], ['clock', 'register'], ['clock', 'timetable'], ['clock', 'dialogue'],
    ['imperative', 'scene'], ['imperative', 'transform'], ['imperative', 'three-forms'], ['imperative', 'note'], ['imperative', 'word-order'],
  ];

  it.each(KINDS)('%s / %s: start, a right answer, a «Не знаю»', async (topic, exercise) => {
    const started = ok(await call('POST', '/api/modules/start', { topic, exercise }), GrammarRoundStateSchema);
    if (started.status !== 'active') throw new Error('expected an active round');
    expect(started.current.exercise).toBe(exercise);
    expect(JSON.stringify(started.current)).not.toContain(`"${getGrammarItem(started.current.itemId)!.answer}"`);
    const item = getGrammarItem(started.current.itemId)!;
    const answer = ok(await call('POST', '/api/modules/answer', { itemId: item.id, answer: item.answer }), GrammarAnswerResultSchema);
    expect(answer).toMatchObject({ verdict: 'correct', expected: item.answer });
    expect(answer.detail === null).toBe(topic === 'imperative');
    if (answer.state.status === 'active') {
      const next = activeItem(answer.state);
      const revealed = ok(await call('POST', '/api/modules/reveal', { itemId: next }), GrammarAnswerResultSchema);
      expect(revealed).toMatchObject({ verdict: 'wrong', revealed: true, expected: getGrammarItem(next)!.answer });
    }
  });

  it('a soft reject: 200 with verdict retry, the hint as why, nothing of the answer, the round where it was', async () => {
    const started = ok(await call('POST', '/api/modules/start', { topic: 'clock', exercise: 'clock-face' }), GrammarRoundStateSchema);
    const itemId = activeItem(started);
    const item = getGrammarItem(itemId)!;
    const retry = ok(await call('POST', '/api/modules/answer', { itemId, answer: '10:30' }), GrammarAnswerResultSchema);
    expect(retry).toEqual({
      itemId, verdict: 'retry', revealed: false, expected: '', why: 'Напиши словами — цифри тут не рахуються.', transliterated: false,
      otherFormHint: null, formTranslation: null, note: null, detail: null, state: started,
    });
    expect(JSON.stringify(retry)).not.toContain(item.answer);
    expect(ok(await call('GET', '/api/modules/state'), GrammarRoundStateSchema)).toEqual(started);
  });
});
