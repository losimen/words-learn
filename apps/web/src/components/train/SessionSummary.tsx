import { verdictCopy, type SessionCounters, type Verdict } from '@words/core';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { Button } from '../Button';
import styles from './SessionSummary.module.css';

const VERDICTS: readonly Verdict[] = ['correct', 'almost', 'wrong'];

/** The mark and the name of a verdict, from the shared copy (the mark is what the bot's stop summary shows). */
const markOf = (verdict: Verdict) =>
  verdictCopy({ verdict, revealed: false, reason: null, transliterated: false, articleMismatch: false, umlautMissing: false });

export interface SessionSummaryProps {
  /** null when there was no session to stop */
  summary: SessionCounters | null;
  /** the start request is in flight */
  starting: boolean;
  onAgain(): void;
  onStats(): void;
}

/** After the session was stopped: its numbers — the only place they are shown, as in the bot. */
export function SessionSummary({ summary, starting, onAgain, onStats }: SessionSummaryProps) {
  return (
    <section className={styles.summary}>
      <h2 className={cx('word', styles.title)}>{S.train.summaryTitle}</h2>
      {summary === null || summary.answered === 0 ? (
        <p className={styles.line}>{S.train.summaryEmpty}</p>
      ) : (
        <>
          <p className={styles.line}>{S.train.summaryLine(summary.answered)}</p>
          <ul className={styles.counters}>
            {VERDICTS.map((verdict) => {
              const mark = markOf(verdict);
              return (
                <li key={verdict} className={styles.counter}>
                  <span aria-hidden="true">{mark.emoji}</span>
                  <span className="vh">{mark.title}</span>
                  <span className={cx('word', styles.figure)}>{summary[verdict]}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className={styles.actions}>
        <Button variant="primary" block busy={starting} onClick={onAgain}>
          {S.train.again}
        </Button>
        <Button block onClick={onStats}>
          {S.train.toStats}
        </Button>
      </div>
    </section>
  );
}
