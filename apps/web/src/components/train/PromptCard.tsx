// The index card: the word to translate, alone on a card.
import { FEEDBACK_COPY, directionLabel, type Direction } from '@words/core';
import { useId, useState } from 'react';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { keepFocusHandlers } from '../Button';
import styles from './PromptCard.module.css';

export interface PromptCardProps {
  /** identifies the question: a new id plays the entrance of the card's content */
  questionId: string;
  direction: Direction;
  prompt: string;
  promptLang: string;
  answerLang: string;
  /** "everything is repeated — free practice" starts with this question */
  practiceStarted: boolean;
  /** keyboard layout: tighter card, the prompt at 22 px and clamped to three lines (a tap shows all of it) */
  compact: boolean;
  /** the answer was correct: the card's rule pulses once */
  celebrate: boolean;
}

/** Prompt size by its number of code points: a word is set large, a sentence small. */
function sizeClass(prompt: string): string | undefined {
  const length = [...prompt].length;
  return length <= 16 ? styles.large : length <= 48 ? styles.medium : styles.small;
}

export function PromptCard({ questionId, direction, prompt, promptLang, answerLang, practiceStarted, compact, celebrate }: PromptCardProps) {
  const textId = useId();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const clamped = compact && expandedId !== questionId;
  const forward = direction === 'foreign_to_native';
  const label = directionLabel(direction, forward ? promptLang : answerLang, forward ? answerLang : promptLang);

  return (
    <div className={styles.wrap}>
      {practiceStarted && <p className={styles.chip}>{FEEDBACK_COPY.practiceNote}</p>}
      <article className={cx(styles.card, compact && styles.compact)}>
        <div key={questionId} className={styles.content}>
          <span className={cx(styles.rule, celebrate && styles.pulse)} aria-hidden="true" />
          <p className="caps">{label}</p>
          {clamped ? (
            <button
              type="button"
              className={cx('word', styles.prompt, styles.expand)}
              aria-label={S.train.expandPrompt}
              aria-describedby={textId}
              onClick={() => setExpandedId(questionId)}
              {...keepFocusHandlers<HTMLButtonElement>()}
            >
              <span id={textId} className={styles.clamp} lang={promptLang}>
                {prompt}
              </span>
            </button>
          ) : (
            <p className={cx('word', styles.prompt, !compact && sizeClass(prompt))} lang={promptLang}>
              {prompt}
            </p>
          )}
        </div>
      </article>
    </div>
  );
}
