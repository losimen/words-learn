// What every modal layer (Sheet, ConfirmDialog) needs: focus moved in, trapped and restored; Escape and Telegram's
// BackButton dismissing the topmost layer only; the page behind not scrolling.
import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { pushBackHandler } from '../env/telegram';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const stack: symbol[] = [];
const listeners = new Set<() => void>();
let locks = 0;
let overflowBefore = '';

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function changeStack(change: () => void): void {
  const wasOpen = stack.length > 0;
  change();
  if (stack.length > 0 !== wasOpen) listeners.forEach((listener) => listener());
}

/** True while a sheet or a dialog is open — the toast then keeps clear of it (Toast.tsx). */
export function useModalOpen(): boolean {
  return useSyncExternalStore(subscribe, () => stack.length > 0, () => false);
}

function lockScroll(): void {
  if (locks++ > 0) return;
  overflowBefore = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
}

function unlockScroll(): void {
  if (--locks > 0) return;
  document.body.style.overflow = overflowBefore;
}

function trapTab(event: KeyboardEvent, root: HTMLElement): void {
  // not what sits in a panel that is switched off (the other tab of the add sheet)
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.closest('[hidden]') === null);
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) {
    event.preventDefault();
    root.focus();
    return;
  }
  const active = document.activeElement;
  const inside = active instanceof Node && root.contains(active);
  if (event.shiftKey && (active === first || !inside || active === root)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !inside)) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Makes `container` a modal layer while `active`. On opening, focus goes to the element marked `data-autofocus`
 * inside it (or to the container, which therefore needs `tabIndex={-1}`); on closing it returns to where it was.
 * `onDismiss` is called for Escape and for Telegram's BackButton — only on the topmost layer.
 */
export function useModalLayer(active: boolean, container: RefObject<HTMLElement | null>, onDismiss: () => void): void {
  const dismiss = useRef(onDismiss);
  const opener = useRef<HTMLElement | null>(null);
  const wasActive = useRef(false);

  // Captured while rendering: by the time effects run, an `autoFocus` inside the layer has already moved the focus.
  if (active && !wasActive.current) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  wasActive.current = active;

  useEffect(() => {
    dismiss.current = onDismiss;
  });

  useEffect(() => {
    if (!active) return;
    const root = container.current;
    if (!root) return;
    const id = Symbol('modal layer');
    changeStack(() => stack.push(id));
    lockScroll();
    const removeBackHandler = pushBackHandler(() => dismiss.current());
    if (!root.contains(document.activeElement)) {
      (root.querySelector<HTMLElement>('[data-autofocus]') ?? root).focus({ preventScroll: true });
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (stack[stack.length - 1] !== id) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        dismiss.current();
      } else if (event.key === 'Tab') {
        trapTab(event, root);
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      removeBackHandler();
      unlockScroll();
      changeStack(() => stack.splice(stack.indexOf(id), 1));
      const target = opener.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, [active, container]);
}
