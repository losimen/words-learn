// The visible height of the app (--app-height) and whether the on-screen keyboard is open.
import { useSyncExternalStore } from 'react';

/** `baseline` = the largest visualViewport.height observed since visualViewport.width last changed (orientation). */
export function computeKeyboardOpen(input: { baseline: number; viewportHeight: number; editableFocused: boolean }): boolean {
  return input.editableFocused && input.baseline - input.viewportHeight > 150;
}

export interface BaselineTracker {
  /** Feeds one observation of the visual viewport and returns the current baseline. */
  observe(width: number, height: number): number;
}

/** Remembers the largest height seen for the current width; a new width (rotation) starts over. */
export function createBaselineTracker(): BaselineTracker {
  let lastWidth: number | null = null;
  let baseline = 0;
  return {
    observe(width, height) {
      if (width !== lastWidth) {
        lastWidth = width;
        baseline = height;
      } else if (height > baseline) {
        baseline = height;
      }
      return baseline;
    },
  };
}

/** An element that brings up the on-screen keyboard when focused. */
export function isEditable(element: Element | null): boolean {
  if (!element) return false;
  return element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || (element as HTMLElement).isContentEditable === true;
}

let keyboardOpen = false;
const listeners = new Set<() => void>();

function setKeyboardOpen(next: boolean): void {
  if (next === keyboardOpen) return;
  keyboardOpen = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Keeps --app-height on <html> equal to the visual viewport's height and tracks `keyboardOpen`.
 * Without `visualViewport` nothing is set: the layout falls back to 100dvh and the keyboard counts as closed.
 * Returns the function that stops it.
 */
export function startViewport(): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => undefined;
  const root = document.documentElement;
  const tracker = createBaselineTracker();
  let focusTimer = 0;

  const update = (): void => {
    root.style.setProperty('--app-height', `${viewport.height}px`);
    const baseline = tracker.observe(viewport.width, viewport.height);
    setKeyboardOpen(
      computeKeyboardOpen({ baseline, viewportHeight: viewport.height, editableFocused: isEditable(document.activeElement) }),
    );
  };
  // Focus moving from one field to another passes through <body>: look again once it has settled.
  const onFocusChange = (): void => {
    window.clearTimeout(focusTimer);
    focusTimer = window.setTimeout(update, 0);
  };

  update();
  viewport.addEventListener('resize', update);
  document.addEventListener('focusin', onFocusChange);
  document.addEventListener('focusout', onFocusChange);
  return () => {
    window.clearTimeout(focusTimer);
    viewport.removeEventListener('resize', update);
    document.removeEventListener('focusin', onFocusChange);
    document.removeEventListener('focusout', onFocusChange);
    root.style.removeProperty('--app-height');
    setKeyboardOpen(false);
  };
}

/** True while a text field is focused and the keyboard covers part of the screen. */
export function useKeyboardOpen(): boolean {
  return useSyncExternalStore(subscribe, () => keyboardOpen, () => false);
}
