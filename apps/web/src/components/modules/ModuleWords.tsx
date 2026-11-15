// The module's vocabulary on its page: the counts, the bulk add, and the word list (closed by default, read on opening).
import { GRAMMAR_COPY, type ModuleWordCounts, type ModuleWordDto, type ModuleWordGroup } from '@words/core';
import { useState } from 'react';
import { useAddModuleWords, useModuleWordsQuery } from '../../api/queries';
import { S } from '../../strings';
import { cx } from '../../lib/cx';
import { Button } from '../Button';
import { Skeleton } from '../states/Skeleton';
import styles from './ModuleWords.module.css';

const GROUPS: readonly ModuleWordGroup[] = ['verbs', 'phrases', 'words'];

export interface ModuleWordsProps {
  topic: string;
  counts: ModuleWordCounts;
  /** the headings of the word groups of the module */
  groupLabels: Readonly<Record<ModuleWordGroup, string>>;
}

export function ModuleWords({ topic, counts, groupLabels }: ModuleWordsProps) {
  const [open, setOpen] = useState(false);
  const words = useModuleWordsQuery(topic, open);
  const add = useAddModuleWords(topic);
  if (counts.total === 0) return null;

  const list = open ? words.data : undefined;
  const available = counts.total - counts.added;
  const pending = add.isPending ? add.variables : undefined;
  const addingAll = pending !== undefined && pending.ids === undefined;

  return (
    <section className={styles.section}>
      <h2 className="caps">{GRAMMAR_COPY.wordsTitle}</h2>
      <p className={styles.summary}>{GRAMMAR_COPY.wordsLine(counts.added, counts.total, counts.learned)}</p>
      {available > 0 && (
        <Button variant="primary" block busy={addingAll} disabled={add.isPending} onClick={() => add.mutate({})}>
          {S.modules.addAll(available)}
        </Button>
      )}
      <Button variant="secondary" block aria-expanded={open} aria-controls={`${topic}-words`} onClick={() => setOpen((value) => !value)}>
        {open ? S.modules.wordsHide : S.modules.wordsShow}
      </Button>

      <div id={`${topic}-words`} hidden={!open}>
        {list !== undefined && (
          <div className={styles.groups}>
            {GROUPS.map((group) => {
              const rows = list.filter((word) => word.group === group);
              if (rows.length === 0) return null;
              return (
                <div key={group} className={styles.group}>
                  <h3 className={cx('caps', styles.groupTitle)}>{groupLabels[group]}</h3>
                  <ul className={styles.rows}>
                    {rows.map((word) => (
                      <WordRow
                        key={word.id}
                        word={word}
                        disabled={add.isPending}
                        busy={pending?.ids?.includes(word.id) === true}
                        onAdd={(id) => add.mutate({ ids: [id] })}
                      />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
        {open && list === undefined && words.isError && <p className={styles.loadFailed}>{S.modules.wordsLoadFailed}</p>}
        {open && list === undefined && !words.isError && (
          <div aria-hidden="true" className={styles.skeleton}>
            <Skeleton height={44} />
            <Skeleton height={44} />
            <Skeleton height={44} />
          </div>
        )}
      </div>
    </section>
  );
}

interface WordRowProps {
  word: ModuleWordDto;
  disabled: boolean;
  busy: boolean;
  onAdd: (id: string) => void;
}

/** One word: the German (word font) and the Ukrainian (muted), an optional note, and the status control on the right. */
function WordRow({ word, disabled, busy, onAdd }: WordRowProps) {
  return (
    <li className={styles.row}>
      <span className={styles.texts}>
        <span className={cx('word', styles.de)}>{word.de}</span>
        <span className={styles.uk}>{word.uk}</span>
        {word.note !== null && <span className={styles.note}>{word.note}</span>}
      </span>
      {word.status === 'available' && (
        <button
          type="button"
          className={styles.add}
          aria-label={S.modules.wordAdd(word.de)}
          disabled={disabled}
          aria-busy={busy || undefined}
          onClick={() => onAdd(word.id)}
        >
          +
        </button>
      )}
      {word.status === 'added' && (
        <span role="img" aria-label={S.modules.wordAddedMark} className={styles.mark}>
          ✓
        </span>
      )}
      {word.status === 'learned' && (
        <span role="img" aria-label={S.modules.wordLearnedMark} className={styles.mark}>
          🟢
        </span>
      )}
    </li>
  );
}
