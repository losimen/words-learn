// The answer field and the one slot under it. The field keeps the focus through the whole session — in both
// phases — so the on-screen keyboard never closes between questions.
import { MAX_ANSWER_LENGTH } from '@words/core';
import type { ReactNode, RefObject } from 'react';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { Button, keepFocusHandlers } from '../Button';
import { TextField, type FieldTone } from '../TextField';
import styles from './AnswerForm.module.css';
import { UmlautKeys } from './UmlautKeys';

export interface AnswerFormProps {
  inputRef: RefObject<HTMLInputElement | null>;
  /** keyboard layout: tighter spacing */
  compact?: boolean;
  /** language of the expected answer: 'de' shows the helper keys; 'time' is a time in digits (the numeric keyboard) */
  answerLang: string;
  value: string;
  onChange(value: string): void;
  /**
   * 'asking': the slot holds the helper keys and the two actions · 'feedback': the slot holds `children` (the
   * FeedbackPanel) · 'retype' (grammar): the field is open again for the form that was missed — the helper keys, then
   * `children`; Enter goes to `onSubmit`, which the owner reads as "check the retype".
   */
  phase: 'asking' | 'feedback' | 'retype';
  /** the request in flight, if any ('stop': the session is being ended — nothing can be sent any more) */
  pending: 'answer' | 'reveal' | 'stop' | null;
  /** feedback: the verdict tint of the field */
  tone: FieldTone | null;
  /** feedback: the answer was wrong */
  shake: boolean;
  /** Enter / the check button, with a non-blank field */
  onSubmit(): void;
  /** the "don't know" button */
  onReveal(): void;
  /** Enter while the feedback is shown */
  onNext(): void;
  /** the placeholder of the 'retype' phase (the asking phase has its own) */
  retypePlaceholder?: string;
  /** a quiet line between the field and the slot: the German frame of a context exercise */
  below?: ReactNode;
  children?: ReactNode;
}

export function AnswerForm({
  inputRef,
  compact = false,
  answerLang,
  value,
  onChange,
  phase,
  pending,
  tone,
  shake,
  onSubmit,
  onReveal,
  onNext,
  retypePlaceholder,
  below,
  children,
}: AnswerFormProps) {
  const asking = phase === 'asking';
  const busy = pending !== null;
  const blank = value.trim() === '';
  // Edits are refused by ignoring them — never with readOnly or disabled, which close the keyboard on iOS.
  // The retype phase is open for typing: only a request in flight closes it.
  const locked = phase === 'feedback' || busy;
  // a time in digits («Постав годинник»): the numeric keyboard, «14:35» as the example
  const time = answerLang === 'time';

  return (
    <form
      className={cx(styles.form, compact && styles.compact)}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (phase === 'feedback') onNext();
        else if (!blank && !busy) onSubmit();
      }}
    >
      <TextField
        ref={inputRef}
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        lang={time ? undefined : answerLang}
        {...(time ? { inputMode: 'numeric' as const, pattern: '[0-9:.]*' } : {})}
        enterKeyHint={phase === 'feedback' ? 'next' : 'send'}
        maxLength={MAX_ANSWER_LENGTH}
        aria-label={S.train.inputLabel}
        placeholder={asking ? (time ? S.train.timePlaceholder : S.train.inputPlaceholder(answerLang)) : phase === 'retype' ? retypePlaceholder : undefined}
        value={value}
        tone={tone}
        shake={shake}
        onChange={(event) => {
          if (!locked) onChange(event.target.value);
        }}
        onBeforeInput={(event) => {
          if (locked) event.preventDefault();
        }}
        onKeyDown={(event) => {
          // A held Enter must not answer the question and dismiss its verdict in one go.
          if (event.key === 'Enter' && event.repeat) event.preventDefault();
        }}
        onFocus={(event) => {
          const field = event.currentTarget;
          window.requestAnimationFrame(() => field.scrollIntoView?.({ block: 'center' }));
        }}
      />
      {below}
      <div className={styles.slot}>
        {asking && (
          // Pressing anything here — a disabled button and the gaps included — leaves the focus in the field.
          <div className={styles.ask} {...keepFocusHandlers<HTMLDivElement>()}>
            {answerLang === 'de' && <UmlautKeys target={inputRef} onInsert={onChange} disabled={busy} />}
            <div className={styles.actions}>
              <Button type="submit" variant="primary" className={styles.check} disabled={blank || busy} busy={pending === 'answer'} keepFocus>
                {S.train.check}
              </Button>
              <Button disabled={busy} busy={pending === 'reveal'} keepFocus onClick={onReveal}>
                {S.train.idk}
              </Button>
            </div>
          </div>
        )}
        {phase === 'retype' && answerLang === 'de' && <UmlautKeys target={inputRef} onInsert={onChange} disabled={busy} className={styles.retypeKeys} />}
        {/* Always in the document, so that the verdict is announced when the panel is put into it. */}
        <div aria-live="polite">{phase !== 'asking' && children}</div>
      </div>
    </form>
  );
}
