// «Діалог з пасткою»: the dialogue as chat bubbles (the speaker's emoji as the avatar, alternating sides), the question
// under it. After the verdict the line that decides the answer is lit; the trap times are named in the verdict.
import type { GrammarAnswerResult, GrammarPrompt } from '@words/core';
import { cx } from '../../../lib/cx';
import styles from './DialoguePrompt.module.css';

export function DialoguePrompt({ prompt, outcome }: { prompt: Extract<GrammarPrompt, { exercise: 'dialogue' }>; outcome: GrammarAnswerResult | null }) {
  const decisive = outcome?.detail?.decisive ?? null;
  // the first speaker is on the left; every other speaker alternates by first appearance
  const speakers = [...new Set(prompt.lines.map((line) => line.who))];
  return (
    <div className={styles.body}>
      <ol className={styles.chat} lang="de">
        {prompt.lines.map((line, i) => (
          <li key={i} className={cx(styles.line, speakers.indexOf(line.who) % 2 === 1 && styles.right, decisive === i && styles.decisive)}>
            <span className={styles.avatar} aria-hidden="true">
              {line.who}
            </span>
            <span className={styles.bubble}>{line.de}</span>
          </li>
        ))}
      </ol>
      <p className={cx('word', styles.question)} lang="de">
        {prompt.question}
      </p>
    </div>
  );
}
