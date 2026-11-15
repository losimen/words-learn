import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { keepDashes } from '../../lib/dashes';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  /** a few words, set large in the serif face */
  title: string;
  /** one sentence that says what to do */
  body: string;
  /** usually one primary <Button> */
  action?: ReactNode;
}

/** Nothing to show yet: one large serif line and one sentence, left-aligned on the paper. No illustration. */
export function EmptyState({ title, body, action }: EmptyStateProps) {
  return (
    <div className={styles.empty}>
      <h2 className={cx('word', styles.title)}>{title}</h2>
      <p className={styles.body}>{keepDashes(body)}</p>
      {action !== undefined && <div className={styles.action}>{action}</div>}
    </div>
  );
}
