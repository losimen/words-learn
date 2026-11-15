// One toast at a time, shown at the bottom of the screen (above the tab bar). The store lives outside React so that
// anything — a mutation callback, the auth provider, the query cache — can say `toast.show(…)`.
import { useEffect, useSyncExternalStore } from 'react';
import { cx } from '../lib/cx';
import { keepFocusHandlers } from './Button';
import styles from './Toast.module.css';
import { useModalOpen } from './useModalLayer';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastOptions {
  /** 'error' is announced assertively (role="alert") */
  kind?: 'info' | 'error';
  /** an optional action, e.g. the undo of a single add; such a toast stays twice as long */
  action?: ToastAction;
}

interface ToastItem {
  id: number;
  message: string;
  kind: 'info' | 'error';
  action: ToastAction | null;
}

export const TOAST_MS = 4000;
export const TOAST_WITH_ACTION_MS = 8000;

let current: ToastItem | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function publish(next: ToastItem | null): void {
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const toast = {
  /** Replaces whatever toast is on screen. */
  show(message: string, options: ToastOptions = {}): void {
    publish({ id: ++lastId, message, kind: options.kind ?? 'info', action: options.action ?? null });
  },
  error(message: string): void {
    toast.show(message, { kind: 'error' });
  },
  dismiss(): void {
    if (current !== null) publish(null);
  },
};

/**
 * Renders the current toast. `inline` (inside the Shell): a zero-height anchor in the column, so the toast sits
 * right above whatever follows it — the tab bar, or the keyboard when the tab bar is hidden. `fixed`: pinned to the
 * bottom of the window, for screens without the Shell.
 *
 * While a sheet or a dialog is open the toast moves to the top of the screen: a bottom sheet ends exactly where the
 * toast would sit, and "added — undo" must not cover the field in which the next word is being typed.
 */
export function ToastHost({ placement = 'inline' }: { placement?: 'inline' | 'fixed' }) {
  const item = useSyncExternalStore(subscribe, () => current, () => null);
  const lifted = useModalOpen();

  useEffect(() => {
    if (!item) return;
    const timer = window.setTimeout(
      () => {
        if (current?.id === item.id) toast.dismiss();
      },
      item.action ? TOAST_WITH_ACTION_MS : TOAST_MS,
    );
    return () => window.clearTimeout(timer);
  }, [item]);

  return (
    <div className={cx(styles.anchor, placement === 'fixed' && styles.fixed, lifted && styles.lifted)} data-lifted={lifted || undefined}>
      {item && (
        <div key={item.id} className={styles.toast} role={item.kind === 'error' ? 'alert' : 'status'}>
          <span className={styles.message}>{item.message}</span>
          {item.action && (
            <button
              type="button"
              className={styles.action}
              // pressing it must not take the focus (and the keyboard) away from the field that is being typed in
              {...keepFocusHandlers<HTMLButtonElement>()}
              onClick={() => {
                item.action?.run();
                toast.dismiss();
              }}
            >
              {item.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
