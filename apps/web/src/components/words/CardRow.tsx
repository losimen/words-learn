import type { CardDto } from '@words/core';
import { cx } from '../../lib/cx';
import styles from './CardRow.module.css';
import { StageDot } from './StageDot';

export interface CardRowProps {
  card: CardDto;
  foreignLang: string;
  nativeLang: string;
  /** the row was tapped: open the card sheet */
  onOpen(card: CardDto): void;
}

/** One line of the word list: the stage mark, the word in the serif face, its translation under it. */
export function CardRow({ card, foreignLang, nativeLang, onOpen }: CardRowProps) {
  return (
    <li className={styles.item}>
      <button type="button" className={styles.row} onClick={() => onOpen(card)}>
        <StageDot stage={card.stage} className={styles.dot} />
        <span className={styles.texts}>
          <span className={cx('word', styles.foreign)} lang={foreignLang}>
            {card.foreign}
          </span>
          <span className={styles.native} lang={nativeLang}>
            {card.native}
          </span>
        </span>
      </button>
    </li>
  );
}
