// The report of a bulk add — the same three lists, in the same words and with the same caps, as the bot's add
// report (M.addReport): what was added, which lines are already there, which lines were not understood.
import {
  ADD_ERROR_COPY,
  ADD_REPORT_COPY,
  REPORT_ADDED_MAX,
  REPORT_DUPLICATES_MAX,
  REPORT_PROBLEMS_MAX,
  type AddCardsResult,
} from '@words/core';
import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { keepDashes } from '../../lib/dashes';
import styles from './AddResult.module.css';

const DASH = '\u{2014}';

/** A line as the user wrote it, in guillemets — as the bot quotes it. */
const quoted = (raw: string): ReactNode => (
  <span className={styles.raw}>
    {'\u{AB}'}
    {keepDashes(raw)}
    {'\u{BB}'}
  </span>
);

export interface AddResultProps {
  result: AddCardsResult;
  foreignLang: string;
  nativeLang: string;
  /** rendered at the end of the report: what can be done about it (undo this batch, done) */
  children?: ReactNode;
}

function More({ total, shown }: { total: number; shown: number }) {
  return total > shown ? <p className={styles.more}>{ADD_REPORT_COPY.more(total - shown)}</p> : null;
}

export function AddResult({ result, foreignLang, nativeLang, children }: AddResultProps) {
  const { added, duplicates, errors } = result;

  return (
    <section className={styles.result}>
      {added.length > 0 ? (
        <div className={styles.group}>
          <h3 className={styles.heading}>{ADD_REPORT_COPY.added(added.length)}</h3>
          <ul className={styles.list}>
            {added.slice(0, REPORT_ADDED_MAX).map((card) => (
              // as the server stored them: the result of the automatic swap is visible
              <li key={card.id}>
                <span className="word" lang={foreignLang}>
                  {card.foreign}
                </span>{' '}
                {DASH} <span lang={nativeLang}>{card.native}</span>
              </li>
            ))}
          </ul>
          <More total={added.length} shown={REPORT_ADDED_MAX} />
        </div>
      ) : (
        <p className={styles.heading}>{ADD_REPORT_COPY.nothingAdded}</p>
      )}

      {duplicates.length > 0 && (
        <div className={styles.group}>
          <h3 className={styles.heading}>{ADD_REPORT_COPY.duplicates(duplicates.length)}</h3>
          <ul className={styles.list}>
            {duplicates.slice(0, REPORT_DUPLICATES_MAX).map((duplicate) => (
              <li key={duplicate.line}>{quoted(duplicate.raw)}</li>
            ))}
          </ul>
          <More total={duplicates.length} shown={REPORT_DUPLICATES_MAX} />
        </div>
      )}

      {errors.length > 0 && (
        <div className={styles.group}>
          <h3 className={cx(styles.heading, styles.problems)}>{ADD_REPORT_COPY.problems(errors.length)}</h3>
          <ul className={styles.list}>
            {errors.slice(0, REPORT_PROBLEMS_MAX).map((problem) => (
              <li key={problem.line}>
                {ADD_REPORT_COPY.lineLabel(problem.line)}: {quoted(problem.raw)} {DASH} {keepDashes(ADD_ERROR_COPY[problem.error])}
              </li>
            ))}
          </ul>
          <More total={errors.length} shown={REPORT_PROBLEMS_MAX} />
          {errors.some((problem) => problem.error === 'no_separator') && <p className={styles.tip}>{keepDashes(ADD_REPORT_COPY.separatorTip)}</p>}
        </div>
      )}

      {children}
    </section>
  );
}
