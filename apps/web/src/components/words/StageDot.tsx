import { STAGE_COPY, type Stage } from '@words/core';
import { cx } from '../../lib/cx';
import styles from './StageDot.module.css';

export interface StageDotProps {
  stage: Stage;
  /** The stage is named in visible text right next to the mark (the legend): no hidden label is added. */
  decorative?: boolean;
  className?: string;
}

/**
 * The progress hint of a card. The shape carries the meaning — a ring, a half, a full dot — and the colour only
 * reinforces it; the name of the stage is always there as text, visible (legend) or visually hidden (list rows).
 */
export function StageDot({ stage, decorative = false, className }: StageDotProps) {
  return (
    <span className={cx(styles.wrap, className)}>
      <span className={cx(styles.mark, styles[stage])} data-stage={stage} aria-hidden="true" />
      {!decorative && <span className="vh">{STAGE_COPY[stage].one}</span>}
    </span>
  );
}
