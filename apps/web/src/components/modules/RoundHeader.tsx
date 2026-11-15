// The top line of a round: «7 з 20» with twenty small dots (first tries: ok or bad), «Завершити» on the right.
import { GRAMMAR_COPY, type RoundCounters } from '@words/core';
import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { Button } from '../Button';
import { IconKeyboardHide } from '../icons';
import styles from './RoundHeader.module.css';

export interface RoundHeaderProps {
  counters: RoundCounters;
  stopping: boolean;
  keyboardOpen: boolean;
  onStop(): void;
  onHideKeyboard(): void;
  /** a control of the round that sits next to «Завершити» (the reference table of the table exercise) */
  extra?: ReactNode;
}

export function RoundHeader({ counters, stopping, keyboardOpen, onStop, onHideKeyboard, extra }: RoundHeaderProps) {
  const dots = Array.from({ length: counters.total }, (_, index) => {
    if (index < counters.correct) return 'ok';
    if (index < counters.answered) return 'bad';
    return 'todo';
  });
  return (
    <div className={styles.header}>
      {keyboardOpen && (
        <button type="button" className={styles.hideKeyboard} aria-label={S.train.hideKeyboard} onClick={onHideKeyboard}>
          <IconKeyboardHide />
        </button>
      )}
      <div className={styles.progress}>
        <p className={styles.figure}>{GRAMMAR_COPY.progressLine(counters.answered, counters.total)}</p>
        <ul className={styles.dots} aria-hidden="true">
          {dots.map((state, index) => (
            <li key={index} className={cx(styles.dot, styles[state])} />
          ))}
        </ul>
      </div>
      <div className={styles.actions}>
        {extra}
        <Button className={styles.stop} busy={stopping} keepFocus onClick={onStop}>
          {S.train.stop}
        </Button>
      </div>
    </div>
  );
}
