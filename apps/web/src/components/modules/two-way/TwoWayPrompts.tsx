// The prompts of «Wo чи Wohin?»: the drawing of a place (the picture decides the preposition, the verb of the sentence
// decides the case) and the card of contrasting lines (one noun, the sentence decides Wo or Wohin). The answer is always
// typed in the one shared field; nothing here moves the round on.
import type { GrammarPrompt } from '@words/core';
import { Fragment, useState, type ReactNode } from 'react';
import { cx } from '../../../lib/cx';
import { svgDataUrl } from '../../../lib/svg';
import { HintReveal } from '../HintReveal';
import styles from './TwoWayPrompts.module.css';

type Prompt<K extends GrammarPrompt['exercise']> = Extract<GrammarPrompt, { exercise: K }>;

/**
 * «Картинка»: the drawing of the place (an image, never inlined markup), the sentence with its gap, the landmark under it,
 * the translation behind the hint. While the keyboard is open the drawing shrinks, so the sentence stays above it.
 */
export function PlacePrompt({ prompt, compact }: { prompt: Prompt<'place'>; compact: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cx(styles.body, compact && styles.compact)}>
      <img className={styles.picture} src={svgDataUrl(prompt.svg)} alt={prompt.alt} />
      <p className={cx('word', styles.sentence)} lang="de">
        {prompt.de}
      </p>
      <p className={styles.noun} lang="de">
        {prompt.noun}
      </p>
      <HintReveal open={open} onOpen={() => setOpen(true)}>
        <span lang="uk">{prompt.uk}</span>
      </HintReveal>
    </div>
  );
}

/** A sentence with its gap: the answer goes in the place of the gap, in bold. Split on the gap, never inlined markup. */
function filledSentence(de: string, answer: string | null): ReactNode {
  return de.split('___').map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <strong>{answer}</strong>}
      {part}
    </Fragment>
  ));
}

/**
 * «Пара» / «Три відмінки»: the noun of the card and its lines, in order. The current line is marked, a pending one is
 * quiet, a done one shows its sentence with the answer in bold and its question («Wohin?») as a small tag.
 */
export function ContrastPrompt({ prompt }: { prompt: Prompt<'contrast'> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.body}>
      <p className={cx('word', styles.cue)} lang="de">
        {prompt.cue}
      </p>
      <ol className={styles.lines}>
        {prompt.lines.map((line) => (
          <li
            key={line.itemId}
            className={cx(
              styles.line,
              line.state === 'pending' && styles.pending,
              line.state === 'done' && styles.done,
              line.state === 'current' && styles.current,
            )}
            aria-current={line.state === 'current' ? 'step' : undefined}
          >
            <span className={styles.text} lang="de">
              {line.state === 'done' ? filledSentence(line.de, line.answer) : line.de}
            </span>
            {line.state === 'done' && line.label !== null && (
              <span className={styles.label} lang="de">
                {line.label}
              </span>
            )}
          </li>
        ))}
      </ol>
      <HintReveal open={open} onOpen={() => setOpen(true)}>
        <span lang="uk">{prompt.uk}</span>
      </HintReveal>
    </div>
  );
}
