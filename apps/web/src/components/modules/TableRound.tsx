// The table exercise: one verb, its seven forms as seven labelled fields. «Перевірити всі» sends every form in the
// order of the round; each form then shows its verdict and, when it was wrong, the form itself.
import { type GrammarAnswerResult, type GrammarPrompt, type GrammarTopicDetail, type RoundCounters } from '@words/core';
import { useRef, useState, type KeyboardEvent } from 'react';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import { Button } from '../Button';
import { Sheet } from '../Sheet';
import { TextField, type FieldTone } from '../TextField';
import { UmlautKeys } from '../train/UmlautKeys';
import { ConjugationTable } from './ConjugationTable';
import { RoundHeader } from './RoundHeader';
import styles from './TableRound.module.css';

/** The table prompt of the round: the cells in queue order; the current one is `itemId`. */
export type TablePrompt = Extract<GrammarPrompt, { exercise: 'table' }>;

export interface TableRoundProps {
  prompt: TablePrompt;
  /** the verdicts of the check on screen, by item id; null while the forms are being typed */
  verdicts: Record<string, GrammarAnswerResult> | null;
  counters: RoundCounters;
  checking: boolean;
  stopping: boolean;
  keyboardOpen: boolean;
  reference: NonNullable<GrammarTopicDetail['reference']>;
  onCheck(values: Record<string, string>): void;
  onNext(): void;
  onStop(): void;
  onHideKeyboard(): void;
}

export function TableRound({ prompt, verdicts, counters, checking, stopping, keyboardOpen, reference, onCheck, onNext, onStop, onHideKeyboard }: TableRoundProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [sheet, setSheet] = useState(false);
  const fields = useRef(new Map<string, HTMLInputElement>());
  const focused = useRef<HTMLInputElement | null>(null);
  const focusedId = useRef<string | null>(null);

  // A form can be typed while it is still to answer: not yet answered in this round, or the current one again after
  // a wrong answer was re-queued (the server asks it once more).
  const editable = prompt.cells.filter((cell) => !cell.done || cell.itemId === prompt.itemId).map((cell) => cell.itemId);
  const complete = editable.every((id) => (values[id] ?? '').trim() !== '');
  const shown = verdicts !== null;

  const insert = (next: string): void => {
    const id = focusedId.current;
    if (id !== null) setValues((current) => ({ ...current, [id]: next }));
  };

  const onKeyDown = (id: string, event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (event.repeat) return;
    const following = editable[editable.indexOf(id) + 1];
    if (following !== undefined) fields.current.get(following)?.focus({ preventScroll: true });
    else if (complete && !checking) onCheck(values);
  };

  const next = (): void => {
    setValues({});
    onNext();
  };

  return (
    <div className={cx(styles.session, keyboardOpen && styles.compact)}>
      <RoundHeader
        counters={counters}
        stopping={stopping}
        keyboardOpen={keyboardOpen}
        onStop={onStop}
        onHideKeyboard={onHideKeyboard}
        extra={
          <Button keepFocus onClick={() => setSheet(true)}>
            {S.modules.tableReference}
          </Button>
        }
      />
      <p className={cx('word', styles.verb)} lang="de">
        {prompt.verb}
        <span className={styles.uk} lang="uk">
          {prompt.uk}
        </span>
      </p>

      <ul className={styles.rows}>
        {prompt.cells.map((cell) => {
          const verdict = verdicts?.[cell.itemId];
          const isEditable = !shown && editable.includes(cell.itemId);
          if (!isEditable && verdict === undefined) {
            return (
              <li key={cell.itemId} className={styles.row}>
                <span className={styles.label}>{cell.pronoun}</span>
                <span className={styles.done}>{cell.done ? S.modules.cellDone : ''}</span>
              </li>
            );
          }
          const tone: FieldTone | null = verdict === undefined ? null : verdict.verdict === 'correct' ? 'ok' : 'bad';
          return (
            <li key={cell.itemId} className={styles.row}>
              <span className={styles.label}>{cell.pronoun}</span>
              <div className={styles.field}>
                <TextField
                  ref={(element) => {
                    if (element) fields.current.set(cell.itemId, element);
                    else fields.current.delete(cell.itemId);
                  }}
                  aria-label={S.modules.tableCell(cell.pronoun)}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  lang="de"
                  enterKeyHint="next"
                  maxLength={1000}
                  value={values[cell.itemId] ?? ''}
                  tone={tone}
                  onChange={(event) => {
                    if (!shown) setValues((current) => ({ ...current, [cell.itemId]: event.target.value }));
                  }}
                  onFocus={() => {
                    focused.current = fields.current.get(cell.itemId) ?? null;
                    focusedId.current = cell.itemId;
                  }}
                  onKeyDown={(event) => onKeyDown(cell.itemId, event)}
                />
                {verdict?.verdict === 'wrong' && (
                  <p className={cx('word', styles.expected)} lang="de">
                    {verdict.expected}
                  </p>
                )}
                {verdict?.formTranslation && <p className={styles.translation}>{verdict.formTranslation}</p>}
              </div>
            </li>
          );
        })}
      </ul>

      {!shown && <UmlautKeys target={focused} onInsert={insert} disabled={checking} />}
      {!shown && <p className={styles.hint}>{S.modules.tableHint}</p>}

      {shown ? (
        <Button variant="primary" block keepFocus onClick={next}>
          {S.train.next}
        </Button>
      ) : (
        <Button variant="primary" block keepFocus disabled={!complete} busy={checking} onClick={() => onCheck(values)}>
          {S.modules.tableCheck}
        </Button>
      )}

      <Sheet open={sheet} title={S.modules.referenceTitle} onClose={() => setSheet(false)}>
        <ConjugationTable id="table-sheet" pronouns={reference.pronouns} verbs={reference.verbs} />
      </Sheet>
    </div>
  );
}
