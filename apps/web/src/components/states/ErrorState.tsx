import { queryErrorText } from '../../api/queries';
import { S } from '../../strings';
import { Button } from '../Button';
import styles from './ErrorState.module.css';

export interface ErrorStateProps {
  /** the error of the failed query: worded as S.errors.network or S.errors.loadFailed */
  error?: unknown;
  /** an explicit text instead */
  message?: string;
  /** what the button does; without it there is no button */
  onAction?(): void;
  /** defaults to S.common.retry */
  actionLabel?: string;
  busy?: boolean;
}

/** A query failed and there is nothing cached to show instead. */
export function ErrorState({ error, message, onAction, actionLabel = S.common.retry, busy = false }: ErrorStateProps) {
  return (
    <div className={styles.error} role="alert">
      <p className={styles.message}>{message ?? queryErrorText(error)}</p>
      {onAction !== undefined && (
        <Button className={styles.action} busy={busy} onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
