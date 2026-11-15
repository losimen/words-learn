// The add sheet: one card through a two-field form, or many at once as a pasted list. Both go to the same request —
// the server parses, swaps, de-duplicates and reports; this file only shows what came back.
import { ADD_ERROR_COPY, MAX_BULK_TEXT_LENGTH, type AddCardsResult } from '@words/core';
import { useEffect, useId, useRef, useState } from 'react';
import { isApiError, reportMutationError, useAddCards, useUndoAdd } from '../../api/queries';
import { keepDashes } from '../../lib/dashes';
import { S } from '../../strings';
import { Button } from '../Button';
import { Segmented, type SegmentedOption } from '../Segmented';
import { Sheet } from '../Sheet';
import { TextArea, TextField } from '../TextField';
import { toast } from '../Toast';
import { UmlautKeys } from '../train/UmlautKeys';
import { AddResult } from './AddResult';
import styles from './AddSheet.module.css';

type Tab = 'one' | 'bulk';

const TABS: ReadonlyArray<SegmentedOption<Tab>> = [
  { value: 'one', label: S.add.tabOne },
  { value: 'bulk', label: S.add.tabBulk },
];

/**
 * What the request accepts per side (7.2). The real limit of a side is the server's and comes back as an error with
 * its own wording; this only keeps a runaway paste from turning into a malformed request.
 */
export const MAX_SIDE_INPUT = 2000;

/** From this share of the limit on, the list field says that the text has to be split. */
const BULK_WARN_SHARE = 0.9;

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

interface FormProps {
  foreignLang: string;
  nativeLang: string;
  /** the form holds text that has not been added: closing the sheet would lose it */
  onDirtyChange(dirty: boolean): void;
}

/** Tab "one word": two fields; Enter walks from the first to the second and then sends. */
function OneForm({ foreignLang, nativeLang, onDirtyChange }: FormProps) {
  const add = useAddCards();
  const undo = useUndoAdd();
  const foreignField = useRef<HTMLInputElement>(null);
  const nativeField = useRef<HTMLInputElement>(null);
  const [foreign, setForeign] = useState('');
  const [native, setNative] = useState('');
  /** the inline note under the fields: the card is already there, or why the pair was not accepted */
  const [note, setNote] = useState<string | null>(null);
  /**
   * The helper keys belong to the word field. They stay until the other field is being typed in — not merely until
   * the word field loses the focus: pressing a button must not move the layout under the finger.
   */
  const [keys, setKeys] = useState(true);

  const dirty = foreign !== '' || native !== '';
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const editForeign = (value: string): void => {
    setForeign(value);
    setNote(null);
  };

  const submit = (): void => {
    if (!dirty || add.isPending) return;
    add.mutate(
      { foreign, native },
      {
        onSuccess: (result) => {
          const [added] = result.added;
          const [problem] = result.errors;
          if (added) {
            const { batchId } = result;
            // The texts as the server stored them — possibly swapped, when the sides were typed the other way round.
            toast.show(
              S.add.addedOne(added.foreign, added.native),
              batchId === null ? {} : { action: { label: S.words.undo, run: () => undo.mutate(batchId) } },
            );
            setForeign('');
            setNative('');
            setNote(null);
            foreignField.current?.focus();
          } else if (result.duplicates.length > 0) {
            setNote(S.add.duplicateOne);
          } else if (problem) {
            setNote(capitalize(ADD_ERROR_COPY[problem.error]));
          }
        },
        onError: reportMutationError,
      },
    );
  };

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <TextField
        ref={foreignField}
        data-autofocus
        label={S.add.foreignLabel(foreignLang)}
        lang={foreignLang}
        maxLength={MAX_SIDE_INPUT}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="next"
        value={foreign}
        onChange={(event) => editForeign(event.target.value)}
        onFocus={() => setKeys(true)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          nativeField.current?.focus();
        }}
      />
      {keys && foreignLang === 'de' && <UmlautKeys target={foreignField} onInsert={editForeign} />}
      <TextField
        ref={nativeField}
        label={S.add.nativeLabel(nativeLang)}
        lang={nativeLang}
        maxLength={MAX_SIDE_INPUT}
        autoComplete="off"
        autoCapitalize="off"
        enterKeyHint="done"
        value={native}
        onChange={(event) => {
          setNative(event.target.value);
          setNote(null);
        }}
        onFocus={() => setKeys(false)}
      />
      {note !== null && (
        <p className={styles.note} role="alert">
          {keepDashes(note)}
        </p>
      )}
      <Button type="submit" variant="primary" block busy={add.isPending} disabled={!dirty} keepFocus>
        {S.add.submitOne}
      </Button>
    </form>
  );
}

