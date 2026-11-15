import { STAGE_COPY, type Stage } from '@words/core';
import { cx } from '../../lib/cx';
import { StageDot } from '../words/StageDot';
import styles from './StageBar.module.css';

const STAGES: readonly Stage[] = ['new', 'learning', 'learned'];

/**
 * How the cards are spread over the three stages: one ruled line in three segments, and a legend that carries the
 * numbers. The segments are drawn like the stage marks — hollow, half, full — so the line reads without colour.
 */
export function StageBar({ stages }: { stages: Readonly<Record<Stage, number>> }) {
  const present = STAGES.filter((stage) => stages[stage] > 0);

  return (
    <div className={styles.wrap}>
      <div className={styles.bar} aria-hidden="true">
        {present.length === 0 ? (
          <span className={cx(styles.segment, styles.none)} />
        ) : (
          present.map((stage) => <span key={stage} className={cx(styles.segment, styles[stage])} style={{ flexGrow: stages[stage] }} />)
        )}
      </div>
      <ul className={styles.legend}>
        {STAGES.map((stage) => (
          <li key={stage} className={styles.item}>
            <StageDot stage={stage} decorative />
            <span>{STAGE_COPY[stage].group}</span>
            <span className={cx('word', styles.number)}>{stages[stage]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
