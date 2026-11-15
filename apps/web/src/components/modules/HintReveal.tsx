// A hint behind one tappable, blurred area (the sentence translation, the time in digits, the verb and person of a
// scene). One tap opens it; every tap keeps the answer field focused, so the keyboard stays.
import type { ReactNode } from 'react';
import { keepFocusHandlers } from '../Button';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import styles from './GrammarPromptCard.module.css';

/**
 * The hint blurred and shimmering until one tap opens it. A tap on the hint is not a tap on the round (it does not
 * bubble), and it never moves the round on.
 */
export function HintReveal({ open, onOpen, children }: { open: boolean; onOpen: () => void; children: ReactNode }) {
  const keep = keepFocusHandlers<HTMLButtonElement>();
  if (open) return <div className={cx(styles.translation, styles.fadeIn)}>{children}</div>;
  return (
    <button
      type="button"
      {...keep}
      className={styles.hintArea}
      aria-label={S.modules.showHint}
      aria-expanded={false}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
    >
      <span className={styles.blurred} aria-hidden="true">
        {children}
      </span>
      <span className={styles.caption}>
        <EyeIcon />
        {S.modules.hintTap}
      </span>
    </button>
  );
}

/** a small eye: the hint can be looked at (decorative, the caption says it) */
function EyeIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
