// One card: both sides (editable), the level of each direction, the date it was added, delete.
import { directionLabel, directionMarker, type CardDto, type Direction, type SideErrorCode, type UpdateCardRequest } from '@words/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { invalidateCards, isApiError, reportMutationError, useCardQuery, useDeleteCard, useUpdateCard } from '../../api/queries';
import { formatDate } from '../../lib/format';
import { S } from '../../strings';
import { Button } from '../Button';
import { ConfirmDialog } from '../ConfirmDialog';
import { Sheet } from '../Sheet';
import { TextField } from '../TextField';
import { toast } from '../Toast';
import { UmlautKeys } from '../train/UmlautKeys';
import { MAX_SIDE_INPUT } from './AddSheet';
import styles from './CardSheet.module.css';
import { LevelMeter } from './LevelMeter';

type Side = 'foreign' | 'native';

const DIRECTIONS: readonly Direction[] = ['foreign_to_native', 'native_to_foreign'];

/** `details` of a `validation` error of the update, when it names the side that is wrong and why. */
function fieldProblem(error: unknown): { field: Side; reason: SideErrorCode } | null {
  if (!isApiError(error, 'validation')) return null;
  const details = error.details as { field?: unknown; reason?: unknown } | null | undefined;
  const field = details?.field;
  const reason = details?.reason;
  if ((field !== 'foreign' && field !== 'native') || typeof reason !== 'string' || !Object.prototype.hasOwnProperty.call(S.card.fieldError, reason)) return null;
  return { field, reason: reason as SideErrorCode };
}

export interface CardSheetProps {
  /** the card as the list has it: shown at once, then refreshed from the server */
  card: CardDto;
  foreignLang: string;
  nativeLang: string;
  /** the user's time zone: the date of the card is the same day the bot shows */
  timezone: string;
  /** the sheet is to be closed: the user said so, or the card was saved, deleted or turned out to be gone */
  onClose(): void;
}

/** Mounted per card (the parent keys it by the card's id): every card starts with untouched fields. */
export function CardSheet({ card: listed, foreignLang, nativeLang, timezone, onClose }: CardSheetProps) {
  const client = useQueryClient();
  const fresh = useCardQuery(listed.id, listed);
  const update = useUpdateCard();
  const remove = useDeleteCard();
  const card = fresh.data ?? listed;

  const foreignField = useRef<HTMLInputElement>(null);
  /** Only what the user typed: an untouched field keeps following the card, also when the refresh changes it. */
  const [draft, setDraft] = useState<Partial<Record<Side, string>>>({});
  const [fieldError, setFieldError] = useState<Partial<Record<Side, string>>>({});
  const [duplicate, setDuplicate] = useState(false);
  /** the helper keys: there from the moment the word field is typed in until the other field is (see AddSheet) */
  const [keys, setKeys] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const leaving = useRef(false);

  const changes: UpdateCardRequest = {};
  if (draft.foreign !== undefined && draft.foreign !== card.foreign) changes.foreign = draft.foreign;
  if (draft.native !== undefined && draft.native !== card.native) changes.native = draft.native;
  const changed = changes.foreign !== undefined || changes.native !== undefined;

  const edit = (side: Side, value: string): void => {
    setDraft((current) => ({ ...current, [side]: value }));
    setFieldError((current) => ({ ...current, [side]: undefined }));
    setDuplicate(false);
  };

  /** The card was deleted meanwhile (in the bot, in another tab): say so, close, and let the list catch up. */
  const gone = (): void => {
    if (leaving.current) return;
    leaving.current = true;
    toast.show(S.card.gone);
    invalidateCards(client);
    onClose();
  };

  const missing = isApiError(fresh.error, 'not_found');
  useEffect(() => {
    if (missing) gone();
  });

  const save = (): void => {
    if (!changed || update.isPending) return;
    setFieldError({});
    setDuplicate(false);
    update.mutate(
      { id: card.id, changes },
      {
        onSuccess: () => {
          leaving.current = true;
          toast.show(S.card.saved);
          onClose();
        },
        onError: (error) => {
          const problem = fieldProblem(error);
          if (problem) setFieldError({ [problem.field]: S.card.fieldError[problem.reason] });
          else if (isApiError(error, 'duplicate')) setDuplicate(true);
          else if (isApiError(error, 'not_found')) gone();
          else reportMutationError(error);
        },
      },
    );
  };

  const confirmDelete = (): void => {
    remove.mutate(card.id, {
      onSuccess: () => {
        leaving.current = true;
        toast.show(S.card.deleted);
        onClose();
      },
      onError: (error) => {
        setConfirming(false);
        if (isApiError(error, 'not_found')) gone();
        else reportMutationError(error);
      },
    });
  };

  return (
    <Sheet open title={S.card.title} dirty={changed} onClose={onClose}>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <TextField
          ref={foreignField}
          label={S.card.foreignLabel}
          lang={foreignLang}
          maxLength={MAX_SIDE_INPUT}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          value={draft.foreign ?? card.foreign}
          error={fieldError.foreign}
          onChange={(event) => edit('foreign', event.target.value)}
          onFocus={() => setKeys(true)}
        />
        {keys && foreignLang === 'de' && <UmlautKeys target={foreignField} onInsert={(value) => edit('foreign', value)} />}
        <TextField
          label={S.card.nativeLabel}
          lang={nativeLang}
          maxLength={MAX_SIDE_INPUT}
          autoComplete="off"
          autoCapitalize="off"
          enterKeyHint="done"
          value={draft.native ?? card.native}
          error={fieldError.native}
          onChange={(event) => edit('native', event.target.value)}
          onFocus={() => setKeys(false)}
        />
        {duplicate && (
          <p className={styles.note} role="alert">
            {S.card.duplicate}
          </p>
        )}

        <dl className={styles.facts}>
          {DIRECTIONS.map((direction) => {
            const progress = card.progress[direction];
            return (
              <div key={direction} className={styles.fact}>
                <dt>
                  <span aria-hidden="true">{directionMarker(direction, foreignLang, nativeLang)}</span>
                  <span className="vh">{directionLabel(direction, foreignLang, nativeLang)}</span>
                </dt>
                <dd className={styles.level}>
                  {progress === null ? (
                    S.card.notSeen
                  ) : (
                    <>
                      <LevelMeter box={progress.box} />
                      {S.card.level(progress.box)}
                    </>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
        <p className={styles.added}>{S.card.added(formatDate(card.createdAt, timezone))}</p>

        <div className={styles.actions}>
          <Button type="submit" variant="primary" block busy={update.isPending} disabled={!changed} keepFocus>
            {S.common.save}
          </Button>
          <Button variant="destructive" block disabled={update.isPending} onClick={() => setConfirming(true)}>
            {S.common.remove}
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirming}
        title={S.card.deleteTitle}
        body={S.card.deleteBody}
        confirmLabel={S.common.remove}
        cancelLabel={S.common.cancel}
        destructive
        busy={remove.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setConfirming(false)}
      />
    </Sheet>
  );
}
