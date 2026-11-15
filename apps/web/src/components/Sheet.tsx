// A bottom sheet below 640 px, a centred dialog above. The parent owns `open`; `onClose` reports that the user
// asked to close it — with ✕, the backdrop, Escape or Telegram's BackButton.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { S } from '../strings';
import { ConfirmDialog } from './ConfirmDialog';
import { IconClose } from './icons';
import styles from './Sheet.module.css';
import { useModalLayer } from './useModalLayer';

export interface SheetProps {
  open: boolean;
  /** shown in the small-caps label style; names the dialog */
  title: string;
  /** The user asked to close the sheet (and, when `dirty`, confirmed that the input may be lost). */
  onClose(): void;
  /**
   * The sheet holds unsaved input (a non-empty add field, a changed card field). Each of the four ways of closing
   * then asks first. Closing by setting `open` to false — after a successful save — never asks.
   */
  dirty?: boolean;
  children: ReactNode;
}

export function Sheet({ open, title, onClose, dirty = false, children }: SheetProps) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [confirming, setConfirming] = useState(false);

  const requestClose = (): void => {
    if (dirty) setConfirming(true);
    else onClose();
  };
  useModalLayer(open, panel, requestClose);

  useEffect(() => {
    if (!open) setConfirming(false);
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className={styles.overlay}>
      <div className={styles.backdrop} onClick={requestClose} />
      <div ref={panel} className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className={styles.grabber} aria-hidden="true" />
        <header className={styles.header}>
          <h2 id={titleId} className="caps">
            {title}
          </h2>
          <button type="button" className={styles.close} aria-label={S.common.close} onClick={requestClose}>
            <IconClose />
          </button>
        </header>
        <div className={styles.body}>{children}</div>
      </div>
      <ConfirmDialog
        open={confirming}
        title={S.common.discardTitle}
        body={S.common.discardBody}
        confirmLabel={S.common.discard}
        cancelLabel={S.common.keepEditing}
        destructive
        onConfirm={() => {
          setConfirming(false);
          onClose();
        }}
        onCancel={() => setConfirming(false)}
      />
    </div>,
    document.body,
  );
}
