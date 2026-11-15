import { queueLine, type TrainingCounts } from '@words/core';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { Button } from '../Button';
import styles from './IdleView.module.css';

export interface IdleViewProps {
  counts: TrainingCounts;
  /** the start request is in flight */
  starting: boolean;
  onStart(): void;
}

/** Before a session: what waits (the sentence the bot puts under its /train intro) and one button. */
export function IdleView({ counts, starting, onStart }: IdleViewProps) {
  return (
    <section className={styles.idle}>
      <h2 className={cx('word', styles.title)}>{S.train.idleTitle}</h2>
      <p className={styles.queue}>{queueLine(counts)}</p>
      <p className={styles.total}>{S.train.idleTotal(counts.total)}</p>
      <Button variant="primary" block className={styles.start} busy={starting} onClick={onStart}>
        {S.train.start}
      </Button>
    </section>
  );
}
