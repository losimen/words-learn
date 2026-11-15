import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import styles from './StatRow.module.css';

export interface StatRowProps {
  /** small-caps label on the left */
  label: string;
  /** the figure (or a short phrase) on the right, in the serif face */
  value?: ReactNode;
  /** a quiet addition after the value */
  note?: ReactNode;
  /** the value is a whole sentence: it goes under the label, in the text face */
  stacked?: boolean;
  /** more of the same entry under the line, as wide as the row: a chart, a legend */
  children?: ReactNode;
}

/** One line of the ledger: label / value, ruled off from the next one. Rendered inside a <dl>. */
export function StatRow({ label, value, note, stacked = false, children }: StatRowProps) {
  return (
    <div className={cx(styles.row, stacked && styles.stacked)}>
      <dt className={cx('caps', styles.label)}>{label}</dt>
      <dd className={styles.entry}>
        {value !== undefined && <span className={stacked ? styles.sentence : cx('word', styles.figure)}>{value}</span>}
        {note !== undefined && note !== null && <span className={styles.note}>{note}</span>}
      </dd>
      {children !== undefined && <dd className={styles.extra}>{children}</dd>}
    </div>
  );
}
