import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import styles from './ConfirmDialog.module.css';
import { useModalLayer } from './useModalLayer';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** the confirming action destroys something (delete, discard): it is drawn in the danger colour */
  destructive?: boolean;
  /** the confirmed request is in flight */
  busy?: boolean;
  onConfirm(): void;
  /** also called for Escape, the backdrop and Telegram's BackButton */
  onCancel(): void;
}

/** A small centred question with two answers. Focus starts on the harmless one. */
export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, destructive = false, busy = false, onConfirm, onCancel }: ConfirmDialogProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const bodyId = useId();
  useModalLayer(open, dialog, onCancel);
  if (!open) return null;

  return createPortal(
    <div className={styles.overlay}>
      <div className={styles.backdrop} onClick={onCancel} />
      <div
        ref={dialog}
        className={styles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={body === undefined ? undefined : bodyId}
        tabIndex={-1}
      >
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {body !== undefined && (
          <p id={bodyId} className={styles.body}>
            {body}
          </p>
        )}
        <div className={styles.actions}>
          <Button data-autofocus onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? 'destructive' : 'secondary'} busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
