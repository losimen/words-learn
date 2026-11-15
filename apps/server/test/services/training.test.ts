import { MAX_SYNONYMS, TRAINING_IDLE_MS } from '@words/core';
import type { Mode, Question } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, seedCards, seedUser, TEST_NOW } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import {
  DAY,
  HOUR,
  answerRight,
  answerWrong,
  ask,
  expectAppError,
  label,
  progressRow,
  questionOf,
  recorded,
  rightAnswer,
  rowCount,
  sessionRow,
  setProgress,
} from './support';

const FIVE = ['eins --- один', 'zwei --- два', 'drei --- три', 'vier --- чотири', 'fünf --- пʼять'];
/** Interval of box 1 (one day minus the four-hour slack). */
const BOX_1 = 72_000_000;

describe('training', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
    seedUser(h, 7);
  });
  afterEach(() => h.close());

  const training = () => h.services.training;
  const setMode = (mode: Mode) => h.services.settings.setMode(7, mode);
  const answer = (question: Question, text: string, surface: 'web' | 'bot' = 'web') =>
    training().answer(7, surface, { questionId: question.id, answer: text });
  const dayRows = () => h.db.prepare('SELECT day, answers, correct, almost, wrong FROM daily_stats WHERE user_id = 7 ORDER BY day').all();

  /** Asks `steps` questions, answering each as `verdictOf` says (default: correctly), one second apart. */
  function run(steps: number, verdictOf: (step: number, question: Question) => 'correct' | 'wrong' = () => 'correct'): Question[] {
    const asked: Question[] = [];
    for (let step = 1; step <= steps; step++) {
      const question = ask(h, 7);
      asked.push(question);
      if (verdictOf(step, question) === 'correct') answerRight(h, 7);
      else answerWrong(h, 7);
      h.clock.advance(1000);
    }
    return asked;
  }

  describe('start / state', () => {
    it('asks words only: a sentence card stays in the list but is never asked and not counted', () => {
      seedCards(h, 7, ['Ich bin zu Hause, denn ich bin krank. --- Я вдома, бо я хворий.', 'Pass auf! --- будь уважний', 'der Hund --- собака', 'auf jeden Fall --- у будь-якому випадку']);

      const asked = run(12).map((q) => q.prompt);

      expect(new Set(asked.filter((p) => /[a-zäöüß]/i.test(p) && !/[а-яіїєґ]/i.test(p)))).toEqual(new Set(['der Hund', 'auf jeden Fall']));
      expect(asked).not.toContain('Ich bin zu Hause, denn ich bin krank.');
      expect(asked).not.toContain('Я вдома, бо я хворий.');
      expect(training().getState(7, 'bot').counts.total).toBe(2);
    });

    it('with only sentence cards the training is idle, as without cards', () => {
      seedCards(h, 7, ['Ich bin krank. --- Я хворий.']);
      expect(training().start(7, 'web')).toEqual({ status: 'idle', counts: { total: 0, due: 0, fresh: 0 } });
    });

    it('without cards the state is idle with zero counts and no session row is created', () => {
      const idle = { status: 'idle', counts: { total: 0, due: 0, fresh: 0 } };
      expect(training().getState(7, 'web')).toEqual(idle);
      expect(training().start(7, 'web')).toEqual(idle);
      expect(training().start(7, 'bot')).toEqual(idle);
      expect(rowCount(h, 'training_sessions')).toBe(0);
    });

    it('start creates the session with one complete row and returns the first question', () => {
      setMode('foreign_to_native');
      const [hund] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);

      const state = training().start(7, 'web');

      expect(state).toEqual({
        status: 'asking',
        question: {
          id: 'q000000001',
          cardId: hund!.id,
          direction: 'foreign_to_native',
          prompt: 'der Hund',
          promptLang: 'de',
          answerLang: 'uk',
          tier: 'new',
          practiceStarted: false,
          askedAt: TEST_NOW,
        },
        session: { answered: 0, correct: 0, almost: 0, wrong: 0, startedAt: TEST_NOW },
        counts: { total: 2, due: 0, fresh: 2 },
      });
      expect(sessionRow(h, 7, 'web')).toEqual({
        user_id: 7,
        surface: 'web',
        question_id: 'q000000001',
        card_id: hund!.id,
        direction: 'foreign_to_native',
        tier: 'new',
        practice_started: 0,
        asked_at: TEST_NOW,
        recent_card_ids: '[]',
        answered: 0,
        correct: 0,
        almost: 0,
        wrong: 0,
        last_question_id: null,
        last_outcome: null,
        last_review: null,
        started_at: TEST_NOW,
        updated_at: TEST_NOW,
      });
    });

    it('a native_to_foreign question shows the native side and expects German', () => {
      setMode('native_to_foreign');
      const [hund] = seedCards(h, 7, ['der Hund --- собака']);
      expect(ask(h, 7)).toMatchObject({
        cardId: hund!.id,
        direction: 'native_to_foreign',
        prompt: 'собака',
        promptLang: 'uk',
        answerLang: 'de',
      });
    });

    it('starting twice returns the same question', () => {
      seedCards(h, 7, FIVE);
      const first = training().start(7, 'web');
      h.clock.advance(5000);
      const second = training().start(7, 'web');
      expect(second).toEqual(first);
      expect(questionOf(second).id).toBe(questionOf(first).id);
      expect(rowCount(h, 'training_sessions')).toBe(1);
    });

    it('getState never creates a session and reports the running one without writing', () => {
      seedCards(h, 7, FIVE);
      expect(training().getState(7, 'web')).toEqual({ status: 'idle', counts: { total: 5, due: 0, fresh: 10 } });
      expect(rowCount(h, 'training_sessions')).toBe(0);

      const started = training().start(7, 'web');
      const before = recorded(h);
      h.clock.advance(HOUR);
      expect(training().getState(7, 'web')).toEqual(started);
      expect(recorded(h)).toEqual(before);
    });

    it('the bot and the web session are independent but share the progress', () => {
      setMode('foreign_to_native');
      const [hund] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);

      const web = ask(h, 7, 'web');
      const bot = ask(h, 7, 'bot');
      expect(web.id).not.toBe(bot.id);
      expect(web.cardId).toBe(hund!.id);
      expect(bot.cardId).toBe(hund!.id);
      expect(rowCount(h, 'training_sessions')).toBe(2);

      // Answered on the web: the bot keeps its own question, but sees the changed counts and the shared progress.
      const result = answer(web, 'собака', 'web');
      expect(questionOf(result.state).id).not.toBe(web.id);
      const botState = training().getState(7, 'bot');
      expect(questionOf(botState)).toEqual(bot);
      expect(botState).toMatchObject({ session: { answered: 0 }, counts: { total: 2, due: 0, fresh: 1 } });

      h.clock.advance(1000);
      const botResult = answer(bot, 'собака', 'bot');
      // Not due any more (the web answer moved it to box 1): an early correct answer changes nothing but the counters.
      expect(botResult.outcome).toMatchObject({ verdict: 'correct', boxBefore: 1, boxAfter: 1 });
      expect(progressRow(h, hund!.id, 'foreign_to_native')).toMatchObject({ box: 1, due_at: TEST_NOW + BOX_1, seen_count: 2, correct_count: 2 });
      expect(training().getState(7, 'web')).toMatchObject({ session: { answered: 1 } });
      expect(botResult.state).toMatchObject({ session: { answered: 1 } });

      // Stopping one surface leaves the other running.
      training().stop(7, 'bot');
      expect(training().getState(7, 'bot').status).toBe('idle');
      expect(training().getState(7, 'web').status).toBe('asking');
    });

    it('sessions of different users do not touch each other', () => {
      seedUser(h, 8);
      seedCards(h, 7, ['der Hund --- собака']);
      seedCards(h, 8, ['die Katze --- кішка']);
      const mine = ask(h, 7);
      const theirs = ask(h, 8);
      expect(mine.prompt).not.toBe(theirs.prompt);
      // A question id of another user is just an unknown id.
      expectAppError(() => training().answer(7, 'web', { questionId: theirs.id, answer: 'кішка' }), 'stale_question');
      expect(rowCount(h, 'progress')).toBe(0);
    });

    it('throws not_found for a user that does not exist', () => {
      expectAppError(() => training().getState(404, 'web'), 'not_found');
      expectAppError(() => training().start(404, 'web'), 'not_found');
    });
  });

  describe('answer', () => {
    it('a correct answer moves the item to box 1, counts in the statistics and the session, and asks another card', () => {
      setMode('foreign_to_native');
      const [hund, katze] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      const question = ask(h, 7);
      h.clock.advance(2000);
      const now = TEST_NOW + 2000;

      const result = answer(question, '  Собака! ');

      expect(result.replayed).toBe(false);
      expect(result.outcome).toEqual({
        questionId: question.id,
        cardId: hund!.id,
        direction: 'foreign_to_native',
        prompt: 'der Hund',
        expected: 'собака',
        answerLang: 'uk',
        answer: 'Собака!',
        verdict: 'correct',
        revealed: false,
        reason: null,
        transliterated: false,
        articleMismatch: false,
        umlautMissing: false,
        dictionaryForm: null,
        confusedWith: null,
        alsoAccepted: [],
        boxBefore: 0,
        boxAfter: 1,
        accepted: false,
      });
      expect(progressRow(h, hund!.id, 'foreign_to_native')).toEqual({
        box: 1,
        due_at: now + 72_000_000,
        seen_count: 1,
        correct_count: 1,
        almost_count: 0,
        wrong_count: 0,
        last_seen_at: now,
      });
      expect(dayRows()).toEqual([{ day: '2023-11-15', answers: 1, correct: 1, almost: 0, wrong: 0 }]);
      expect(result.state).toEqual({
        status: 'asking',
        question: {
          id: 'q000000002',
          cardId: katze!.id,
          direction: 'foreign_to_native',
          prompt: 'die Katze',
          promptLang: 'de',
          answerLang: 'uk',
          tier: 'new',
          practiceStarted: false,
          askedAt: now,
        },
        session: { answered: 1, correct: 1, almost: 0, wrong: 0, startedAt: TEST_NOW },
        counts: { total: 2, due: 0, fresh: 1 },
      });
      expect(sessionRow(h, 7, 'web')).toMatchObject({
        question_id: 'q000000002',
        card_id: katze!.id,
        answered: 1,
        correct: 1,
        recent_card_ids: JSON.stringify([hund!.id]),
        last_question_id: question.id,
        last_outcome: JSON.stringify(result.outcome),
        started_at: TEST_NOW,
        asked_at: now,
        updated_at: now,
      });
      expect(training().getState(7, 'web')).toEqual(result.state);
    });

    it('an almost answer lifts a new item to box 1 and counts as almost', () => {
      setMode('native_to_foreign');
      const [card] = seedCards(h, 7, ['der Schrank --- шафа', 'die Katze --- кішка']);
      const result = answer(ask(h, 7), 'der Schrnk');

      expect(result.outcome).toMatchObject({ verdict: 'almost', reason: 'typo', expected: 'der Schrank', answer: 'der Schrnk', boxBefore: 0, boxAfter: 1 });
      expect(progressRow(h, card!.id, 'native_to_foreign')).toMatchObject({ box: 1, due_at: TEST_NOW + BOX_1, seen_count: 1, almost_count: 1, correct_count: 0 });
      expect(dayRows()).toEqual([{ day: '2023-11-15', answers: 1, correct: 0, almost: 1, wrong: 0 }]);
      expect(result.state).toMatchObject({ session: { answered: 1, correct: 0, almost: 1, wrong: 0 } });
    });

    it('an almost answer on a due item keeps its box and reschedules it', () => {
      setMode('native_to_foreign');
      const [card] = seedCards(h, 7, ['die Katze --- кішка']);
      setProgress(h, card!.id, 'native_to_foreign', 3, TEST_NOW - 1);
      const question = ask(h, 7);
      expect(question.tier).toBe('due');

      const result = answer(question, 'die Kazze');

      expect(result.outcome).toMatchObject({ verdict: 'almost', reason: 'typo', boxBefore: 3, boxAfter: 3 });
      expect(progressRow(h, card!.id, 'native_to_foreign')).toMatchObject({ box: 3, due_at: TEST_NOW + 590_400_000, seen_count: 2 });
    });

    it('a wrong answer on a new item leaves it in box 0, due at once', () => {
      setMode('foreign_to_native');
      const [card] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      const result = answer(ask(h, 7), 'sobaka');

      expect(result.outcome).toMatchObject({ verdict: 'wrong', reason: null, answer: 'sobaka', expected: 'собака', boxBefore: 0, boxAfter: 0 });
      expect(progressRow(h, card!.id, 'foreign_to_native')).toMatchObject({ box: 0, due_at: TEST_NOW, seen_count: 1, wrong_count: 1 });
      expect(dayRows()).toEqual([{ day: '2023-11-15', answers: 1, correct: 0, almost: 0, wrong: 1 }]);
      expect(result.state).toMatchObject({ session: { answered: 1, wrong: 1 }, counts: { total: 2, due: 1, fresh: 1 } });
    });

    it('accept: a wrong typed answer becomes an alternative translation and is graded again as correct', () => {
      setMode('foreign_to_native');
      const [card] = seedCards(h, 7, ['ruhig --- тихий', 'die Katze --- кішка']);
      const asked = ask(h, 7);
      answer(asked, 'спокійний');

      const result = training().accept(7, 'web', { questionId: asked.id });

      expect(result.replayed).toBe(false);
      expect(result.card).toMatchObject({ foreign: 'ruhig', native: 'спокійний' });
      expect(result.outcome).toMatchObject({ verdict: 'correct', accepted: true, answer: 'спокійний', boxBefore: 0, boxAfter: 1 });
      expect(progressRow(h, card!.id, 'foreign_to_native')).toMatchObject({ box: 1, seen_count: 1, correct_count: 1, wrong_count: 0 });
      expect(dayRows()).toEqual([{ day: '2023-11-15', answers: 1, correct: 1, almost: 0, wrong: 0 }]);
      expect(result.state).toMatchObject({ session: { answered: 1, correct: 1, wrong: 0 }, counts: { total: 3 } });

      // Once only: a repeat writes nothing, and the alternative is accepted from now on.
      const again = training().accept(7, 'web', { questionId: asked.id });
      expect(again).toMatchObject({ replayed: true, outcome: { accepted: true }, card: { id: result.card.id } });
      expect(rowCount(h, 'cards')).toBe(3);
      expect(dayRows()).toEqual([{ day: '2023-11-15', answers: 1, correct: 1, almost: 0, wrong: 0 }]);
    });

    it('accept: the other direction adds the typed German word; only the answer given last can be accepted', () => {
      setMode('native_to_foreign');
      seedCards(h, 7, ['ruhig --- тихий', 'die Katze --- кішка']);
      const first = ask(h, 7);
      answer(first, 'still');
      expect(training().accept(7, 'web', { questionId: first.id }).card).toMatchObject({ foreign: 'still', native: 'тихий' });

      const second = ask(h, 7);
      answer(second, 'qqqq');
      expectAppError(() => training().accept(7, 'web', { questionId: first.id }), 'stale_question');
      expectAppError(() => training().accept(7, 'bot', { questionId: second.id }), 'no_session');
    });

    it('accept: a right or revealed answer cannot be accepted', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      const right = ask(h, 7);
      answerRight(h, 7);
      expectAppError(() => training().accept(7, 'web', { questionId: right.id }), 'stale_question');
      const revealed = ask(h, 7);
      training().reveal(7, 'web', { questionId: revealed.id });
      expectAppError(() => training().accept(7, 'web', { questionId: revealed.id }), 'stale_question');
    });

    it('a wrong answer on a due item resets it to box 0', () => {
      setMode('foreign_to_native');
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      setProgress(h, card!.id, 'foreign_to_native', 5, TEST_NOW - 1);
      const result = answer(ask(h, 7), 'кішка');
      expect(result.outcome).toMatchObject({ verdict: 'wrong', boxBefore: 5, boxAfter: 0 });
      expect(progressRow(h, card!.id, 'foreign_to_native')).toMatchObject({ box: 0, due_at: TEST_NOW });
    });

    it('a wrong answer on a not-due box-4 item costs two levels and makes it due now', () => {
      setMode('foreign_to_native');
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      setProgress(h, card!.id, 'foreign_to_native', 4, TEST_NOW + 5 * DAY);
      const question = ask(h, 7);
      expect(question.tier).toBe('practice');

      const result = answer(question, 'кішка');

      expect(result.outcome).toMatchObject({ verdict: 'wrong', boxBefore: 4, boxAfter: 2 });
      expect(progressRow(h, card!.id, 'foreign_to_native')).toMatchObject({ box: 2, due_at: TEST_NOW, wrong_count: 1 });
      expect(questionOf(result.state).tier).toBe('due');
    });

    it('an early correct answer leaves the box and the due date alone', () => {
      setMode('foreign_to_native');
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      setProgress(h, card!.id, 'foreign_to_native', 2, TEST_NOW + 3 * DAY, 4);

      const result = answer(ask(h, 7), 'собака');

      expect(result.outcome).toMatchObject({ verdict: 'correct', boxBefore: 2, boxAfter: 2 });
      expect(progressRow(h, card!.id, 'foreign_to_native')).toMatchObject({
        box: 2,
        due_at: TEST_NOW + 3 * DAY,
        seen_count: 5,
        correct_count: 1,
        last_seen_at: TEST_NOW,
      });
    });

    it('a correct answer on a due item promotes it by one box', () => {
      setMode('foreign_to_native');
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      setProgress(h, card!.id, 'foreign_to_native', 1, TEST_NOW);
      const result = answer(ask(h, 7), 'собака');
      expect(result.outcome).toMatchObject({ boxBefore: 1, boxAfter: 2 });
      expect(progressRow(h, card!.id, 'foreign_to_native')).toMatchObject({ box: 2, due_at: TEST_NOW + 244_800_000 });
    });

    it('an answer of 1001 characters is wrong without being compared', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака']);
      const result = answer(ask(h, 7), 'я'.repeat(1001));
      expect(result.outcome).toMatchObject({ verdict: 'wrong', reason: null, boxAfter: 0 });
      expect(result.outcome.answer).toHaveLength(1001);
    });

    it('accepts ae/oe/ue/ss for umlauts and says so', () => {
      setMode('native_to_foreign');
      seedCards(h, 7, ['schön --- гарний']);
      expect(answer(ask(h, 7), 'schoen').outcome).toMatchObject({ verdict: 'correct', transliterated: true, umlautMissing: false, answerLang: 'de' });
    });

    it('reports a bare vowel instead of an umlaut as umlautMissing', () => {
      setMode('native_to_foreign');
      seedCards(h, 7, ['schön --- гарний']);
      expect(answer(ask(h, 7), 'schon').outcome).toMatchObject({
        verdict: 'almost',
        reason: 'typo',
        umlautMissing: true,
        transliterated: false,
        dictionaryForm: null,
        confusedWith: null,
      });
    });

    it('reports a wrong article as articleMismatch', () => {
      setMode('native_to_foreign');
      seedCards(h, 7, ['der Hund --- собака']);
      expect(answer(ask(h, 7), 'die Hund').outcome).toMatchObject({ verdict: 'wrong', articleMismatch: true, reason: null });
    });

    it('checks against the text stored at answer time: editing the asked card is harmless', () => {
      setMode('foreign_to_native');
      const [card] = seedCards(h, 7, ['der Hund --- сабака']);
      const question = ask(h, 7);
      h.services.cards.update(7, card!.id, { native: 'собака' });
      expect(questionOf(training().getState(7, 'web'))).toEqual(question);
      expect(answer(question, 'собака').outcome).toMatchObject({ verdict: 'correct', expected: 'собака' });
    });

    it('the day of the statistics is the day in the time zone of the user', () => {
      h.services.users.upsertFromTelegram({ id: 7, firstName: 'Тест', username: 'tester' }, { timezone: 'America/New_York' });
      seedCards(h, 7, ['der Hund --- собака']);
      answerRight(h, 7);
      // TEST_NOW is 22:13 UTC on 14 November: still the 14th in New York, already the 15th in Kyiv.
      expect(dayRows()).toEqual([{ day: '2023-11-14', answers: 1, correct: 1, almost: 0, wrong: 0 }]);
    });
  });

  describe('exactly once', () => {
    beforeEach(() => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім']);
    });

    it('answering the same question twice replays the recorded outcome and writes nothing', () => {
      const question = ask(h, 7);
      const first = answer(question, 'собака');
      const before = recorded(h);
      h.clock.advance(1000);

      const second = answer(question, 'зовсім інше');

      expect(second.replayed).toBe(true);
      expect(second.outcome).toEqual(first.outcome);
      expect(second.outcome).toMatchObject({ verdict: 'correct', answer: 'собака' });
      expect(second.state).toEqual(first.state);
      expect(questionOf(second.state).id).not.toBe(question.id);
      expect(recorded(h)).toEqual(before);
      expect(dayRows()).toEqual([{ day: '2023-11-15', answers: 1, correct: 1, almost: 0, wrong: 0 }]);

      // And a third time, with the very same text.
      const third = answer(question, 'собака');
      expect(third).toEqual(second);
      expect(recorded(h)).toEqual(before);
    });

    it('reveal after answer replays the answer', () => {
      const question = ask(h, 7);
      const first = answer(question, 'собака');
      const before = recorded(h);

      const second = training().reveal(7, 'web', { questionId: question.id });

      expect(second).toEqual({ ...first, replayed: true });
      expect(second.outcome).toMatchObject({ verdict: 'correct', revealed: false });
      expect(recorded(h)).toEqual(before);
    });

    it('answer after reveal replays the reveal', () => {
      const question = ask(h, 7);
      const first = training().reveal(7, 'web', { questionId: question.id });
      const before = recorded(h);

      const second = answer(question, 'собака');

      expect(second).toEqual({ ...first, replayed: true });
      expect(second.outcome).toMatchObject({ verdict: 'wrong', revealed: true, answer: null });
      expect(recorded(h)).toEqual(before);
    });

    it('only the question answered last can be replayed: an older id is stale', () => {
      const first = ask(h, 7);
      answer(first, 'собака');
      const second = ask(h, 7);
      answer(second, 'кішка');
      const before = recorded(h);

      expectAppError(() => answer(first, 'собака'), 'stale_question');
      expectAppError(() => training().reveal(7, 'web', { questionId: first.id }), 'stale_question');
      expect(recorded(h)).toEqual(before);
      expect(answer(second, 'кішка').replayed).toBe(true);
    });

    it('an id that is neither current nor the last answered is stale and nothing changes', () => {
      answerRight(h, 7);
      const before = recorded(h);
      expectAppError(() => training().answer(7, 'web', { questionId: 'q999999999', answer: 'собака' }), 'stale_question');
      expectAppError(() => training().reveal(7, 'web', { questionId: 'q999999999' }), 'stale_question');
      expect(recorded(h)).toEqual(before);
    });

    it('after stop and start the old id is stale', () => {
      const question = ask(h, 7);
      answer(question, 'собака');
      const pending = ask(h, 7);
      training().stop(7, 'web');
      const fresh = ask(h, 7);
      const before = recorded(h);

      expectAppError(() => answer(question, 'собака'), 'stale_question');
      expectAppError(() => answer(pending, 'кішка'), 'stale_question');
      expect(recorded(h)).toEqual(before);
      expect(fresh.id).not.toBe(pending.id);
    });

    it('the replay is per surface: the other surface does not know that id', () => {
      const question = ask(h, 7, 'web');
      answer(question, 'собака', 'web');
      ask(h, 7, 'bot');
      expectAppError(() => answer(question, 'собака', 'bot'), 'stale_question');
    });

    it('a replay returns the current state even when the asked card has vanished meanwhile', () => {
      const question = ask(h, 7);
      const first = answer(question, 'собака');
      const next = questionOf(first.state);
      h.services.cards.remove(7, next.cardId);

      const replay = answer(question, 'собака');

      expect(replay.replayed).toBe(true);
      expect(replay.outcome).toEqual(first.outcome);
      const repaired = questionOf(replay.state);
      expect(repaired.id).not.toBe(next.id);
      expect(repaired.cardId).not.toBe(next.cardId);
      expect(replay.state).toMatchObject({ session: { answered: 1, correct: 1 } });
    });
  });

  describe('idle expiry', () => {
    beforeEach(() => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    });

    it('getState after more than four idle hours is idle and the row is gone', () => {
      answerRight(h, 7);
      h.clock.advance(TRAINING_IDLE_MS + 1);
      expect(training().getState(7, 'web')).toEqual({ status: 'idle', counts: { total: 2, due: 0, fresh: 1 } });
      expect(sessionRow(h, 7, 'web')).toBeUndefined();
    });

    it('exactly four hours is still an active session', () => {
      const question = ask(h, 7);
      h.clock.advance(TRAINING_IDLE_MS);
      expect(questionOf(training().getState(7, 'web'))).toEqual(question);
      expect(answer(question, 'собака').replayed).toBe(false);
    });

    it('the idle time counts from the last question asked, not from the start of the session', () => {
      ask(h, 7);
      h.clock.advance(3 * HOUR);
      answerRight(h, 7);
      h.clock.advance(3 * HOUR);
      expect(training().getState(7, 'web').status).toBe('asking');
    });

    it('start after the expiry begins a new session with zero counters and a fresh pick', () => {
      const old = ask(h, 7);
      answerWrong(h, 7);
      h.clock.advance(TRAINING_IDLE_MS + 1);

      const state = training().start(7, 'web');

      const fresh = questionOf(state);
      expect(fresh.id).not.toBe(old.id);
      expect(fresh.askedAt).toBe(h.clock.now());
      // The failed card is due and the cool-down list is empty again: it is the first pick.
      expect(fresh).toMatchObject({ cardId: old.cardId, tier: 'due' });
      expect(state).toMatchObject({ session: { answered: 0, correct: 0, almost: 0, wrong: 0, startedAt: h.clock.now() } });
      expect(sessionRow(h, 7, 'web')).toMatchObject({ recent_card_ids: '[]', last_question_id: null, last_outcome: null });
    });

    it.each(['answer', 'reveal'] as const)('%s after the expiry is no_session with expired: true and records nothing', (method) => {
      const question = ask(h, 7);
      h.clock.advance(TRAINING_IDLE_MS + 1);

      const error = expectAppError(
        () =>
          method === 'answer'
            ? training().answer(7, 'web', { questionId: question.id, answer: 'собака' })
            : training().reveal(7, 'web', { questionId: question.id }),
        'no_session',
      );

      expect(error.details).toEqual({ expired: true });
      expect(rowCount(h, 'progress')).toBe(0);
      expect(rowCount(h, 'daily_stats')).toBe(0);
      // The ended session is removed; from then on there simply is none.
      expect(sessionRow(h, 7, 'web')).toBeUndefined();
      const again = expectAppError(() => training().answer(7, 'web', { questionId: question.id, answer: 'собака' }), 'no_session');
      expect(again.details).toEqual({ expired: false });
    });

    it('a replay of the last answer is not possible after the expiry either', () => {
      const question = ask(h, 7);
      answer(question, 'собака');
      h.clock.advance(TRAINING_IDLE_MS + 1);
      expect(expectAppError(() => answer(question, 'собака'), 'no_session').details).toEqual({ expired: true });
    });

    it('stop on an expired row still returns its summary', () => {
      answerRight(h, 7);
      answerWrong(h, 7);
      h.clock.advance(TRAINING_IDLE_MS + HOUR);
      expect(training().stop(7, 'web')).toEqual({
        stopped: true,
        summary: { answered: 2, correct: 1, almost: 0, wrong: 1, startedAt: TEST_NOW },
        state: { status: 'idle', counts: { total: 2, due: 1, fresh: 0 } },
      });
      expect(sessionRow(h, 7, 'web')).toBeUndefined();
    });

    it('without a session answer and reveal are no_session with expired: false', () => {
      expect(expectAppError(() => training().answer(7, 'web', { questionId: 'q000000001', answer: 'x' }), 'no_session').details).toEqual({ expired: false });
      expect(expectAppError(() => training().reveal(7, 'web', { questionId: 'q000000001' }), 'no_session').details).toEqual({ expired: false });
    });

    it('expires each surface on its own', () => {
      ask(h, 7, 'web');
      h.clock.advance(3 * HOUR);
      ask(h, 7, 'bot');
      h.clock.advance(HOUR + 1);
      expect(training().getState(7, 'web').status).toBe('idle');
      expect(training().getState(7, 'bot').status).toBe('asking');
    });
  });

  describe('synonyms', () => {
    it('two cards with the same foreign key: either native is accepted in foreign_to_native', () => {
      setMode('foreign_to_native');
      const [first, second] = seedCards(h, 7, ['der Hund --- собака', 'Der Hund! --- пес']);
      const question = ask(h, 7);
      expect(question).toMatchObject({ cardId: first!.id, prompt: 'der Hund' });

      const result = answer(question, 'пес');

      expect(result.outcome).toMatchObject({ verdict: 'correct', cardId: first!.id, expected: 'собака', answer: 'пес', alsoAccepted: ['пес'] });
      // Progress is written only for the asked card.
      expect(progressRow(h, first!.id, 'foreign_to_native')).toMatchObject({ box: 1 });
      expect(progressRow(h, second!.id, 'foreign_to_native')).toBeUndefined();
      expect(rowCount(h, 'progress')).toBe(1);
    });

    it('the own translation of the asked card is accepted as well and the synonym is listed', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака', 'der Hund --- пес']);
      expect(answer(ask(h, 7), 'собака').outcome).toMatchObject({ verdict: 'correct', expected: 'собака', alsoAccepted: ['пес'] });
    });

    it('two cards with the same native key: either foreign is accepted in native_to_foreign', () => {
      setMode('native_to_foreign');
      const [first, second] = seedCards(h, 7, ['der Hund --- собака', 'das Hündchen --- Собака']);
      const question = ask(h, 7);
      expect(question).toMatchObject({ cardId: first!.id, prompt: 'собака' });

      const result = answer(question, 'das Hündchen');

      expect(result.outcome).toMatchObject({ verdict: 'correct', expected: 'der Hund', alsoAccepted: ['das Hündchen'] });
      expect(progressRow(h, first!.id, 'native_to_foreign')).toMatchObject({ box: 1 });
      expect(progressRow(h, second!.id, 'native_to_foreign')).toBeUndefined();
    });

    it('a card with the same text on the other side is not a synonym', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      expect(answer(ask(h, 7), 'кішка').outcome).toMatchObject({ verdict: 'wrong', alsoAccepted: [] });
    });

    it("another user's card with the same prompt is not accepted", () => {
      seedUser(h, 8);
      seedCards(h, 8, ['der Hund --- пес']);
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака']);
      expect(answer(ask(h, 7), 'пес').outcome).toMatchObject({ verdict: 'wrong', alsoAccepted: [] });
    });

    it('lists at most five other accepted translations', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['gehen --- йти', 'gehen --- іти', 'gehen --- ходити', 'gehen --- піти', 'gehen --- їхати', 'gehen --- крокувати', 'gehen --- рушати']);
      expect(answer(ask(h, 7), 'йти').outcome.alsoAccepted).toEqual(['іти', 'ходити', 'піти', 'їхати', 'крокувати']);
    });

    it('with 25 synonym cards only the first 20 (by id) are accepted: the text of the 21st is wrong', () => {
      setMode('foreign_to_native');
      // Short tokens (up to 4 letters) are never forgiven a typo, so the translations cannot match each other.
      const natives = Array.from({ length: 25 }, (_, i) => `д${String(i).padStart(2, '0')}`);
      const cards = seedCards(h, 7, natives.map((native) => `das Wort --- ${native}`));
      expect(cards).toHaveLength(25);
      expect(MAX_SYNONYMS).toBe(20);

      // Asked: card 0. Accepted besides its own text: the next 20 cards (indices 1..20). Index 21 is the 21st synonym.
      const first = ask(h, 7);
      expect(first.cardId).toBe(cards[0]!.id);
      const twentyFirst = answer(first, natives[21]!);
      expect(twentyFirst.outcome).toMatchObject({ verdict: 'wrong', expected: natives[0] });
      expect(twentyFirst.outcome.alsoAccepted).toEqual(natives.slice(1, 6));

      // The failed card is due at once: a new session asks it again, and the 20th synonym is still accepted.
      training().stop(7, 'web');
      const again = ask(h, 7);
      expect(again).toMatchObject({ cardId: cards[0]!.id, tier: 'due' });
      expect(answer(again, natives[20]!).outcome).toMatchObject({ verdict: 'correct', expected: natives[0] });
    });
  });

  describe('confusion guard', () => {
    it('a typo that is exactly another card of the user is wrong and names that card', () => {
      setMode('native_to_foreign');
      const [lieben] = seedCards(h, 7, ['lieben --- любити', 'leben --- жити']);
      const question = ask(h, 7);
      expect(question.prompt).toBe('любити');

      const result = answer(question, 'Leben');

      expect(result.outcome).toMatchObject({
        verdict: 'wrong',
        reason: null,
        confusedWith: { foreign: 'leben', native: 'жити' },
        expected: 'lieben',
        boxBefore: 0,
        boxAfter: 0,
      });
      expect(progressRow(h, lieben!.id, 'native_to_foreign')).toMatchObject({ box: 0, wrong_count: 1, almost_count: 0 });
      expect(dayRows()).toEqual([{ day: '2023-11-15', answers: 1, correct: 0, almost: 0, wrong: 1 }]);
    });

    it('the same typo without the other card is almost', () => {
      setMode('native_to_foreign');
      const [lieben] = seedCards(h, 7, ['lieben --- любити', 'das Haus --- дім']);
      const result = answer(ask(h, 7), 'leben');
      expect(result.outcome).toMatchObject({ verdict: 'almost', reason: 'typo', confusedWith: null, boxAfter: 1 });
      expect(progressRow(h, lieben!.id, 'native_to_foreign')).toMatchObject({ box: 1, almost_count: 1 });
    });

    it('German answers are compared in their ae/oe/ue/ss folding: koennen is caught as können', () => {
      setMode('native_to_foreign');
      seedCards(h, 7, ['kennen --- знати', 'können --- могти']);
      const question = ask(h, 7);
      expect(question.prompt).toBe('знати');
      expect(answer(question, 'koennen').outcome).toMatchObject({
        verdict: 'wrong',
        reason: null,
        confusedWith: { foreign: 'können', native: 'могти' },
      });
    });

    it('the folding is the whole chain of the search, ß included: Masse is caught as Maße', () => {
      setMode('native_to_foreign');
      seedCards(h, 7, ['die Messe --- ярмарок', 'die Maße --- розміри']);
      const question = ask(h, 7);
      expect(question.prompt).toBe('ярмарок');
      expect(answer(question, 'die Masse').outcome).toMatchObject({
        verdict: 'wrong',
        reason: null,
        expected: 'die Messe',
        confusedWith: { foreign: 'die Maße', native: 'розміри' },
      });
    });

    it('an answer in another language than German is compared as it was typed, without the German folding', () => {
      setMode('foreign_to_native');
      // Ukrainian answers that happen to carry an umlaut: `ö` is then a letter like any other, not a spelling of `oe`.
      seedCards(h, 7, ['Herr Müller --- пан Müller', 'Herr Möller --- пан Möller']);
      const question = ask(h, 7);
      expect(question).toMatchObject({ prompt: 'Herr Müller', answerLang: 'uk' });
      expect(answer(question, 'пан Möller').outcome).toMatchObject({
        verdict: 'wrong',
        reason: null,
        expected: 'пан Müller',
        confusedWith: { foreign: 'Herr Möller', native: 'пан Möller' },
      });
    });

    it('in foreign_to_native the guard works on the native keys', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['die Familie --- родина', 'die Stunde --- година']);
      const question = ask(h, 7);
      expect(question.prompt).toBe('die Familie');
      expect(answer(question, 'Година').outcome).toMatchObject({
        verdict: 'wrong',
        reason: null,
        confusedWith: { foreign: 'die Stunde', native: 'година' },
      });
    });

    it('a synonym of the asked card is never reported as a confusion', () => {
      setMode('native_to_foreign');
      // 22 cards with the prompt «любити»: the asked one, 20 accepted synonyms, and `leben` as the 21st, which is
      // not among the accepted texts any more - a typo-level match of `lieben` that is the text of another card.
      const fillers = Array.from({ length: 20 }, (_, i) => `w${String(i).padStart(2, '0')} --- любити`);
      seedCards(h, 7, ['lieben --- любити', ...fillers, 'leben --- любити']);
      const question = ask(h, 7);
      expect(question.prompt).toBe('любити');
      expect(answer(question, 'leben').outcome).toMatchObject({ verdict: 'almost', reason: 'typo', confusedWith: null, expected: 'lieben' });
    });

    it("another user's card is never a confusion", () => {
      seedUser(h, 8);
      seedCards(h, 8, ['leben --- жити']);
      setMode('native_to_foreign');
      seedCards(h, 7, ['lieben --- любити']);
      expect(answer(ask(h, 7), 'leben').outcome).toMatchObject({ verdict: 'almost', confusedWith: null });
    });

    it('takes the oldest of several confusable cards', () => {
      setMode('native_to_foreign');
      seedCards(h, 7, ['lieben --- любити', 'leben --- жити', 'Leben! --- існувати']);
      expect(answer(ask(h, 7), 'leben').outcome.confusedWith).toEqual({ foreign: 'leben', native: 'жити' });
    });

    it('leaves other almost reasons alone', () => {
      setMode('native_to_foreign');
      seedCards(h, 7, ['der Hund --- собака', 'Hund --- песик']);
      // `Hund` is the text of another card, but the reason is the missing article, not a typo.
      expect(answer(ask(h, 7), 'Hund').outcome).toMatchObject({ verdict: 'almost', reason: 'article_missing', confusedWith: null });
    });
  });

  describe('ids and errors', () => {
    beforeEach(() => {
      setMode('foreign_to_native');
    });

    it('a wrong questionId is stale_question and nothing changes', () => {
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      const question = ask(h, 7);
      const before = recorded(h);

      expectAppError(() => training().answer(7, 'web', { questionId: 'nope', answer: 'собака' }), 'stale_question');
      expectAppError(() => training().reveal(7, 'web', { questionId: 'nope' }), 'stale_question');

      expect(recorded(h)).toEqual(before);
      expect(questionOf(training().getState(7, 'web'))).toEqual(question);
    });

    it('without a session answer is no_session', () => {
      seedCards(h, 7, ['der Hund --- собака']);
      expectAppError(() => training().answer(7, 'web', { questionId: 'q000000001', answer: 'собака' }), 'no_session');
      // A session on the other surface does not count.
      ask(h, 7, 'bot');
      expectAppError(() => training().answer(7, 'web', { questionId: 'q000000001', answer: 'собака' }), 'no_session');
    });

    it('when the asked card was deleted the answer is stale and getState returns a fresh question', () => {
      const [hund, katze] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім']);
      answerRight(h, 7);
      const question = ask(h, 7);
      expect(question.cardId).toBe(katze!.id);
      h.services.cards.remove(7, katze!.id);
      const before = recorded(h);

      expectAppError(() => answer(question, 'кішка'), 'stale_question');
      expectAppError(() => training().reveal(7, 'web', { questionId: question.id }), 'stale_question');
      expect(recorded(h)).toEqual(before);

      h.clock.advance(1000);
      const state = training().getState(7, 'web');
      const fresh = questionOf(state);
      expect(fresh.id).not.toBe(question.id);
      expect(fresh.cardId).not.toBe(katze!.id);
      expect(fresh.askedAt).toBe(h.clock.now());
      // The counters and the cool-down list survive the repair.
      expect(state).toMatchObject({ session: { answered: 1, correct: 1, startedAt: TEST_NOW }, counts: { total: 2 } });
      expect(sessionRow(h, 7, 'web')).toMatchObject({ card_id: fresh.cardId, recent_card_ids: JSON.stringify([hund!.id]) });
      // The repaired question is now the one and only current question.
      expect(questionOf(training().start(7, 'web'))).toEqual(fresh);
      expect(answer(fresh, rightAnswer(h, 7, fresh)).outcome.verdict).toBe('correct');
    });

    it('the repair keeps the cool-down list: a card that has just failed is not asked again at once', () => {
      const [, zwei] = seedCards(h, 7, ['eins --- один', 'zwei --- два', 'drei --- три']);
      answerWrong(h, 7); // `eins` is due at once, but cooling down
      expect(ask(h, 7).cardId).toBe(zwei!.id);
      h.services.cards.remove(7, zwei!.id);
      expect(questionOf(training().getState(7, 'web'))).toMatchObject({ prompt: 'drei', tier: 'new' });
    });

    it('start repairs a session whose card was deleted in the same way', () => {
      const [hund] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      const question = ask(h, 7);
      h.services.cards.remove(7, hund!.id);
      const fresh = questionOf(training().start(7, 'web'));
      expect(fresh.id).not.toBe(question.id);
      expect(fresh.prompt).toBe('die Katze');
    });

    it('when the deleted card was the last one the session ends: idle and the row is gone', () => {
      const [hund] = seedCards(h, 7, ['der Hund --- собака']);
      const question = ask(h, 7);
      h.services.cards.remove(7, hund!.id);

      expectAppError(() => answer(question, 'собака'), 'stale_question');
      expect(sessionRow(h, 7, 'web')).toBeDefined();
      expect(training().getState(7, 'web')).toEqual({ status: 'idle', counts: { total: 0, due: 0, fresh: 0 } });
      expect(sessionRow(h, 7, 'web')).toBeUndefined();

      // The same through start().
      const [again] = seedCards(h, 7, ['der Hund --- собака']);
      ask(h, 7);
      h.services.cards.remove(7, again!.id);
      expect(training().start(7, 'web')).toEqual({ status: 'idle', counts: { total: 0, due: 0, fresh: 0 } });
      expect(sessionRow(h, 7, 'web')).toBeUndefined();
    });
  });

  describe('reveal', () => {
    it('counts as a wrong answer, shows the canonical answer and asks the next question', () => {
      setMode('foreign_to_native');
      const [hund, katze] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка', 'der Hund --- пес']);
      setProgress(h, hund!.id, 'foreign_to_native', 3, TEST_NOW - 1, 2);
      const question = ask(h, 7);
      expect(question).toMatchObject({ cardId: hund!.id, tier: 'due' });

      const result = training().reveal(7, 'web', { questionId: question.id });

      expect(result.replayed).toBe(false);
      expect(result.outcome).toEqual({
        questionId: question.id,
        cardId: hund!.id,
        direction: 'foreign_to_native',
        prompt: 'der Hund',
        expected: 'собака',
        answerLang: 'uk',
        answer: null,
        verdict: 'wrong',
        revealed: true,
        reason: null,
        transliterated: false,
        articleMismatch: false,
        umlautMissing: false,
        dictionaryForm: null,
        confusedWith: null,
        alsoAccepted: ['пес'],
        boxBefore: 3,
        boxAfter: 0,
        accepted: false,
      });
      expect(progressRow(h, hund!.id, 'foreign_to_native')).toMatchObject({ box: 0, due_at: TEST_NOW, seen_count: 3, wrong_count: 1 });
      expect(dayRows()).toEqual([{ day: '2023-11-15', answers: 1, correct: 0, almost: 0, wrong: 1 }]);
      expect(result.state).toMatchObject({
        status: 'asking',
        question: { id: 'q000000002', cardId: katze!.id },
        session: { answered: 1, correct: 0, almost: 0, wrong: 1 },
      });
      expect(sessionRow(h, 7, 'web')).toMatchObject({ last_question_id: question.id, recent_card_ids: JSON.stringify([hund!.id]) });
    });
  });

  describe('stop', () => {
    it('returns the summary, deletes the row, and a second stop reports that nothing was running', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім']);
      answerRight(h, 7);
      answerWrong(h, 7);
      answer(ask(h, 7), 'дим');

      expect(training().stop(7, 'web')).toEqual({
        stopped: true,
        summary: { answered: 3, correct: 1, almost: 0, wrong: 2, startedAt: TEST_NOW },
        state: { status: 'idle', counts: { total: 3, due: 2, fresh: 0 } },
      });
      expect(sessionRow(h, 7, 'web')).toBeUndefined();
      expect(training().stop(7, 'web')).toEqual({ stopped: false, summary: null, state: { status: 'idle', counts: { total: 3, due: 2, fresh: 0 } } });
      // Progress and statistics stay.
      expect(rowCount(h, 'progress')).toBe(3);
      expect(dayRows()).toEqual([{ day: '2023-11-15', answers: 3, correct: 1, almost: 0, wrong: 2 }]);
    });

    it('without cards and without a session it never throws', () => {
      expect(training().stop(7, 'bot')).toEqual({ stopped: false, summary: null, state: { status: 'idle', counts: { total: 0, due: 0, fresh: 0 } } });
    });
  });

  describe('scheduling integration', () => {
    it('after a wrong answer the card returns after three other cards (five cards)', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, FIVE);
      const asked = run(9, (step) => (step === 2 ? 'wrong' : 'correct'));
      // Simulation S2 of the specification.
      expect(asked.map(label)).toEqual(['1F:new', '2F:new', '3F:new', '4F:new', '5F:new', '2F:due', '1F:practice', '3F:practice', '4F:practice']);
    });

    it('with a single card it repeats', () => {
      setMode('foreign_to_native');
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      const asked = run(3);
      expect(asked.map((q) => q.cardId)).toEqual([card!.id, card!.id, card!.id]);
      expect(asked.map((q) => q.tier)).toEqual(['new', 'practice', 'practice']);
      expect(new Set(asked.map((q) => q.id)).size).toBe(3);
    });

    it('a mode change in the middle of a session affects the next pick only', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      const question = ask(h, 7);
      setMode('native_to_foreign');

      expect(questionOf(training().getState(7, 'web'))).toEqual(question);
      const result = answer(question, 'собака');

      // Answered as it was asked ...
      expect(result.outcome).toMatchObject({ verdict: 'correct', direction: 'foreign_to_native', expected: 'собака' });
      // ... and the next question follows the new mode.
      expect(questionOf(result.state)).toMatchObject({ direction: 'native_to_foreign', prompt: 'кішка', answerLang: 'de' });
      expect(result.state.counts).toEqual({ total: 2, due: 0, fresh: 2 });
    });

    it('random mode asks both directions of a new card', () => {
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      // Simulation S5 of the specification.
      expect(run(6).map(label)).toEqual(['1F:new', '2F:new', '1N:new', '2N:new', '1F:practice', '2F:practice']);
    });

    it('a card added in a later batch is asked before older never-asked cards', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['eins --- один', 'zwei --- два', 'drei --- три']);
      const first = ask(h, 7);
      expect(first.prompt).toBe('eins');
      seedCards(h, 7, ['neu --- нове']);

      const result = answer(first, 'один');

      expect(questionOf(result.state)).toMatchObject({ prompt: 'neu', tier: 'new' });
      answerRight(h, 7);
      expect(ask(h, 7).prompt).toBe('zwei');
    });

    it('due reviews of one level are shuffled by the injected rng', () => {
      setMode('foreign_to_native');
      const cards = seedCards(h, 7, ['eins --- один', 'zwei --- два', 'drei --- три']);
      for (const card of cards) setProgress(h, card.id, 'foreign_to_native', 1, TEST_NOW - 1);
      h.rng.push(0.99);
      expect(ask(h, 7)).toMatchObject({ prompt: 'drei', tier: 'due' });
    });

    it('synonym cool-down: at least three other questions lie between two equal prompts', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['der Hund --- собака', 'der Hund --- пес', 'eins --- один', 'zwei --- два', 'drei --- три']);

      const prompts = run(15).map((q) => q.prompt);

      // Without the cool-down the second synonym card (new, next in line) would follow the first at once.
      expect(prompts.slice(0, 5)).toEqual(['der Hund', 'eins', 'zwei', 'drei', 'der Hund']);
      const positions = prompts.flatMap((prompt, index) => (prompt === 'der Hund' ? [index] : []));
      expect(positions.length).toBeGreaterThanOrEqual(3);
      for (let i = 1; i < positions.length; i++) expect(positions[i]! - positions[i - 1]!).toBeGreaterThanOrEqual(4);
    });

    it('synonym cool-down: with only the two synonym cards they alternate', () => {
      setMode('foreign_to_native');
      const [first, second] = seedCards(h, 7, ['der Hund --- собака', 'der Hund --- пес']);
      expect(run(6).map((q) => q.cardId)).toEqual([first!.id, second!.id, first!.id, second!.id, first!.id, second!.id]);
    });

    it('the cool-down is per direction: the other direction of a synonym pair is not blocked', () => {
      setMode('native_to_foreign');
      // Same foreign text, different translations: in native_to_foreign the prompts differ, so nothing is blocked.
      seedCards(h, 7, ['der Hund --- собака', 'der Hund --- пес', 'eins --- один']);
      expect(run(3).map((q) => q.prompt)).toEqual(['собака', 'пес', 'один']);
    });

    it('the cool-down compares prompts of the same direction only: the same text shown the other way round is another prompt', () => {
      // `Wagen` is the native side of card 1 and the foreign side of card 2. After 1F only the items that show the
      // prompts of card 1 in the SAME direction are blocked (F `Auto`, N `Wagen`): 2F, which shows `Wagen` as the
      // foreign side, is free and - being the next new item - is asked.
      seedCards(h, 7, ['Auto --- Wagen', 'Wagen --- Karre']);
      expect(run(4).map(label)).toEqual(['1F:new', '2F:new', '1N:new', '2N:new']);
    });

    it('the cool-down list holds each card once, the most recent first', () => {
      setMode('foreign_to_native');
      const [first, second] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      run(1);
      expect(sessionRow(h, 7, 'web')).toMatchObject({ recent_card_ids: JSON.stringify([first!.id]) });
      run(3);
      expect(sessionRow(h, 7, 'web')).toMatchObject({ recent_card_ids: JSON.stringify([second!.id, first!.id]) });

      // A single card that repeats is still listed once.
      h.services.cards.remove(7, second!.id);
      training().stop(7, 'web');
      run(3);
      expect(sessionRow(h, 7, 'web')).toMatchObject({ recent_card_ids: JSON.stringify([first!.id]) });
    });
  });

  describe('practiceStarted', () => {
    it('follows simulation S1: no notice while a new item is merely cooling down, the notice on the first real practice question', () => {
      seedCards(h, 7, FIVE);

      const asked = run(15);

      expect(asked.slice(0, 14).map(label)).toEqual([
        '1F:new', '2F:new', '3F:new', '4F:new', '1N:new', '2N:new', '3N:new', '4N:new', '5F:new',
        '1F:practice', '2F:practice', '3F:practice', '5N:new', '1F:practice',
      ]);
      // The 10th question is a practice pick with one new item (5N) left: no notice.
      expect(asked[9]).toMatchObject({ tier: 'practice', practiceStarted: false });
      expect(asked.slice(0, 13).every((q) => !q.practiceStarted)).toBe(true);
      // The 14th is the first practice question with nothing due and nothing new.
      expect(asked[13]).toMatchObject({ tier: 'practice', practiceStarted: true });
      // Only the first practice question of a run carries the notice.
      expect(asked[14]).toMatchObject({ tier: 'practice', practiceStarted: false });
    });

    it('is false while a failed card is cooling down and true again on the first practice question after it was re-asked', () => {
      seedCards(h, 7, FIVE);
      // Question 14 (1F, practice) is answered wrong: the item is due at once but has to cool down first.
      const asked = run(20, (step) => (step === 14 ? 'wrong' : 'correct'));

      expect(asked.slice(13).map(label)).toEqual(['1F:practice', '2F:practice', '3F:practice', '4F:practice', '1F:due', '2F:practice', '3F:practice']);
      expect(asked.slice(13).map((q) => q.practiceStarted)).toEqual([true, false, false, false, false, true, false]);
    });

    it('is true on the first question of a session when everything has been repeated', () => {
      setMode('foreign_to_native');
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      setProgress(h, card!.id, 'foreign_to_native', 2, TEST_NOW + DAY);
      expect(ask(h, 7)).toMatchObject({ tier: 'practice', practiceStarted: true });
      expect(sessionRow(h, 7, 'web')).toMatchObject({ practice_started: 1 });
      // Resuming shows the same question with the same flag.
      expect(ask(h, 7)).toMatchObject({ tier: 'practice', practiceStarted: true });
    });

    it('looks at the counts of the whole mode, not of the cool-down pool', () => {
      setMode('foreign_to_native');
      const cards = seedCards(h, 7, ['eins --- один', 'zwei --- два']);
      setProgress(h, cards[1]!.id, 'foreign_to_native', 1, TEST_NOW + DAY);
      const first = ask(h, 7);
      expect(first).toMatchObject({ prompt: 'eins', tier: 'new' });
      // `eins` fails: it is due at once but cooling down, so the next pick is a practice pick of `zwei`. The pool
      // holds nothing due and nothing new - the mode does, and "everything is repeated" would be a lie.
      const result = answer(first, 'нічого');
      expect(result.state.counts).toEqual({ total: 2, due: 1, fresh: 0 });
      expect(questionOf(result.state)).toMatchObject({ prompt: 'zwei', tier: 'practice', practiceStarted: false });
    });
  });

  describe('counts', () => {
    it('match hand-computed values in each mode (random: two questions per card)', () => {
      const cards = seedCards(h, 7, ['eins --- один', 'zwei --- два', 'drei --- три']);
      const counts = () => training().getState(7, 'web').counts;

      expect(counts()).toEqual({ total: 3, due: 0, fresh: 6 });
      setMode('foreign_to_native');
      expect(counts()).toEqual({ total: 3, due: 0, fresh: 3 });
      setMode('native_to_foreign');
      expect(counts()).toEqual({ total: 3, due: 0, fresh: 3 });

      // eins: F answered (box 1, due tomorrow), N failed (due now); zwei: F due since yesterday; drei: untouched.
      setProgress(h, cards[0]!.id, 'foreign_to_native', 1, TEST_NOW + BOX_1);
      setProgress(h, cards[0]!.id, 'native_to_foreign', 0, TEST_NOW);
      setProgress(h, cards[1]!.id, 'foreign_to_native', 2, TEST_NOW - DAY);

      setMode('random');
      expect(counts()).toEqual({ total: 3, due: 2, fresh: 3 });
      setMode('foreign_to_native');
      expect(counts()).toEqual({ total: 3, due: 1, fresh: 1 });
      setMode('native_to_foreign');
      expect(counts()).toEqual({ total: 3, due: 1, fresh: 2 });

      // One millisecond before and exactly at the due date of eins/F.
      setMode('foreign_to_native');
      h.clock.set(TEST_NOW + BOX_1 - 1);
      expect(counts()).toEqual({ total: 3, due: 1, fresh: 1 });
      h.clock.set(TEST_NOW + BOX_1);
      expect(counts()).toEqual({ total: 3, due: 2, fresh: 1 });
    });

    it('are the same in every state a method returns', () => {
      setMode('foreign_to_native');
      seedCards(h, 7, ['eins --- один', 'zwei --- два', 'drei --- три']);
      expect(training().start(7, 'web').counts).toEqual({ total: 3, due: 0, fresh: 3 });
      expect(answerRight(h, 7).state.counts).toEqual({ total: 3, due: 0, fresh: 2 });
      expect(answerWrong(h, 7).state.counts).toEqual({ total: 3, due: 1, fresh: 1 });
      expect(training().getState(7, 'web').counts).toEqual({ total: 3, due: 1, fresh: 1 });
      expect(training().getState(7, 'bot').counts).toEqual({ total: 3, due: 1, fresh: 1 });
      expect(training().stop(7, 'web').state.counts).toEqual({ total: 3, due: 1, fresh: 1 });
    });
  });

  describe('cost', () => {
    it('25 synonym cards of one 300-letter token against an answer of one 1000-letter token: wrong within 100 ms', () => {
      setMode('foreign_to_native');
      const letters = 'бвгджзклмнпрстфцчшщюяєїйь';
      const cards = seedCards(h, 7, [...letters].map((letter) => `das Wort --- ${'ж'.repeat(299)}${letter}`));
      expect(cards).toHaveLength(25);
      const question = ask(h, 7);

      const startedAt = performance.now();
      const result = answer(question, 'ж'.repeat(1000));
      const elapsed = performance.now() - startedAt;

      expect(result.outcome.verdict).toBe('wrong');
      expect(result.outcome.alsoAccepted).toHaveLength(5);
      expect(elapsed).toBeLessThan(100);
    });
  });
});
