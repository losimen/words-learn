// GrammarService: topics, rounds, first attempts, weak forms, exclusivity with word training, idle expiry, statistics
// and the isolation between users (every grammar row is the user's own: nobody sees or changes another user's round).
import { GRAMMAR_ROUND_IDLE_MS, GRAMMAR_TOPICS, MODAL_VERBS, formOf, formTranslationOf, getGrammarItem, listGrammarItems } from '@words/core';
import type { GrammarAnswerResult, GrammarRoundMode, GrammarRoundState, Surface } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Harness } from '../helpers/harness';
import { createHarness, seedCards, seedUser } from '../helpers/harness';
import { ask, expectAppError, MINUTE, rightAnswer, rowCount, sessionRow } from './support';

const TOPIC = 'modal-verbs';
const ALICE = 7;
const BOB = 8;
const TOTAL_ITEMS = GRAMMAR_TOPICS[0]!.items.length;

type Active = Extract<GrammarRoundState, { status: 'active' }>;

function activeOf(state: GrammarRoundState): Active {
  if (state.status !== 'active') throw new Error(`expected an active round, got ${state.status}`);
  return state;
}

/** The expected form of an item, from the content of its own topic (the API never sends it). */
function expectedOf(itemId: string): string {
  const item = getGrammarItem(itemId)!;
  const topic = GRAMMAR_TOPICS.find((t) => t.items.some((i) => i.id === itemId))!;
  return formOf(topic.verbs, item.verb, item.p);
}

/** Answers the current item of the surface with its expected form. */
function answerRight(h: Harness, userId: number, surface: Surface = 'web'): GrammarAnswerResult {
  const { current } = activeOf(h.services.grammar.state(userId, surface));
  return h.services.grammar.answer(userId, surface, { itemId: current.itemId, answer: expectedOf(current.itemId) });
}

/** Answers the current item with a text that matches nothing. */
function answerWrong(h: Harness, userId: number, surface: Surface = 'web'): GrammarAnswerResult {
  const { current } = activeOf(h.services.grammar.state(userId, surface));
  return h.services.grammar.answer(userId, surface, { itemId: current.itemId, answer: 'zzzz' });
}

function start(h: Harness, userId: number, surface: Surface, exercise: 'sentences' | 'context' | 'table' | 'forms', mode: GrammarRoundMode = 'continue') {
  return h.services.grammar.start(userId, surface, { topic: TOPIC, exercise, mode });
}

/** The round of the surface, read from the row itself (for the tests that check the queue). */
function queueOf(h: Harness, userId: number, surface: Surface = 'web'): string[] {
  const row = h.db
    .prepare<[number, string], { state_json: string }>('SELECT state_json FROM grammar_rounds WHERE user_id = ? AND surface = ?')
    .get(userId, surface);
  return row ? (JSON.parse(row.state_json) as { queue: string[] }).queue : [];
}

/** Every row of the grammar tables of one user, as one comparable value (for "nothing changed" checks). */
function grammarOf(h: Harness, userId: number): unknown {
  return {
    rounds: h.db.prepare('SELECT * FROM grammar_rounds WHERE user_id = ? ORDER BY surface').all(userId),
    attempts: h.db.prepare('SELECT * FROM grammar_attempts WHERE user_id = ? ORDER BY id').all(userId),
    days: h.db.prepare('SELECT * FROM daily_stats WHERE user_id = ? ORDER BY day').all(userId),
  };
}

