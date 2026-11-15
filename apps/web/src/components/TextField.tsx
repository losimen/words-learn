// The ink-line input: every text field of the app. No box — a transparent field on a 2 px line.
import { useId, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from 'react';
import { cx } from '../lib/cx';
import styles from './TextField.module.css';

/** Tints the text and the line: the verdict colours of the training field. */
export type FieldTone = 'ok' | 'warn' | 'bad' | 'muted';

interface FieldProps {
  /** Visible small-caps label. A field without one must get an `aria-label`. */
  label?: string;
  /** a quiet line under the field */
  hint?: ReactNode;
  /** replaces the hint, turns the line red and is announced */
  error?: string | null;
  tone?: FieldTone | null;
  /** plays the "wrong answer" shake once each time it turns true */
  shake?: boolean;
  /** rendered inside the line, before the text (the search glyph) */
  leading?: ReactNode;
  /** rendered inside the line, after the text (a clear button) */
  trailing?: ReactNode;
  /** class of the outer wrapper */
  className?: string;
}

export interface TextFieldProps extends FieldProps, Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  ref?: Ref<HTMLInputElement>;
}

export interface TextAreaProps extends FieldProps, Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'> {
  ref?: Ref<HTMLTextAreaElement>;
}

interface Frame {
  wrapper: string;
  line: string;
  control: { id: string; 'aria-invalid': true | undefined; 'aria-describedby': string | undefined };
  header: ReactNode;
  footer: ReactNode;
}

function useFrame(
  { label, hint, error, tone, shake, className }: FieldProps,
  given: { id?: string | undefined; 'aria-describedby'?: string | undefined },
): Frame {
  const generated = useId();
  const id = given.id ?? generated;
  const noteId = `${id}-note`;
  const hasError = error !== undefined && error !== null && error !== '';
  const hasNote = hasError || (hint !== undefined && hint !== null && hint !== false);
  return {
    wrapper: cx(styles.field, className),
    line: cx(styles.line, hasError ? styles.bad : tone && styles[tone], shake && styles.shake),
    control: {
      id,
      'aria-invalid': hasError || undefined,
      'aria-describedby': cx(given['aria-describedby'], hasNote && noteId) || undefined,
    },
    header: label !== undefined && (
      <label className={cx('caps', styles.label)} htmlFor={id}>
        {label}
      </label>
    ),
    footer: hasNote && (
      <p id={noteId} className={cx(styles.note, hasError && styles.error)} role={hasError ? 'alert' : undefined}>
        {hasError ? error : hint}
      </p>
    ),
  };
}

export function TextField({ label, hint, error, tone, shake, leading, trailing, className, id, ...input }: TextFieldProps) {
  const frame = useFrame({ label, hint, error, tone, shake, className }, { id, 'aria-describedby': input['aria-describedby'] });
  return (
    <div className={frame.wrapper}>
      {frame.header}
      <div className={frame.line}>
        {leading}
        <input type="text" {...input} {...frame.control} className={styles.control} />
        {trailing}
      </div>
      {frame.footer}
    </div>
  );
}

/** The same line under a ruled page: the list textarea of the add sheet. */
export function TextArea({ label, hint, error, tone, shake, leading, trailing, className, id, ...textarea }: TextAreaProps) {
  const frame = useFrame({ label, hint, error, tone, shake, className }, { id, 'aria-describedby': textarea['aria-describedby'] });
  return (
    <div className={frame.wrapper}>
      {frame.header}
      <div className={frame.line}>
        {leading}
        <textarea {...textarea} {...frame.control} className={cx(styles.control, styles.ruled)} />
        {trailing}
      </div>
      {frame.footer}
    </div>
  );
}
