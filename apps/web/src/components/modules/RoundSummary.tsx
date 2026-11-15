// The end of a round: the first-try counters, the forms that were missed, and what to do next.
import { GRAMMAR_COPY, verdictCopy, type GrammarRoundSummary } from '@words/core';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { Button } from '../Button';
import styles from './RoundSummary.module.css';

export interface RoundSummaryProps {
  summary: GrammarRoundSummary;
  /** the start of the next round is in flight */
  starting: boolean;
  onAgain(): void;
  onWeak(): void;
  onModule(): void;
}

const markOf = (verdict: 'correct' | 'wrong') =>
  verdictCopy({ verdict, revealed: false, reason: null, transliterated: false, articleMismatch: false, umlautMissing: false });

export function RoundSummary({ summary, starting, onAgain, onWeak, onModule }: RoundSummaryProps) {
  return (
    <section className={styles.summary}>
      <h2 className={cx('word', styles.title)}>{GRAMMAR_COPY.roundDone}</h2>
      {summary.answered === 0 ? (
        <p className={styles.line}>{GRAMMAR_COPY.emptyRound}</p>
      ) : (
        <>
          <p className={styles.line}>{GRAMMAR_COPY.roundLine(summary.correct, summary.total)}</p>
          <ul className={styles.counters}>
            {(['correct', 'wrong'] as const).map((verdict) => {
              const mark = markOf(verdict);
              return (
                <li key={verdict} className={styles.counter}>
                  <span aria-hidden="true">{mark.emoji}</span>
                  <span className="vh">{mark.title}</span>
                  <span className={cx('word', styles.figure)}>{verdict === 'correct' ? summary.correct : summary.wrong}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {summary.weak.length > 0 && (
        <div className={styles.weak}>
          <p className="caps">{S.modules.summaryWeak}</p>
          <ul className={styles.chips}>
            {summary.weak.map((form) => (
              <li key={form.formKey} className={cx('word', styles.chip)}>
                {form.label}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className={styles.actions}>
        <Button variant="primary" block busy={starting} onClick={onAgain}>
          {summary.exercise === 'table' ? GRAMMAR_COPY.nextTable : S.modules.again}
        </Button>
        {summary.weak.length > 0 && (
          <Button block disabled={starting} onClick={onWeak}>
            {S.modules.repeatWeak}
          </Button>
        )}
        <Button block onClick={onModule}>
          {S.modules.toModule}
        </Button>
      </div>
    </section>
  );
}
