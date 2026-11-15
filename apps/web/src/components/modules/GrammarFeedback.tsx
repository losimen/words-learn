// The verdict of one grammar answer: the stamp, the expected form, the other-form hint and «Чому». Under a wrong
// answer the next button waits for the retype (AnswerForm's 'retype' phase).
import { GRAMMAR_COPY, type GrammarAnswerDetail, type GrammarAnswerResult } from '@words/core';
import type { Ref } from 'react';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { Button } from '../Button';
import styles from './GrammarFeedback.module.css';

const STAMP = {
  correct: { emoji: '✅', title: S.modules.stampCorrect, tone: 'correct' },
  wrong: { emoji: '❌', title: S.modules.stampWrong, tone: 'wrong' },
  revealed: { emoji: '💡', title: S.modules.stampRevealed, tone: 'revealed' },
} as const;

export interface GrammarFeedbackProps {
  outcome: GrammarAnswerResult;
  /** the context exercise always explains the answer; the others only when it was wrong */
  alwaysWhy: boolean;
  /** the retype is done (or nothing has to be retyped): «Далі» is active */
  canNext: boolean;
  /** the retype is in progress: the hint under the field is shown */
  retyping: boolean;
  onNext(): void;
  ref?: Ref<HTMLDivElement>;
}

export function GrammarFeedback({ outcome, alwaysWhy, canNext, retyping, onNext, ref }: GrammarFeedbackProps) {
  // a retry never gets here (it is not a verdict); were it to, it would read as not correct
  const kind = outcome.revealed ? 'revealed' : outcome.verdict === 'correct' ? 'correct' : 'wrong';
  const stamp = STAMP[kind];
  const correct = outcome.verdict === 'correct' && !outcome.revealed;
  const showWhy = alwaysWhy || !correct;

  return (
    <div ref={ref} className={cx(styles.panel, styles[stamp.tone])}>
      <p className={styles.stamp}>
        <span aria-hidden="true">{stamp.emoji}</span> {stamp.title}
      </p>
      {outcome.transliterated && <p className={styles.note}>{S.modules.transliterated}</p>}
      {correct && outcome.note !== null && <p className={styles.note}>{outcome.note}</p>}
      {!correct && (
        <p className={styles.expected}>
          {S.modules.expected} <strong className={cx('word', styles.form)} lang="de">{outcome.expected}</strong>
        </p>
      )}
      {outcome.formTranslation !== null && <p className={styles.translation}>{outcome.formTranslation}</p>}
      {outcome.detail !== null && <AnswerDetail detail={outcome.detail} />}
      {!correct && outcome.otherFormHint !== null && <p className={styles.note}>{outcome.otherFormHint}</p>}
      {showWhy && (
        <div className={styles.why}>
          <p className="caps">{S.modules.whyLabel}</p>
          <p className={styles.note}>{outcome.why}</p>
        </div>
      )}
      {retyping && <p className={styles.retypeHint}>{GRAMMAR_COPY.retypeHint}</p>}
      <Button variant="primary" block keepFocus disabled={!canNext} onClick={onNext}>
        {S.train.next}
      </Button>
    </div>
  );
}

/**
 * The time of a clock item in both registers (the asked one in bold), the time in digits, and the trap times of a
 * dialogue. A time without a standard informal phrase (11:07) shows the official line only.
 */
function AnswerDetail({ detail }: { detail: GrammarAnswerDetail }) {
  const { time } = detail;
  return (
    <div className={styles.detail}>
      {time !== null && (
        <dl className={styles.times}>
          <dt>{S.modules.digitalTime}</dt>
          <dd className={styles.digits}>{time.digital}</dd>
          {time.informal !== null && (
            <>
              <dt>{S.modules.informal}</dt>
              <dd lang="de">{time.variant === 'informal' ? <strong>{time.informal}</strong> : time.informal}</dd>
            </>
          )}
          <dt>{S.modules.official}</dt>
          <dd lang="de">{time.variant === 'official' ? <strong>{time.official}</strong> : time.official}</dd>
        </dl>
      )}
      {detail.distractors.length > 0 && (
        <p className={styles.note}>
          {S.modules.trapsTitle}: {detail.distractors.join(', ')}
        </p>
      )}
    </div>
  );
}
