import type { DayStat } from '@words/core';
import { cx } from '../../lib/cx';
import { weekdayOfDayKey } from '../../lib/format';
import { S } from '../../strings';
import styles from './WeekBars.module.css';

/** The tallest stroke; the others are drawn in proportion to it. */
export const MAX_BAR_PX = 48;
/** A day without answers still leaves a mark on the line. */
export const MIN_BAR_PX = 2;

/** The last seven days as seven ink strokes, oldest first, with the weekday under each. The last one is today. */
export function WeekBars({ week }: { week: readonly DayStat[] }) {
  const peak = week.reduce((max, day) => Math.max(max, day.answers), 0);

  return (
    <ol className={styles.bars}>
      {week.map((day, index) => {
        const height = peak === 0 ? MIN_BAR_PX : Math.max(MIN_BAR_PX, Math.round((day.answers / peak) * MAX_BAR_PX));
        const answers = S.stats.todayAnswers(day.answers);
        return (
          <li key={day.day} className={cx(styles.day, index === week.length - 1 && styles.today)} title={answers}>
            <span className={styles.bar} style={{ height }} aria-hidden="true" />
            <span className={styles.letter}>{S.stats.weekdays[weekdayOfDayKey(day.day)]}</span>
            <span className="vh">{answers}</span>
          </li>
        );
      })}
    </ol>
  );
}
