// Helper keys for typing German without a German keyboard. A pure input aid: the answer check itself accepts
// ae / oe / ue / ss as well.
import type { RefObject } from 'react';
import { haptic } from '../../env/telegram';
import { insertAtCaret } from '../../lib/caret';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { keepFocusHandlers } from '../Button';
import styles from './UmlautKeys.module.css';

const LETTERS = ['ä', 'ö', 'ü', 'ß'] as const;

export interface UmlautKeysProps {
  /** the field the letters go into */
  target: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  /** called with the field's new value — store it in the state that controls the field */
  onInsert(value: string): void;
  disabled?: boolean;
  className?: string;
}

export function UmlautKeys({ target, onInsert, disabled = false, className }: UmlautKeysProps) {
  const insert = (letter: string): void => {
    const field = target.current;
    if (!field) return;
    const selected = (field.selectionEnd ?? 0) - (field.selectionStart ?? 0);
    const full = field.maxLength > 0 && field.value.length - selected + letter.length > field.maxLength;
    if (!full) {
      const value = insertAtCaret(field, letter);
      // The field was changed behind React's back. Without this event React keeps comparing later edits with the
      // value from before the insertion: a Backspace that gives exactly that value would go unnoticed, and the
      // state (what is sent) would keep a letter the field no longer shows.
      field.dispatchEvent(new Event('input', { bubbles: true }));
      onInsert(value);
      haptic('selection');
    }
    field.focus({ preventScroll: true });
  };

  return (
    <div role="group" aria-label={S.train.umlautKeysLabel} className={cx(styles.keys, className)}>
      {LETTERS.map((letter) => (
        <button
          key={letter}
          type="button"
          className={cx('word', styles.key)}
          aria-label={S.train.insertLetter(letter)}
          disabled={disabled}
          onClick={() => insert(letter)}
          {...keepFocusHandlers<HTMLButtonElement>()}
        >
          {letter}
        </button>
      ))}
    </div>
  );
}
