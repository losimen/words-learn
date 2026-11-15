import { MAX_BOX } from '@words/core';
import { cx } from '../../lib/cx';
import styles from './LevelMeter.module.css';

/**
 * Five dots, the first `box` of them filled — like punched holes. Decorative: it is always accompanied by the
 * text S.card.level(box), which the caller renders next to it.
 */
export function LevelMeter({ box, className }: { box: number; className?: string }) {
  return (
    <span className={cx(styles.meter, className)} aria-hidden="true">
      {Array.from({ length: MAX_BOX }, (_, index) => (
        <span key={index} className={cx(styles.dot, index < box && styles.filled)} />
      ))}
    </span>
  );
}
