// StatsService: read-only numbers computed from the cards, their progress and the aggregated daily_stats table.
import { cardStage, computeStreak, dayKey, shiftDayKey } from '@words/core';
import type { DayStat, Stats } from '@words/core';
import type { ServiceDeps, StatsService } from '../contracts';
import { countsOf, progressOf, toDayStat, trainableOf } from './rows';
import type { DayRow, SharedQueries } from './rows';

const WEEK_DAYS = 7;

export function createStatsService(deps: ServiceDeps, queries: SharedQueries): StatsService {
  const { db, clock } = deps;

  const daysOfUser = db.prepare<{ userId: number }, DayRow>(
    'SELECT day, answers, correct, almost, wrong FROM daily_stats WHERE user_id = @userId',
  );
  // Grammar first attempts are also in daily_stats (today, week, streak); they are taken out of allTime here.
  const grammarTotals = db.prepare<{ userId: number }, { answers: number; correct: number }>(`
    SELECT COUNT(*) AS answers, COALESCE(SUM(CASE WHEN verdict = 'correct' THEN 1 ELSE 0 END), 0) AS correct
    FROM grammar_attempts WHERE user_id = @userId`);

  return {
    get(userId) {
      const now = clock.now();
      const user = queries.requireUser(userId);

      // The same queue and the same counting as TrainingState.counts (sentences are not asked); the stages cover every card.
      const loaded = queries.loadItems(userId, user.mode);
      const { cards } = loaded;
      const queue = trainableOf(loaded);
      const counts = countsOf(queue.items, queue.cards.length, now);
      const stages: Stats['stages'] = { new: 0, learning: 0, learned: 0 };
      for (const card of cards) stages[cardStage(progressOf(card), user.mode)] += 1;

      const days = new Map(daysOfUser.all({ userId }).map((row) => [row.day, row]));
      const today = dayKey(now, user.timezone);
      const week: DayStat[] = [];
      for (let back = WEEK_DAYS - 1; back >= 0; back--) {
        const day = shiftDayKey(today, -back);
        week.push(toDayStat(day, days.get(day)));
      }

      const all = { answers: 0, correct: 0, almost: 0, wrong: 0 };
      const activeDays: string[] = [];
      for (const row of days.values()) {
        all.answers += row.answers;
        all.correct += row.correct;
        all.almost += row.almost;
        all.wrong += row.wrong;
        if (row.answers > 0) activeDays.push(row.day);
      }

      const grammar = grammarTotals.get({ userId })!;
      const allTime = {
        answers: all.answers - grammar.answers,
        correct: all.correct - grammar.correct,
        almost: all.almost,
        wrong: all.wrong - (grammar.answers - grammar.correct),
      };

      return {
        totalCards: cards.length,
        stages,
        due: counts.due,
        fresh: counts.fresh,
        today: toDayStat(today, days.get(today)),
        week,
        streakDays: computeStreak(activeDays, today),
        allTime,
        accuracy: allTime.answers === 0 ? null : Math.round((100 * allTime.correct) / allTime.answers),
        ...(grammar.answers === 0
          ? {}
          : { grammar: { answers: grammar.answers, accuracy: Math.round((100 * grammar.correct) / grammar.answers) } }),
      };
    },
  };
}
