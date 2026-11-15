import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import styles from './Skeleton.module.css';

export interface SkeletonProps {
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
  className?: string;
}

/** One placeholder block, shaped like the content it stands for. */
export function Skeleton({ width, height, className }: SkeletonProps) {
  return <span className={cx(styles.block, className)} style={{ width, height }} aria-hidden="true" />;
}

/** Wraps the placeholders of a loading view and tells assistive technology that it is loading. */
export function SkeletonGroup({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={className} role="status" aria-busy="true">
      <span className="vh">{S.common.loading}</span>
      {children}
    </div>
  );
}