describe('grammar service', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
    seedUser(h, ALICE);
    seedUser(h, BOB);
  });
  afterEach(() => h.close());

  describe('topics', () => {
    it('lists the module with its number, its progress and no weak forms before any answer', () => {
      const { topics } = h.services.grammar.topics(ALICE);
      expect(topics).toHaveLength(GRAMMAR_TOPICS.length);
      expect(topics[0]).toMatchObject({ id: TOPIC, number: 1, progress: { answered: 0, total: TOTAL_ITEMS }, weak: [] });
    });

    it('the topic page has its exercises with totals, the reference table and no weak forms yet', () => {
      const detail = h.services.grammar.topic(ALICE, TOPIC);
      expect(detail.exercises.map((e) => e.kind)).toEqual(['sentences', 'context', 'table', 'forms']);
      expect(detail.exercises.every((e) => e.answered === 0 && e.total > 0)).toBe(true);
      expect(detail.reference!.pronouns).toHaveLength(7);
      expect(detail.reference!.verbs[0]).toEqual({ verb: 'können', uk: GRAMMAR_TOPICS[0]!.verbs[0]!.uk, forms: GRAMMAR_TOPICS[0]!.verbs[0]!.forms });
      expect(detail.weak).toEqual([]);
    });

    it('an unknown topic is not_found', () => {
      expectAppError(() => h.services.grammar.topic(ALICE, 'nope'), 'not_found');
      expectAppError(() => h.services.grammar.start(ALICE, 'web', { topic: 'nope', exercise: 'sentences' }), 'not_found');
    });
  });

  describe('rounds', () => {
    it('starts a round of 20 items: the first prompt is a sentence with its infinitive and no expected answer', () => {
      const state = activeOf(start(h, ALICE, 'web', 'sentences'));
      expect(state).toMatchObject({ topic: TOPIC, exercise: 'sentences', mode: 'continue', progress: { total: 20, answered: 0, correct: 0, wrong: 0 } });
      expect(state.current.exercise).toBe('sentences');
      expect(Object.keys(state.current)).not.toContain('expected');
      expect(state.current).toMatchObject({ infinitive: getGrammarItem(state.current.itemId)!.verb, answerLang: 'de' });
    });

    it('a right answer writes one first attempt and one correct day answer, and moves on', () => {
      start(h, ALICE, 'web', 'sentences');
      const result = answerRight(h, ALICE);
      expect(result).toMatchObject({ verdict: 'correct', revealed: false, otherFormHint: null });
      expect(activeOf(result.state).progress).toMatchObject({ answered: 1, correct: 1 });
      expect(h.db.prepare('SELECT item_id, verdict, revealed, exercise, topic FROM grammar_attempts').all()).toEqual([
        { item_id: result.itemId, verdict: 'correct', revealed: 0, exercise: 'sentences', topic: TOPIC },
      ]);
      expect(h.services.stats.get(ALICE).today).toMatchObject({ answers: 1, correct: 1, wrong: 0 });
    });

    it('a wrong answer comes back later in the round; a retype of it is not a second statistic', () => {
      const first = start(h, ALICE, 'web', 'sentences');
      const itemId = activeOf(first).current.itemId;
      const wrong = answerWrong(h, ALICE);
      expect(wrong).toMatchObject({ verdict: 'wrong', revealed: false, expected: expectedOf(itemId), why: getGrammarItem(itemId)!.why });
      expect(activeOf(wrong.state).progress).toMatchObject({ answered: 1, wrong: 1 });
      expect(queueOf(h, ALICE)).toContain(itemId);

      // answer everything in front of it, then the item itself, correctly (the retype)
      while (activeOf(h.services.grammar.state(ALICE, 'web')).current.itemId !== itemId) answerRight(h, ALICE);
      const retype = h.services.grammar.answer(ALICE, 'web', { itemId, answer: expectedOf(itemId) });
      expect(retype.verdict).toBe('correct');
      const attempts = h.db.prepare<[string], { n: number }>('SELECT count(*) AS n FROM grammar_attempts WHERE item_id = ?').get(itemId);
      expect(attempts?.n).toBe(1);
      // one statistic per first attempt: the day counts the attempts, the retype added nothing
      expect(h.services.stats.get(ALICE).today.answers).toBe(h.db.prepare<[], { n: number }>('SELECT count(*) AS n FROM grammar_attempts').get()?.n);
    });

    it('another form of the same verb is wrong with the hint naming the pronoun of the form it is', () => {
      const state = activeOf(start(h, ALICE, 'web', 'forms'));
      const { itemId } = state.current;
      const item = getGrammarItem(itemId)!;
      const other = [0, 1, 2, 3, 4, 5, 6].find((q) => q !== item.p && formOf(MODAL_VERBS, item.verb, q) !== formOf(MODAL_VERBS, item.verb, item.p))!;
      const result = h.services.grammar.answer(ALICE, 'web', { itemId, answer: formOf(MODAL_VERBS, item.verb, other) });
      expect(result.verdict).toBe('wrong');
      expect(result.otherFormHint).toContain('Це форма для');
      if (state.current.exercise !== 'forms') throw new Error('expected a forms prompt');
      expect(result.otherFormHint).toContain(`Для ${state.current.pronoun} — ${formOf(MODAL_VERBS, item.verb, item.p)}.`);
    });

    it('«Не знаю» is a wrong first attempt with revealed = 1 and the expected form', () => {
      const { current } = activeOf(start(h, ALICE, 'web', 'sentences'));
      const result = h.services.grammar.reveal(ALICE, 'web', { itemId: current.itemId });
      expect(result).toMatchObject({ verdict: 'wrong', revealed: true, expected: expectedOf(current.itemId) });
      expect(h.db.prepare('SELECT verdict, revealed FROM grammar_attempts').all()).toEqual([{ verdict: 'wrong', revealed: 1 }]);
      expect(h.services.stats.get(ALICE).today).toMatchObject({ answers: 1, wrong: 1, correct: 0 });
    });

    it('an item that is not the current one is stale_question, an unknown item too', () => {
      const { current } = activeOf(start(h, ALICE, 'web', 'sentences'));
      const other = GRAMMAR_TOPICS[0]!.items.find((i) => i.id !== current.itemId)!;
      expectAppError(() => h.services.grammar.answer(ALICE, 'web', { itemId: other.id, answer: 'x' }), 'stale_question');
      expectAppError(() => h.services.grammar.reveal(ALICE, 'web', { itemId: 'mv-zz-999' }), 'stale_question');
    });

    it('without a round, an answer is no_session (not expired)', () => {
      const error = expectAppError(() => h.services.grammar.answer(ALICE, 'web', { itemId: 'mv-s-000', answer: 'x' }), 'no_session');
      expect(error.details).toEqual({ expired: false });
    });

    it('a finished round shows its summary: first attempts only, the weak form of its wrong answer', () => {
      const first = activeOf(start(h, ALICE, 'web', 'sentences'));
      const wrongItem = first.current.itemId;
      const wrongForm = getGrammarItem(wrongItem)!.formKey;
      h.services.grammar.answer(ALICE, 'web', { itemId: wrongItem, answer: 'zzzz' });

      let state: GrammarRoundState = h.services.grammar.state(ALICE, 'web');
      while (state.status === 'active') {
        const result = h.services.grammar.answer(ALICE, 'web', { itemId: state.current.itemId, answer: expectedOf(state.current.itemId) });
        state = result.state;
      }
      expect(state.status).toBe('finished');
      if (state.status !== 'finished') throw new Error('unreachable');
      expect(state.summary).toMatchObject({ topic: TOPIC, exercise: 'sentences', total: 20, answered: 20, correct: 19, wrong: 1 });
      expect(state.summary.weak.map((w) => w.formKey)).toEqual([wrongForm]);
      expect(h.db.prepare<[], { n: number }>('SELECT count(*) AS n FROM grammar_attempts').get()?.n).toBe(20);
    });

    it('stop ends the round and returns its summary; a second stop has nothing to stop', () => {
      start(h, ALICE, 'web', 'sentences');
      answerRight(h, ALICE);
      const stopped = h.services.grammar.stop(ALICE, 'web');
      expect(stopped).toMatchObject({ stopped: true, summary: { answered: 1, correct: 1, total: 20 }, state: { status: 'idle' } });
      expect(h.services.grammar.stop(ALICE, 'web')).toEqual({ stopped: false, summary: null, state: { status: 'idle' } });
      expect(h.services.grammar.state(ALICE, 'web')).toEqual({ status: 'idle' });
    });

    it('a round that has not moved for GRAMMAR_ROUND_IDLE_MS is over: the state is idle and its row is gone', () => {
      start(h, ALICE, 'web', 'sentences');
      h.clock.advance(GRAMMAR_ROUND_IDLE_MS + MINUTE);
      expect(h.services.grammar.state(ALICE, 'web')).toEqual({ status: 'idle' });
      expect(rowCount(h, 'grammar_rounds')).toBe(0);
    });

    it('an answer on an idle-expired round reports expired: true', () => {
      start(h, ALICE, 'web', 'sentences');
      const { current } = activeOf(h.services.grammar.state(ALICE, 'web'));
      h.clock.advance(GRAMMAR_ROUND_IDLE_MS + MINUTE);
      const error = expectAppError(() => h.services.grammar.answer(ALICE, 'web', { itemId: current.itemId, answer: 'x' }), 'no_session');
      expect(error.details).toEqual({ expired: true });
      expect(rowCount(h, 'grammar_rounds')).toBe(0);
    });

    it('the table exercise asks the cells of one verb in pronoun order and marks the answered ones as done', () => {
      const state = activeOf(start(h, ALICE, 'web', 'table'));
      expect(state.progress.total).toBe(7);
      if (state.current.exercise !== 'table') throw new Error('expected a table prompt');
      expect(state.current.cells.map((c) => c.done)).toEqual([false, false, false, false, false, false, false]);
      expect(state.current.pronouns).toHaveLength(7);

      const result = answerRight(h, ALICE);
      const next = activeOf(result.state);
      if (next.current.exercise !== 'table') throw new Error('expected a table prompt');
      expect(next.current.cells[0]).toMatchObject({ done: true });
      expect(next.current.cells[1]).toMatchObject({ done: false });
    });
  });

  describe('surfaces and exclusivity', () => {
    it('a grammar round ends the word session of its surface', () => {
      seedCards(h, ALICE, ['der Hund --- собака']);
      ask(h, ALICE, 'web');
      expect(sessionRow(h, ALICE, 'web')).toBeDefined();
      start(h, ALICE, 'web', 'sentences');
      expect(sessionRow(h, ALICE, 'web')).toBeUndefined();
    });

    it('starting word training ends the grammar round of its surface', () => {
      start(h, ALICE, 'web', 'sentences');
      seedCards(h, ALICE, ['der Hund --- собака']);
      h.services.training.start(ALICE, 'web');
      expect(h.services.grammar.state(ALICE, 'web')).toEqual({ status: 'idle' });
    });

    it('the bot and the web keep separate rounds, and words of one surface leave the other alone', () => {
      seedCards(h, ALICE, ['der Hund --- собака']);
      start(h, ALICE, 'web', 'sentences');
      start(h, ALICE, 'bot', 'forms');
      h.services.training.start(ALICE, 'bot');
      expect(activeOf(h.services.grammar.state(ALICE, 'web')).exercise).toBe('sentences');
      expect(h.services.grammar.state(ALICE, 'bot')).toEqual({ status: 'idle' });
    });
  });

  describe('continue, mistakes and the form translation', () => {
    const FORMS = listGrammarItems(GRAMMAR_TOPICS[0]!, 'forms');
    const exerciseOf = (kind: 'forms' | 'sentences') => h.services.grammar.topic(ALICE, TOPIC).exercises.find((e) => e.kind === kind)!;

    /** One first attempt of an item, written as the web wrote it, long before the clock of the test; `order` sorts them. */
    function seedAttempt(itemId: string, wrong: boolean, order: number): void {
      const item = getGrammarItem(itemId)!;
      h.db
        .prepare(
          `INSERT INTO grammar_attempts (user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at)
           VALUES (?, 'web', ?, ?, ?, ?, ?, 0, ?)`,
        )
        .run(ALICE, TOPIC, item.exercise, itemId, item.formKey, wrong ? 'wrong' : 'correct', h.clock.now() - 1_000_000 + order);
    }

    it('42 of 49 forms answered: the continue round is the 7 unseen ones, and after it the exercise is 49 of 49, done', () => {
      FORMS.slice(0, 42).forEach((item, i) => seedAttempt(item.id, false, i));
      expect(exerciseOf('forms')).toMatchObject({ answered: 42, total: 49, done: false, mistakes: 0 });

      const state = activeOf(start(h, ALICE, 'web', 'forms'));
      expect(state).toMatchObject({ mode: 'continue', progress: { total: 7, answered: 0 } });
      expect(queueOf(h, ALICE).sort()).toEqual(FORMS.slice(42).map((i) => i.id).sort());

      let current: GrammarRoundState = state;
      while (current.status === 'active') current = answerRight(h, ALICE).state;
      expect(current.status).toBe('finished');
      expect(exerciseOf('forms')).toMatchObject({ answered: 49, total: 49, done: true });
    });

    it('a finished exercise: the continue round is the least recently answered items, not the unseen ones (none)', () => {
      FORMS.forEach((item, i) => seedAttempt(item.id, false, i));
      expect(exerciseOf('forms').done).toBe(true);
      const state = activeOf(start(h, ALICE, 'web', 'forms'));
      expect(state.progress.total).toBe(20);
      expect(queueOf(h, ALICE).sort()).toEqual(FORMS.slice(0, 20).map((i) => i.id).sort());
    });

    it('«Продовжити» shows the open round as it was; «Зробити вправу» again replaces it and keeps the answers', () => {
      start(h, ALICE, 'web', 'forms');
      const answered = answerRight(h, ALICE);
      const open = activeOf(answered.state);
      expect(h.services.grammar.state(ALICE, 'web')).toEqual(open);

      const again = activeOf(start(h, ALICE, 'web', 'forms'));
      expect(again.progress).toMatchObject({ answered: 0, total: 20 });
      expect(again.current.itemId).not.toBe(answered.itemId);
      expect(exerciseOf('forms').answered).toBe(1);
    });

    it('«Повторити помилки (N)»: N is the number of this exercise\'s items whose last answer was wrong, and a right answer removes one', () => {
      seedAttempt(FORMS[0]!.id, true, 0);
      seedAttempt(FORMS[1]!.id, true, 1);
      seedAttempt(FORMS[2]!.id, false, 2);
      seedAttempt('mv-s-000', true, 3); // a wrong sentence is not a wrong form
      expect(exerciseOf('forms')).toMatchObject({ mistakes: 2 });
      expect(exerciseOf('sentences')).toMatchObject({ mistakes: 1 });

      const state = activeOf(start(h, ALICE, 'web', 'forms', 'mistakes'));
      expect(state).toMatchObject({ mode: 'mistakes', progress: { total: 2 } });
      expect(queueOf(h, ALICE).sort()).toEqual([FORMS[0]!.id, FORMS[1]!.id].sort());
      // the mistakes round answers both right: the exercise has none left
      let current: GrammarRoundState = state;
      while (current.status === 'active') current = answerRight(h, ALICE).state;
      expect(exerciseOf('forms').mistakes).toBe(0);
      expect(h.services.grammar.start(ALICE, 'web', { topic: TOPIC, exercise: 'forms', mode: 'mistakes' })).toEqual({ status: 'idle' });
    });

    it('a form answer carries «pronoun form — translation» after its verdict; a sentence answer carries none', () => {
      start(h, ALICE, 'web', 'forms');
      const { current } = activeOf(h.services.grammar.state(ALICE, 'web'));
      const expected = formTranslationOf(GRAMMAR_TOPICS[0]!, getGrammarItem(current.itemId)!);
      const right = answerRight(h, ALICE);
      expect(right.formTranslation).toBe(expected);
      expect(right.formTranslation).toMatch(/ — /);

      const wrong = answerWrong(h, ALICE);
      expect(wrong.formTranslation).toMatch(/ — /);
      const revealed = h.services.grammar.reveal(ALICE, 'web', { itemId: activeOf(h.services.grammar.state(ALICE, 'web')).current.itemId });
      expect(revealed.formTranslation).toMatch(/ — /);

      start(h, ALICE, 'web', 'sentences');
      expect(answerRight(h, ALICE).formTranslation).toBeNull();
    });
  });

  describe('weak forms', () => {
    /** Two wrong attempts of müssen · du (mv-f-2-1) written as the chat or the web wrote them. */
    function failMussenDu(): void {
      const insert = h.db.prepare(
        `INSERT INTO grammar_attempts (user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at)
         VALUES (?, 'web', ?, 'forms', 'mv-f-2-1', 'müssen:1', 'wrong', 1, ?)`,
      );
      insert.run(ALICE, TOPIC, h.clock.now());
      insert.run(ALICE, TOPIC, h.clock.now() + 1);
    }

    it('a form with two wrong attempts leads the topic, and a weak-only round asks only its items', () => {
      failMussenDu();
      const topic = h.services.grammar.topics(ALICE).topics[0]!;
      expect(topic.weak[0]).toMatchObject({ formKey: 'müssen:1', verb: 'müssen', p: 1, pronoun: 'du', form: 'musst', attempts: 2, wrong: 2, lastWrong: true });
      expect(topic.weak[0]!.label).toBe('müssen · du');

      const state = activeOf(start(h, ALICE, 'web', 'forms', 'weak'));
      expect(state).toMatchObject({ mode: 'weak', progress: { total: 1 } });
      expect(state.current).toMatchObject({ verb: 'müssen', pronoun: 'du' });
    });

    it('a weak-only round without weak forms is idle, and it ends the round it replaces', () => {
      start(h, ALICE, 'web', 'sentences');
      expect(start(h, ALICE, 'web', 'sentences', 'weak')).toEqual({ status: 'idle' });
      expect(h.services.grammar.state(ALICE, 'web')).toEqual({ status: 'idle' });
    });
  });

  describe('statistics', () => {
    it('grammar answers count for today and the streak, not for the words allTime; the grammar totals are their own', () => {
      start(h, ALICE, 'web', 'sentences');
      answerRight(h, ALICE);
      answerWrong(h, ALICE);
      const stats = h.services.stats.get(ALICE);
      expect(stats.today).toMatchObject({ answers: 2, correct: 1, wrong: 1 });
      expect(stats.streakDays).toBe(1);
      expect(stats.allTime).toEqual({ answers: 0, correct: 0, almost: 0, wrong: 0 });
      expect(stats.accuracy).toBeNull();
      expect(stats.grammar).toEqual({ answers: 2, accuracy: 50 });
    });

    it('the words allTime stays the words: a word answer counts there and not in grammar', () => {
      seedCards(h, ALICE, ['der Hund --- собака']);
      const question = ask(h, ALICE, 'web');
      h.services.training.answer(ALICE, 'web', { questionId: question.id, answer: rightAnswer(h, ALICE, question) });
      start(h, ALICE, 'web', 'sentences');
      answerRight(h, ALICE);
      const stats = h.services.stats.get(ALICE);
      expect(stats.allTime).toEqual({ answers: 1, correct: 1, almost: 0, wrong: 0 });
      expect(stats.accuracy).toBe(100);
      expect(stats.today.answers).toBe(2);
      expect(stats.grammar).toEqual({ answers: 1, accuracy: 100 });
    });

    it('the grammar totals are absent until the user has answered a grammar item', () => {
      expect(h.services.stats.get(ALICE)).not.toHaveProperty('grammar');
    });
  });

  describe('isolation between users', () => {
    it('user B sees none of the round, the progress, the weak forms or the statistics of user A', () => {
      start(h, ALICE, 'web', 'sentences');
      answerRight(h, ALICE);
      answerWrong(h, ALICE);
      h.services.grammar.reveal(ALICE, 'web', { itemId: activeOf(h.services.grammar.state(ALICE, 'web')).current.itemId });

      expect(h.services.grammar.state(BOB, 'web')).toEqual({ status: 'idle' });
      expect(h.services.grammar.stop(BOB, 'web')).toEqual({ stopped: false, summary: null, state: { status: 'idle' } });
      const topic = h.services.grammar.topics(BOB).topics[0]!;
      expect(topic.progress.answered).toBe(0);
      expect(topic.weak).toEqual([]);
      expect(h.services.grammar.topic(BOB, TOPIC).exercises.every((e) => e.answered === 0)).toBe(true);
      expect(h.services.stats.get(BOB).today.answers).toBe(0);
      expect(h.services.stats.get(BOB)).not.toHaveProperty('grammar');
      // …and A still sees her own.
      expect(h.services.grammar.topics(ALICE).topics[0]!.progress.answered).toBeGreaterThan(0);
    });

    it('user B cannot answer, reveal or stop user A\'s round, and A\'s rows do not change', () => {
      start(h, ALICE, 'web', 'sentences');
      const { current } = activeOf(h.services.grammar.state(ALICE, 'web'));
      // B has an own round of another exercise, so the item of A is not B's current item
      start(h, BOB, 'web', 'forms');
      const before = grammarOf(h, ALICE);

      expectAppError(() => h.services.grammar.answer(BOB, 'web', { itemId: current.itemId, answer: expectedOf(current.itemId) }), 'stale_question');
      expectAppError(() => h.services.grammar.reveal(BOB, 'web', { itemId: current.itemId }), 'stale_question');
      expect(h.services.grammar.stop(BOB, 'web').stopped).toBe(true);
      expect(h.services.grammar.state(BOB, 'web')).toEqual({ status: 'idle' });

      expect(grammarOf(h, ALICE)).toEqual(before);
      expect(activeOf(h.services.grammar.state(ALICE, 'web')).current.itemId).toBe(current.itemId);
    });

    it('B without a round cannot answer with A\'s item id: no_session, and nothing is written', () => {
      start(h, ALICE, 'web', 'sentences');
      const { current } = activeOf(h.services.grammar.state(ALICE, 'web'));
      const before = grammarOf(h, ALICE);
      expect(expectAppError(() => h.services.grammar.answer(BOB, 'web', { itemId: current.itemId, answer: 'x' }), 'no_session').details).toEqual({
        expired: false,
      });
      expect(grammarOf(h, ALICE)).toEqual(before);
    });

    it('B\'s attempts and day statistics never come from A\'s answers, and the other way round', () => {
      start(h, BOB, 'web', 'forms');
      answerRight(h, BOB);
      expect(h.services.stats.get(ALICE).today.answers).toBe(0);
      expect(h.services.grammar.topics(ALICE).topics[0]!.progress.answered).toBe(0);
      expect(h.services.grammar.topics(BOB).topics[0]!.progress.answered).toBe(1);
    });
  });

  describe('module 2: haben-sein', () => {
    const HS = 'haben-sein';
    const hsTopic = GRAMMAR_TOPICS[1]!;

    /** Every failed item of the round of the exercise, until the round is over (no requeue counts as an attempt). */
    function failRound(exercise: 'sentences' | 'context' | 'table' | 'forms'): void {
      let state = h.services.grammar.start(ALICE, 'web', { topic: HS, exercise, mode: 'continue' });
      for (let i = 0; i < 200 && state.status === 'active'; i++) state = h.services.grammar.reveal(ALICE, 'web', { itemId: state.current.itemId }).state;
    }

    it.each(['sentences', 'context', 'table', 'forms'] as const)('a %s round runs to its summary with right answers, on its own items', (exercise) => {
      let state = h.services.grammar.start(ALICE, 'web', { topic: HS, exercise, mode: 'continue' });
      const total = activeOf(state).progress.total;
      // a round holds up to 20 items; the table is one verb (7 cells), the forms are all 14 of module 2
      expect(total).toBe({ sentences: 20, context: 20, table: 7, forms: 14 }[exercise]);
      let correct = 0;
      for (let i = 0; i < 200 && state.status === 'active'; i++) {
        const { current } = state;
        expect(current.itemId.startsWith('hs-')).toBe(true);
        const result = h.services.grammar.answer(ALICE, 'web', { itemId: current.itemId, answer: expectedOf(current.itemId) });
        expect(result.verdict).toBe('correct');
        correct += 1;
        state = result.state;
      }
      expect(state).toMatchObject({ status: 'finished', summary: { topic: HS, exercise, total, answered: total, correct, wrong: 0 } });
    });

    it('a table round is one verb of module 2: haben or sein, 7 cells', () => {
      const state = activeOf(h.services.grammar.start(ALICE, 'web', { topic: HS, exercise: 'table', mode: 'continue' }));
      const verbs = new Set(hsTopic.items.filter((i) => state.current.itemId === i.id || i.exercise === 'table').map((i) => i.verb));
      const roundVerb = getGrammarItem(state.current.itemId)!.verb;
      expect(['haben', 'sein']).toContain(roundVerb);
      expect(verbs.size).toBeGreaterThan(0);
      expect(state.current).toMatchObject({ exercise: 'table', verb: roundVerb, uk: hsTopic.verbs.find((v) => v.inf === roundVerb)!.uk });
    });

    it('weak forms are per topic: failing the forms of haben in module 2 makes them weak there, and module 1 stays clean', () => {
      failRound('forms');
      failRound('forms');
      const detail = h.services.grammar.topic(ALICE, HS);
      expect(detail.weak.length).toBeGreaterThan(0);
      expect(detail.weak.every((w) => w.verb === 'haben' || w.verb === 'sein')).toBe(true);
      const weakest = detail.weak[0]!;
      expect(weakest).toMatchObject({ wrong: weakest.attempts, lastWrong: true });
      expect(weakest.form).toBe(hsTopic.verbs.find((v) => v.inf === weakest.verb)!.forms[weakest.p]);
      expect(h.services.grammar.topic(ALICE, TOPIC).weak).toEqual([]);
      const [modal, habenSein] = h.services.grammar.topics(ALICE).topics;
      expect(modal!.weak).toEqual([]);
      expect(habenSein!.weak.length).toBeGreaterThan(0);
    });

    it('the weak-forms round of module 2 targets only its weak forms', () => {
      failRound('forms');
      failRound('forms');
      const weakKeys = new Set(h.services.grammar.topic(ALICE, HS).weak.map((w) => w.formKey));
      const state = activeOf(h.services.grammar.start(ALICE, 'web', { topic: HS, exercise: 'forms', mode: 'weak' }));
      expect(state.mode).toBe('weak');
      const round = h.services.grammar.state(ALICE, 'web');
      expect(round.status).toBe('active');
      for (let i = 0; i < 40 && h.services.grammar.state(ALICE, 'web').status === 'active'; i++) {
        const current = activeOf(h.services.grammar.state(ALICE, 'web')).current;
        expect(weakKeys.has(getGrammarItem(current.itemId)!.formKey)).toBe(true);
        h.services.grammar.reveal(ALICE, 'web', { itemId: current.itemId });
      }
    });
  });

  describe('table rounds move on to other verbs', () => {
    const KONNEN_FORM = 'können:1';

    /** Two wrong first attempts of a form, written as the forms exercise writes them (a weak form for the table too). */
    function seedWeak(userId: number, formKey: string): void {
      const item = GRAMMAR_TOPICS[0]!.items.find((i) => i.formKey === formKey && i.exercise === 'forms')!;
      for (const askedAt of [1, 2]) {
        h.db
          .prepare(
            `INSERT INTO grammar_attempts (user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at)
             VALUES (?, 'web', ?, 'forms', ?, ?, 'wrong', 0, ?)`,
          )
          .run(userId, TOPIC, item.id, formKey, askedAt);
      }
    }

    /** Plays one table round: the du cell is missed once (re-asked after the row), every other cell is right. Returns the verb. */
    function playTableRound(): string {
      const started = activeOf(start(h, ALICE, 'web', 'table'));
      const verb = started.current.exercise === 'table' ? started.current.verb : '';
      let state: GrammarRoundState = started;
      const missed = new Set<string>();
      for (let i = 0; i < 40 && state.status === 'active'; i++) {
        const { current } = activeOf(state);
        // the first ask of the du cell is wrong; the re-ask after the row is right
        const wrong = current.exercise === 'table' && current.pronoun === 'du' && !missed.has(current.itemId);
        if (wrong) missed.add(current.itemId);
        state = h.services.grammar.answer(ALICE, 'web', { itemId: current.itemId, answer: wrong ? 'zzzz' : expectedOf(current.itemId) }).state;
      }
      expect(state.status).toBe('finished');
      return verb;
    }

    it('a wrong cell in a können round still finishes, and the next table round is another verb', () => {
      seedWeak(ALICE, KONNEN_FORM);
      expect(h.services.grammar.topic(ALICE, TOPIC).weak.map((w) => w.formKey)).toContain(KONNEN_FORM);
      const first = playTableRound();
      expect(first).toBe('können');
      const second = activeOf(start(h, ALICE, 'web', 'table')).current;
      expect(second.exercise === 'table' && second.verb).not.toBe('können');
    });

    it('seven table rounds in a row cover all 7 verbs and the table progress ends at 49 of 49', () => {
      seedWeak(ALICE, KONNEN_FORM);
      const verbs = Array.from({ length: 7 }, () => playTableRound());
      expect(new Set(verbs).size).toBe(7);
      expect(verbs[0]).toBe('können');
      const table = h.services.grammar.topic(ALICE, TOPIC).exercises.find((e) => e.kind === 'table')!;
      expect(table).toMatchObject({ total: 49, answered: 49 });
    });
  });
});
