import type { DayStat } from '@words/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createHarness, seedCards, seedUser, TEST_NOW } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { DAY, answerRight, answerWrong, ask, expectAppError, recorded, setProgress } from './support';

const ZERO = { answers: 0, correct: 0, almost: 0, wrong: 0 };
const zeroDay = (day: string): DayStat => ({ day, ...ZERO });

describe('stats', () => {
  let h: Harness;
  afterEach(() => h.close());

  function setup(now?: number): void {
    h = createHarness(now === undefined ? undefined : { now });
    seedUser(h, 7);
  }
  const stats = () => h.services.stats.get(7);

  it('an empty user has zeros, a week of seven days ending today and no accuracy', () => {
    setup();
    expect(stats()).toEqual({
      totalCards: 0,
      stages: { new: 0, learning: 0, learned: 0 },
      due: 0,
      fresh: 0,
      today: zeroDay('2023-11-15'),
      week: ['2023-11-09', '2023-11-10', '2023-11-11', '2023-11-12', '2023-11-13', '2023-11-14', '2023-11-15'].map(zeroDay),
      streakDays: 0,
      allTime: ZERO,
      accuracy: null,
    });
  });

  it('counts scripted answers exactly: today, all time and the accuracy', () => {
    setup();
    h.services.settings.setMode(7, 'native_to_foreign');
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім', 'der Baum --- дерево', 'das Buch --- книга']);

    answerRight(h, 7); // correct
    answerRight(h, 7); // correct
    answerWrong(h, 7); // wrong
    h.services.training.answer(7, 'web', { questionId: ask(h, 7).id, answer: 'Baum' }); // almost: the article is missing
    h.services.training.reveal(7, 'web', { questionId: ask(h, 7).id }); // "don't know" counts as wrong

    const result = stats();
    expect(result.today).toEqual({ day: '2023-11-15', answers: 5, correct: 2, almost: 1, wrong: 2 });
    expect(result.allTime).toEqual({ answers: 5, correct: 2, almost: 1, wrong: 2 });
    expect(result.accuracy).toBe(40);
    expect(result.week).toHaveLength(7);
    expect(result.week[6]).toEqual(result.today);
    expect(result.week.slice(0, 6).every((day) => day.answers === 0)).toBe(true);
    expect(result.streakDays).toBe(1);
  });

  it('rounds the accuracy to a whole per cent', () => {
    setup();
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім']);
    answerRight(h, 7);
    answerRight(h, 7);
    answerWrong(h, 7);
    expect(stats().accuracy).toBe(67);
    answerWrong(h, 7);
    answerWrong(h, 7);
    answerWrong(h, 7);
    expect(stats().accuracy).toBe(33);
  });

  it('counts the stages of the cards under each mode', () => {
    setup();
    const [a, b, , d] = seedCards(h, 7, ['a1 --- перший', 'b2 --- другий', 'c3 --- третій', 'd4 --- четвертий']);
    const later = TEST_NOW + 10 * DAY;
    // a: learned in both directions; b: learned German -> Ukrainian only; c: untouched; d: seen but failed.
    setProgress(h, a!.id, 'foreign_to_native', 4, later, 6);
    setProgress(h, a!.id, 'native_to_foreign', 5, later, 7);
    setProgress(h, b!.id, 'foreign_to_native', 4, later, 6);
    setProgress(h, d!.id, 'foreign_to_native', 0, later, 2);

    expect(stats()).toMatchObject({ totalCards: 4, stages: { new: 1, learning: 2, learned: 1 } });
    h.services.settings.setMode(7, 'foreign_to_native');
    expect(stats()).toMatchObject({ totalCards: 4, stages: { new: 1, learning: 1, learned: 2 } });
    h.services.settings.setMode(7, 'native_to_foreign');
    expect(stats()).toMatchObject({ totalCards: 4, stages: { new: 3, learning: 0, learned: 1 } });
  });

  it('due and fresh equal the counts of the training state in every mode', () => {
    setup();
    const cards = seedCards(h, 7, ['eins --- один', 'zwei --- два', 'drei --- три']);
    setProgress(h, cards[0]!.id, 'foreign_to_native', 1, TEST_NOW - 1);
    setProgress(h, cards[0]!.id, 'native_to_foreign', 2, TEST_NOW + DAY);
    setProgress(h, cards[1]!.id, 'native_to_foreign', 0, TEST_NOW);

    const expected = { random: { due: 2, fresh: 3 }, foreign_to_native: { due: 1, fresh: 2 }, native_to_foreign: { due: 1, fresh: 1 } } as const;
    for (const mode of ['random', 'foreign_to_native', 'native_to_foreign'] as const) {
      h.services.settings.setMode(7, mode);
      const counts = h.services.training.getState(7, 'web').counts;
      expect(counts, mode).toEqual({ total: 3, ...expected[mode] });
      expect(stats(), mode).toMatchObject({ totalCards: counts.total, due: counts.due, fresh: counts.fresh });
    }

    // Also while a session is running and after answers.
    h.services.settings.setMode(7, 'random');
    const afterAnswer = answerRight(h, 7).state.counts;
    expect(stats()).toMatchObject({ due: afterAnswer.due, fresh: afterAnswer.fresh });
    expect(h.services.training.getState(7, 'bot').counts).toEqual(afterAnswer);
  });

  describe('streak', () => {
    /** One correct answer at noon (UTC) of the n-th day after 15 November 2023. */
    function answerOnDay(n: number): void {
      h.clock.set(Date.UTC(2023, 10, 15 + n, 12, 0, 0));
      answerRight(h, 7);
    }
    const atDay = (n: number): void => h.clock.set(Date.UTC(2023, 10, 15 + n, 12, 0, 0));

    it('three consecutive days give 3', () => {
      setup();
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      answerOnDay(0);
      expect(stats().streakDays).toBe(1);
      answerOnDay(1);
      expect(stats().streakDays).toBe(2);
      answerOnDay(2);

      const result = stats();
      expect(result.streakDays).toBe(3);
      expect(result.today).toEqual({ day: '2023-11-17', answers: 1, correct: 1, almost: 0, wrong: 0 });
      expect(result.week.map((d) => [d.day, d.answers])).toEqual([
        ['2023-11-11', 0],
        ['2023-11-12', 0],
        ['2023-11-13', 0],
        ['2023-11-14', 0],
        ['2023-11-15', 1],
        ['2023-11-16', 1],
        ['2023-11-17', 1],
      ]);
      expect(result.allTime.answers).toBe(3);
    });

    it('a gap starts the streak again at 1', () => {
      setup();
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      answerOnDay(0);
      answerOnDay(1);
      answerOnDay(3);
      expect(stats().streakDays).toBe(1);
    });

    it('nothing today but something yesterday still counts; a whole missed day ends the streak', () => {
      setup();
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      answerOnDay(0);
      answerOnDay(1);
      atDay(2);
      expect(stats()).toMatchObject({ streakDays: 2, today: zeroDay('2023-11-17') });
      atDay(3);
      expect(stats().streakDays).toBe(0);
    });
  });

  it('the week holds the last seven days only, all time holds everything', () => {
    setup();
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    answerRight(h, 7);
    h.clock.advance(7 * DAY);
    answerWrong(h, 7);

    const result = stats();
    expect(result.week.map((d) => d.day)).toEqual(['2023-11-16', '2023-11-17', '2023-11-18', '2023-11-19', '2023-11-20', '2023-11-21', '2023-11-22']);
    expect(result.week.map((d) => d.answers)).toEqual([0, 0, 0, 0, 0, 0, 1]);
    expect(result.allTime).toEqual({ answers: 2, correct: 1, almost: 0, wrong: 1 });
    expect(result.accuracy).toBe(50);
  });

  it("the day boundary follows the user's zone: 21:59:59 UTC in winter is the same Kyiv day, 22:00:00 the next", () => {
    setup(Date.UTC(2026, 0, 1, 21, 59, 59));
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);

    answerRight(h, 7);
    expect(stats().today).toEqual({ day: '2026-01-01', answers: 1, correct: 1, almost: 0, wrong: 0 });

    h.clock.set(Date.UTC(2026, 0, 1, 22, 0, 0));
    expect(stats().today).toEqual(zeroDay('2026-01-02'));
    answerRight(h, 7);

    const result = stats();
    expect(result.today).toEqual({ day: '2026-01-02', answers: 1, correct: 1, almost: 0, wrong: 0 });
    expect(result.week.slice(5)).toEqual([
      { day: '2026-01-01', answers: 1, correct: 1, almost: 0, wrong: 0 },
      { day: '2026-01-02', answers: 1, correct: 1, almost: 0, wrong: 0 },
    ]);
    expect(result.streakDays).toBe(2);
  });

  it('summer time moves the boundary by an hour: 20:59:59 UTC in July is the same Kyiv day, 21:00:00 the next', () => {
    setup(Date.UTC(2026, 6, 10, 20, 59, 59));
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    answerRight(h, 7);
    expect(stats().today).toEqual({ day: '2026-07-10', answers: 1, correct: 1, almost: 0, wrong: 0 });

    h.clock.set(Date.UTC(2026, 6, 10, 21, 0, 0));
    expect(stats().today).toEqual(zeroDay('2026-07-11'));
    answerWrong(h, 7);
    expect(stats()).toMatchObject({ today: { day: '2026-07-11', answers: 1, wrong: 1 }, streakDays: 2 });
  });

  it('a zone west of Greenwich: the day of a user in Los Angeles turns at 08:00 UTC in winter', () => {
    h = createHarness({ now: Date.UTC(2026, 0, 15, 7, 59, 59) });
    h.services.users.upsertFromTelegram({ id: 7, firstName: 'Тест' }, { timezone: 'America/Los_Angeles' });
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    answerRight(h, 7);
    expect(stats().today).toEqual({ day: '2026-01-14', answers: 1, correct: 1, almost: 0, wrong: 0 });

    h.clock.set(Date.UTC(2026, 0, 15, 8, 0, 0));
    answerRight(h, 7);
    const result = stats();
    expect(result.today).toEqual({ day: '2026-01-15', answers: 1, correct: 1, almost: 0, wrong: 0 });
    expect(result.week.map((d) => d.day)).toEqual(['2026-01-09', '2026-01-10', '2026-01-11', '2026-01-12', '2026-01-13', '2026-01-14', '2026-01-15']);
    expect(result.streakDays).toBe(2);
  });

  it('the week and the streak are calendar days: they run across the 23-hour day of the clock change and across the turn of the year', () => {
    // Kyiv switches to summer time in the night to 29 March 2026.
    setup(Date.UTC(2026, 2, 27, 21, 30)); // 23:30 on 27 March in Kyiv
    seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    answerRight(h, 7);
    h.clock.set(Date.UTC(2026, 2, 28, 21, 30)); // 23:30 on 28 March
    answerRight(h, 7);
    h.clock.set(Date.UTC(2026, 2, 29, 20, 30)); // 23:30 on 29 March, now UTC+3
    answerRight(h, 7);
    h.clock.set(Date.UTC(2026, 2, 30, 20, 30)); // 23:30 on 30 March
    answerRight(h, 7);

    let result = stats();
    expect(result.week.map((d) => [d.day, d.answers])).toEqual([
      ['2026-03-24', 0],
      ['2026-03-25', 0],
      ['2026-03-26', 0],
      ['2026-03-27', 1],
      ['2026-03-28', 1],
      ['2026-03-29', 1],
      ['2026-03-30', 1],
    ]);
    expect(result.streakDays).toBe(4);

    for (const [year, month, day] of [[2026, 11, 30], [2026, 11, 31], [2027, 0, 1]] as const) {
      h.clock.set(Date.UTC(year, month, day, 12));
      answerRight(h, 7);
    }
    result = stats();
    expect(result.today.day).toBe('2027-01-01');
    expect(result.week.map((d) => d.day)).toEqual(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
    expect(result.week.map((d) => d.answers)).toEqual([0, 0, 0, 0, 1, 1, 1]);
    expect(result.streakDays).toBe(3);
    expect(result.allTime.answers).toBe(7);
  });

  it('"today" is the day in the zone stored on the user', () => {
    setup();
    seedCards(h, 7, ['der Hund --- собака']);
    answerRight(h, 7);
    expect(stats().today.day).toBe('2023-11-15');
    // The zone changes later: "today" follows it, the recorded day is not re-bucketed.
    h.services.users.upsertFromTelegram({ id: 7, firstName: 'Тест', username: 'tester' }, { timezone: 'America/New_York' });
    const result = stats();
    expect(result.today).toEqual(zeroDay('2023-11-14'));
    expect(result.allTime.answers).toBe(1);
  });

  it('deleting cards does not change today', () => {
    setup();
    const cards = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
    answerRight(h, 7);
    answerWrong(h, 7);
    const before = stats();

    for (const card of cards) h.services.cards.remove(7, card.id);

    const after = stats();
    expect(after.today).toEqual(before.today);
    expect(after.allTime).toEqual(before.allTime);
    expect(after.accuracy).toBe(before.accuracy);
    expect(after).toMatchObject({ totalCards: 0, stages: { new: 0, learning: 0, learned: 0 }, due: 0, fresh: 0 });
  });

  it('is read-only and separate per user', () => {
    setup();
    seedUser(h, 8);
    seedCards(h, 7, ['der Hund --- собака']);
    answerRight(h, 7);
    const before = recorded(h);

    expect(h.services.stats.get(8)).toMatchObject({ totalCards: 0, allTime: ZERO, accuracy: null, streakDays: 0 });
    expect(stats()).toMatchObject({ totalCards: 1, allTime: { answers: 1 } });
    expect(recorded(h)).toEqual(before);
    expectAppError(() => h.services.stats.get(404), 'not_found');
  });
});