/** Tab "as a list": a textarea in the `word --- translation` line format, and the report of what came of it. */
function BulkForm({ foreignLang, nativeLang, onDirtyChange, onDone }: FormProps & { onDone(): void }) {
  const add = useAddCards();
  const undo = useUndoAdd();
  const report = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState<AddCardsResult | null>(null);
  /** the batch of `result` can still be undone, as far as this form knows */
  const [undoable, setUndoable] = useState(true);
  /** the request itself was refused for its size */
  const [tooLong, setTooLong] = useState(false);

  const dirty = text !== '';
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  // The report is put above the field: bring it into view (with the tabs above it — see its scroll margin).
  useEffect(() => {
    if (result !== null) report.current?.scrollIntoView?.({ block: 'start' });
  }, [result]);

  const batchId = result?.batchId ?? null;
  const blank = text.trim() === '';
  const nearLimit = text.length >= MAX_BULK_TEXT_LENGTH * BULK_WARN_SHARE;
  const leftover = result !== null && result.errors.length > 0 && !blank;

  const submit = (): void => {
    if (blank || add.isPending) return;
    setTooLong(false);
    add.mutate(
      { text },
      {
        onSuccess: (next) => {
          setResult(next);
          setUndoable(true);
          // Presentation only: what was not understood stays in the field, to be corrected and sent again.
          setText(next.errors.map((problem) => problem.raw).join('\n'));
        },
        onError: (error) => {
          // The only thing that can be malformed about this request is its size.
          if (isApiError(error) && (error.code === 'validation' || error.status === 413)) setTooLong(true);
          else reportMutationError(error);
        },
      },
    );
  };

  const undoBatch = (id: number): void => {
    undo.mutate(id, {
      // The cards of the report are gone again: so is the report.
      onSuccess: () => setResult(null),
      onError: (error) => {
        if (isApiError(error, 'undo_unavailable')) setUndoable(false);
      },
    });
  };

  return (
    <>
      {/* Always in the document, so that the report is announced when it is put into it. */}
      <div ref={report} className={styles.report} aria-live="polite">
        {result !== null && (
          <AddResult result={result} foreignLang={foreignLang} nativeLang={nativeLang}>
            <div className={styles.reportActions}>
              {batchId !== null && undoable && (
                <Button busy={undo.isPending} onClick={() => undoBatch(batchId)}>
                  {S.add.undoBatch}
                </Button>
              )}
              <Button className={styles.done} onClick={onDone}>
                {S.common.done}
              </Button>
            </div>
          </AddResult>
        )}
      </div>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <TextArea
          label={S.add.bulkLabel}
          rows={8}
          maxLength={MAX_BULK_TEXT_LENGTH}
          placeholder={S.add.bulkPlaceholder}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setTooLong(false);
          }}
          hint={nearLimit ? S.add.bulkTooLong : leftover ? S.add.resultErrorsHint : keepDashes(S.add.bulkHint)}
          error={tooLong ? S.add.bulkTooLong : null}
        />
        <Button type="submit" variant="primary" block busy={add.isPending} disabled={blank}>
          {S.add.submitBulk}
        </Button>
      </form>
    </>
  );
}

export interface AddSheetProps {
  foreignLang: string;
  nativeLang: string;
  /** the sheet is to be closed: the user said so (and agreed to lose unsaved text), or pressed "done" */
  onClose(): void;
}

/** Mounted while it is open: every opening starts with empty forms. */
export function AddSheet({ foreignLang, nativeLang, onClose }: AddSheetProps) {
  const id = useId();
  const [tab, setTab] = useState<Tab>('one');
  const [dirtyOne, setDirtyOne] = useState(false);
  const [dirtyBulk, setDirtyBulk] = useState(false);

  return (
    <Sheet open title={S.add.title} dirty={dirtyOne || dirtyBulk} onClose={onClose}>
      <Segmented id={id} options={TABS} value={tab} onChange={setTab} aria-label={S.add.title} />
      {/* Both panels stay mounted: switching the tab loses neither the typed text nor a report. */}
      <div id={`${id}-one-panel`} role="tabpanel" aria-labelledby={`${id}-one`} hidden={tab !== 'one'}>
        <div className={styles.panel}>
          <OneForm foreignLang={foreignLang} nativeLang={nativeLang} onDirtyChange={setDirtyOne} />
        </div>
      </div>
      <div id={`${id}-bulk-panel`} role="tabpanel" aria-labelledby={`${id}-bulk`} hidden={tab !== 'bulk'}>
        <div className={styles.panel}>
          <BulkForm foreignLang={foreignLang} nativeLang={nativeLang} onDirtyChange={setDirtyBulk} onDone={onClose} />
        </div>
      </div>
    </Sheet>
  );
}
