import { useEffect, useState } from 'react';
import { isApiError, useLastAddQuery, useUndoAdd } from '../../api/queries';
import { S } from '../../strings';
import { Button } from '../Button';
import styles from './UndoBanner.module.css';

/**
 * "Just added: N cards — undo", above the word list, for the user's latest add while it can still be undone.
 * It shows adds made in the bot as well: the batch comes from the server, not from this screen.
 */
export function UndoBanner() {
  const lastAdd = useLastAddQuery();
  const undo = useUndoAdd();
  const batch = lastAdd.data ?? null;
  /** the batch that is over on this screen: its window has passed, or it was undone (or turned out to be gone) */
  const [closedId, setClosedId] = useState<number | null>(null);

  // The undo window ends at a known instant: the banner leaves at that moment, not at the next refetch.
  useEffect(() => {
    if (batch === null) return;
    const timer = window.setTimeout(() => setClosedId(batch.batchId), Math.max(0, batch.undoableUntil - Date.now()));
    return () => window.clearTimeout(timer);
  }, [batch]);

  if (batch === null || batch.batchId === closedId || Date.now() >= batch.undoableUntil) return null;

  const onUndo = (): void => {
    // The toasts are the mutation's own (useUndoAdd); here only the banner is taken away.
    undo.mutate(batch.batchId, {
      onSuccess: () => setClosedId(batch.batchId),
      onError: (error) => {
        if (isApiError(error, 'undo_unavailable')) setClosedId(batch.batchId);
      },
    });
  };

  return (
    <div className={styles.banner}>
      <p className={styles.text}>{S.words.undoBanner(batch.count)}</p>
      <Button className={styles.undo} busy={undo.isPending} onClick={onUndo}>
        {S.words.undo}
      </Button>
    </div>
  );
}
