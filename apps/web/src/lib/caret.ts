/**
 * Inserts `text` at the caret of a text control, replacing the selection, and leaves the caret after the inserted
 * text. Returns the new value: the caller stores it in React state (the DOM value has already been changed).
 */
export function insertAtCaret(el: HTMLInputElement | HTMLTextAreaElement, text: string): string {
  el.setRangeText(text, el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, 'end');
  return el.value;
}
