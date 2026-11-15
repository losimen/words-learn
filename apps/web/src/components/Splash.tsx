import { cx } from '../lib/cx';
import { S } from '../strings';
import styles from './Splash.module.css';

/** Shown while the session is being established: the wordmark where the Landing has it, and what is happening. */
export function Splash({ label }: { label: string }) {
  return (
    <div className={cx('screen', styles.splash)} role="status">
      <p className="word wordmark">{S.appName}</p>
      <p className={styles.label}>{label}</p>
    </div>
  );
}
