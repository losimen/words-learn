// «Розклад»: a document as it looks in real life (a departure board, a door sign, a cinema ticket strip, a plain card)
// drawn as an accessible HTML table, the question and the sentence with the gap under it. After the verdict the row of
// the answer is lit.
import type { GrammarAnswerResult, GrammarPrompt } from '@words/core';
import { cx } from '../../../lib/cx';
import styles from './TimetablePrompt.module.css';

type TimetableKind = Extract<GrammarPrompt, { exercise: 'timetable' }>['doc']['kind'];

/** The look of each kind of document. */
const LOOK: Readonly<Record<TimetableKind, string | undefined>> = {
  fahrplan: styles.fahrplan,
  oeffnungszeiten: styles.sign,
  kino: styles.kino,
  arzt: styles.plain,
  kurs: styles.plain,
};

export function TimetablePrompt({ prompt, outcome }: { prompt: Extract<GrammarPrompt, { exercise: 'timetable' }>; outcome: GrammarAnswerResult | null }) {
  const lit = outcome?.detail?.row ?? null;
  const { doc } = prompt;
  return (
    <div className={styles.body}>
      <div className={cx(styles.doc, LOOK[doc.kind])}>
        <table className={styles.table} lang="de">
          <caption className={styles.title}>{doc.title}</caption>
          <thead>
            <tr>
              {doc.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {doc.rows.map((row, i) => (
              <tr key={i} className={cx(lit === i && styles.lit)}>
                {row.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.question} lang="de">
        {prompt.question}
      </p>
      <p className={cx('word', styles.gap)} lang="de">
        {prompt.gap}
      </p>
    </div>
  );
}
