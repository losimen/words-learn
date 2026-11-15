// The reference table of a topic: the verbs in rows, the pronouns in columns. «Однина» shows the three singular
// columns, «Множина» the four plural ones; each view fits a 343 px column without horizontal scrolling.
import { useState } from 'react';
import { S } from '../../strings';
import { Segmented } from '../Segmented';
import styles from './ConjugationTable.module.css';

type NumberOf = 'singular' | 'plural';

/** Index of the pronouns per number: ich, du, er/sie/es · wir, ihr, sie, Sie. */
const COLUMNS: Record<NumberOf, readonly number[]> = { singular: [0, 1, 2], plural: [3, 4, 5, 6] };

export interface ConjugationTableProps {
  /** unique within the page: the ids of the segmented control and its panel */
  id: string;
  pronouns: readonly string[];
  verbs: ReadonlyArray<{ verb: string; uk: string; forms: readonly string[] }>;
}

export function ConjugationTable({ id, pronouns, verbs }: ConjugationTableProps) {
  const [number, setNumber] = useState<NumberOf>('singular');
  const columns = COLUMNS[number];
  return (
    <div className={styles.reference}>
      <Segmented<NumberOf>
        id={id}
        aria-label={S.modules.referenceTitle}
        options={[
          { value: 'singular', label: S.modules.singular },
          { value: 'plural', label: S.modules.plural },
        ]}
        value={number}
        onChange={setNumber}
      />
      <div role="tabpanel" id={`${id}-${number}-panel`} aria-labelledby={`${id}-${number}`} className={styles.panel}>
        <table className={styles.table}>
          <colgroup>
            <col className={styles.verbColumn} />
            {columns.map((p) => (
              <col key={p} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="vh">
                {S.modules.referenceTitle}
              </th>
              {columns.map((p) => (
                <th key={p} scope="col" className={styles.head}>
                  {pronouns[p]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {verbs.map((row) => (
              <tr key={row.verb}>
                <th scope="row" className={styles.verb}>
                  <span className={styles.infinitive}>{row.verb}</span>
                  <span className={styles.uk} lang="uk">
                    {row.uk}
                  </span>
                </th>
                {columns.map((p) => (
                  <td key={p} className={styles.form}>
                    {row.forms[p]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
