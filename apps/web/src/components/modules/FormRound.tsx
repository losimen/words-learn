// One item at a time: the prompt card, the answer field, and the verdict with its retype. The state of the item
// (what was typed, the verdict, the retype) is owned by the exercise screen; this component only shows it.
import { GRAMMAR_ALWAYS_WHY, GRAMMAR_COPY, type GrammarAnswerResult, type GrammarPrompt, gapCount, type RoundCounters } from '@words/core';
import type { RefObject } from 'react';
import { cx } from '../../lib/cx';
import { AnswerForm } from '../train/AnswerForm';
import type { FieldTone } from '../TextField';
import { GrammarFeedback } from './GrammarFeedback';
import { GrammarPromptCard } from './GrammarPromptCard';
import { RoundHeader } from './RoundHeader';
import styles from './FormRound.module.css';

export type FormPrompt = Exclude<GrammarPrompt, { exercise: 'table' }>;

export interface FormRoundProps {
  prompt: FormPrompt;
  /** the caps label of the exercise */
  caption: string;
  counters: RoundCounters;
  /** the verdict of the item on screen; null while it is being asked (a retry is never one) */
  outcome: GrammarAnswerResult | null;
  /** the soft reject of the last answer («Напиши словами …»): shown under the field until the text changes */
  retryHint?: string | null;
  /** «Збери наказ»: a tapped tile's word goes into the field */
  onInsert?: (text: string) => void;
  value: string;
  onChange(value: string): void;
  /** the wrong answer was typed again, correctly: «Далі» is active */
  retyped: boolean;
  /** the retype has started: the field turns amber */
  typing: boolean;
  shaking: boolean;
  pending: 'answer' | 'reveal' | 'stop' | null;
  keyboardOpen: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  onSubmit(): void;
  onReveal(): void;
  onNext(): void;
  onStop(): void;
  onHideKeyboard(): void;
}

/** The phase of the form: asking, the verdict of a right answer (feedback), or the verdict of a wrong one (retype). */
function phaseOf(outcome: GrammarAnswerResult | null): 'asking' | 'feedback' | 'retype' {
  if (outcome === null) return 'asking';
  return outcome.verdict === 'correct' && !outcome.revealed ? 'feedback' : 'retype';
}

export function FormRound({
  prompt,
  caption,
  counters,
  outcome,
  retryHint = null,
  onInsert,
  value,
  onChange,
  retyped,
  typing,
  shaking,
  pending,
  keyboardOpen,
  inputRef,
  panelRef,
  onSubmit,
  onReveal,
  onNext,
  onStop,
  onHideKeyboard,
}: FormRoundProps) {
  const phase = phaseOf(outcome);
  const tone: FieldTone | null =
    outcome === null ? null : phase === 'feedback' || retyped ? 'ok' : typing ? 'warn' : outcome.revealed ? 'muted' : 'bad';

  return (
    <div className={cx(styles.session, keyboardOpen && styles.compact)}>
      <RoundHeader counters={counters} stopping={pending === 'stop'} keyboardOpen={keyboardOpen} onStop={onStop} onHideKeyboard={onHideKeyboard} />
      <GrammarPromptCard
        prompt={prompt}
        caption={caption}
        compact={keyboardOpen}
        celebrate={outcome?.verdict === 'correct'}
        outcome={outcome}
        {...(onInsert === undefined || outcome !== null ? {} : { onInsert })}
      />
      <AnswerForm
        inputRef={inputRef}
        compact={keyboardOpen}
        answerLang={prompt.answerLang}
        value={value}
        onChange={onChange}
        phase={phase}
        pending={pending}
        tone={tone}
        shake={shaking}
        onSubmit={onSubmit}
        onReveal={onReveal}
        onNext={onNext}
        retypePlaceholder={outcome === null ? undefined : GRAMMAR_COPY.retypeLabel(outcome.expected)}
        below={
          <>
            {prompt.exercise === 'context' && (
              <>
                <p className={cx('word', styles.frame)} lang="de">{prompt.de}</p>
                {gapCount(prompt.de) === 2 && <p className={styles.twoGaps}>{GRAMMAR_COPY.twoGapsHint}</p>}
              </>
            )}
            {retryHint !== null && (
              <p className={styles.retryHint} role="status">
                {retryHint}
              </p>
            )}
          </>
        }
      >
        {outcome !== null && (
          <GrammarFeedback
            ref={panelRef}
            outcome={outcome}
            alwaysWhy={GRAMMAR_ALWAYS_WHY.has(prompt.exercise)}
            canNext={phase === 'feedback' || retyped}
            retyping={phase === 'retype' && !retyped}
            onNext={onNext}
          />
        )}
      </AnswerForm>
    </div>
  );
}
