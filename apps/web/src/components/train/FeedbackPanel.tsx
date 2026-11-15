// The verdict of one answer — the same information, in the same words, as the bot's reply (M.answerReply).
import { ACCEPT_COPY, FEEDBACK_COPY, canOverrule, levelChangeCopy, verdictCopy, type AnswerOutcome } from '@words/core';
import type { Ref } from 'react';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { Button } from '../Button';
import { LevelMeter } from '../words/LevelMeter';
import styles from './FeedbackPanel.module.css';

const DASH = '\u{2014}';

export interface FeedbackPanelProps {
  outcome: AnswerOutcome;
  /** language of the prompt of the answered question (the outcome names only the answer's language) */
  promptLang: string;
  onNext(): void;
  /** «Мій переклад теж правильний»; offered for a typed answer that was not right */
  onAccept(): void;
  accepting: boolean;
  ref?: Ref<HTMLDivElement>;
}

export function FeedbackPanel({ outcome, promptLang, onNext, onAccept, accepting, ref }: FeedbackPanelProps) {
  const copy = verdictCopy(outcome);
  const kind = outcome.revealed ? 'revealed' : outcome.verdict;
  const levelChange = levelChangeCopy(outcome.boxBefore, outcome.boxAfter);
  // A right answer and a revealed one are shown as the whole pair: «prompt — expected».
  const asPair = outcome.revealed || outcome.verdict === 'correct';
  const foreignLang = outcome.direction === 'foreign_to_native' ? promptLang : outcome.answerLang;
  const nativeLang = outcome.direction === 'foreign_to_native' ? outcome.answerLang : promptLang;

  return (
    <div ref={ref} className={cx(styles.panel, styles[kind])}>
      <p className={styles.stamp}>
        <span aria-hidden="true">{copy.emoji}</span> {copy.title}
      </p>
      {copy.note !== null && <p className={styles.note}>{copy.note}</p>}

      <dl className={styles.facts}>
        {outcome.accepted && outcome.answer !== null && (
          <div>
            <dt>{ACCEPT_COPY.addedLabel}</dt>
            <dd>
              <span className="word" lang={promptLang}>
                {outcome.prompt}
              </span>{' '}
              {DASH}{' '}
              <strong className={cx('word', styles.added)} lang={outcome.answerLang}>
                {outcome.answer}
              </strong>
            </dd>
          </div>
        )}
        <div>
          <dt>{FEEDBACK_COPY.expectedLabel}</dt>
          <dd>
            {asPair && (
              <>
                <span className="word" lang={promptLang}>
                  {outcome.prompt}
                </span>{' '}
                {DASH}{' '}
              </>
            )}
            <strong className={cx('word', styles.expected)} lang={outcome.answerLang}>
              {outcome.expected}
            </strong>
          </dd>
        </div>
        {outcome.confusedWith !== null && (
          <div>
            <dt>{FEEDBACK_COPY.confusedLabel}</dt>
            <dd>
              <span className="word" lang={foreignLang}>
                {outcome.confusedWith.foreign}
              </span>{' '}
              {DASH}{' '}
              <span className="word" lang={nativeLang}>
                {outcome.confusedWith.native}
              </span>
            </dd>
          </div>
        )}
        {outcome.alsoAccepted.length > 0 && (
          <div>
            <dt>{FEEDBACK_COPY.alsoAcceptedLabel}</dt>
            <dd className="word" lang={outcome.answerLang}>
              {outcome.alsoAccepted.join('; ')}
            </dd>
          </div>
        )}
      </dl>

      <p className={styles.level}>
        <LevelMeter box={outcome.boxAfter} />
        <span>{S.card.level(outcome.boxAfter)}</span>
        {levelChange !== null && <span className={styles.change}>{levelChange}</span>}
      </p>

      {canOverrule(outcome) && (
        <Button block keepFocus busy={accepting} onClick={onAccept}>
          {ACCEPT_COPY.button}
        </Button>
      )}
      <Button variant="primary" block keepFocus onClick={onNext}>
        {S.train.next}
      </Button>
    </div>
  );
}
