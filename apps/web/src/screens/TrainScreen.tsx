// Training (`/`). The server owns the session; this screen shows its state and, between an answer and the "next" button,
// holds on to the question that was just answered (the next one is already in the cache, but not shown yet).
import { ACCEPT_COPY, FEEDBACK_COPY, type AnswerOutcome, type Question, type SessionCounters } from '@words/core';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { isApiError, reportMutationError, useAcceptAnswer, useAnswer, useReveal, useStartTraining, useStopTraining, useTrainingQuery } from '../api/queries';
import { Button } from '../components/Button';
import type { FieldTone } from '../components/TextField';
import { toast } from '../components/Toast';
import { IconKeyboardHide } from '../components/icons';
import { ModulesBlock } from '../components/modules/ModulesBlock';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { SoundToggle } from '../components/SoundToggle';
import { Skeleton, SkeletonGroup } from '../components/states/Skeleton';
import { AnswerForm } from '../components/train/AnswerForm';
import { FeedbackPanel } from '../components/train/FeedbackPanel';
import { IdleView } from '../components/train/IdleView';
import { PromptCard } from '../components/train/PromptCard';
import { SessionSummary } from '../components/train/SessionSummary';
import { haptic, hideTelegramKeyboard } from '../env/telegram';
import { useKeyboardOpen } from '../env/viewport';
import { cx } from '../lib/cx';
import { playSound } from '../lib/sound';
import { hasModules } from '../lib/tenant';
import { S } from '../strings';
import styles from './TrainScreen.module.css';

function toneOf(outcome: AnswerOutcome): FieldTone {
  if (outcome.revealed) return 'muted';
  return outcome.verdict === 'correct' ? 'ok' : outcome.verdict === 'almost' ? 'warn' : 'bad';
}

function TrainSkeleton() {
  return (
    <SkeletonGroup className={styles.session}>
      <div className={styles.header} />
      <div className={styles.skeletonCard}>
        <Skeleton width={32} height={2} />
        <Skeleton width={148} height={12} />
        <Skeleton width="62%" height={36} className={styles.skeletonWord} />
      </div>
      <Skeleton height={2} className={styles.skeletonLine} />
      <Skeleton height={48} className={styles.skeletonButton} />
    </SkeletonGroup>
  );
}

export function TrainScreen() {
  const training = useTrainingQuery();
  const start = useStartTraining();
  const answer = useAnswer();
  const reveal = useReveal();
  const accept = useAcceptAnswer();
  const stop = useStopTraining();
  const [, navigate] = useLocation();
  const keyboardOpen = useKeyboardOpen();

  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const [value, setValue] = useState('');
  /** the question the field belongs to; another one on screen empties the field */
  const [fieldQuestionId, setFieldQuestionId] = useState<string | null>(null);
  /** the question on screen while its answer is being sent and while its verdict is shown */
  const [held, setHeld] = useState<Question | null>(null);
  const [outcome, setOutcome] = useState<AnswerOutcome | null>(null);
  const [summary, setSummary] = useState<{ counters: SessionCounters | null } | null>(null);

  const state = training.data;
  const current = state?.status === 'asking' ? state.question : null;
  const question = held ?? current;
  // While the session is being stopped the question can no longer be answered: a verdict that arrived after the
  // summary would otherwise be shown on the first question of the next session.
  const pending = answer.isPending ? 'answer' : reveal.isPending ? 'reveal' : stop.isPending ? 'stop' : null;

  if (held === null && current !== null && current.id !== fieldQuestionId) {
    setFieldQuestionId(current.id);
    setValue('');
  }

  /** The field owns the keyboard: give the focus back to it unless the user has moved on to another part of the app. */
  const refocus = useCallback(() => {
    const active = document.activeElement;
    if (active !== null && active !== document.body && root.current?.contains(active) === false) return;
    input.current?.focus({ preventScroll: true });
  }, []);

  /** Lets go of the answered question: the screen shows whatever the server says is current. */
  const release = useCallback(() => {
    setHeld(null);
    setOutcome(null);
    setValue('');
  }, []);

  const next = useCallback(() => {
    release();
    refocus();
  }, [refocus, release]);

  const showOutcome = (result: AnswerOutcome): void => {
    setOutcome(result);
    // What was graded: for a replayed answer this is the recorded text, not necessarily the one in the field.
    if (result.answer !== null) setValue(result.answer);
    const kind = result.verdict === 'correct' ? 'success' : result.verdict === 'almost' ? 'warning' : 'error';
    haptic(kind);
    playSound(result.revealed ? 'reveal' : kind);
  };

  const onRequestError = (error: unknown): void => {
    setHeld(null);
    if (isApiError(error, 'stale_question')) {
      // Nothing was recorded: the trainer has moved on (or the card is gone). Show the question that is current.
      toast.show(FEEDBACK_COPY.questionChanged);
      void training.refetch();
    } else if (isApiError(error, 'no_session')) {
      if ((error.details as { expired?: unknown } | null | undefined)?.expired === true) toast.show(FEEDBACK_COPY.sessionPaused);
      void training.refetch();
    } else {
      // A network failure has already been retried once (useAnswer / useReveal); the typed answer stays in the field.
      reportMutationError(error);
    }
  };

  const submit = (): void => {
    if (current === null || pending !== null) return;
    setHeld(current);
    answer.mutate({ questionId: current.id, answer: value }, { onSuccess: (result) => showOutcome(result.outcome), onError: onRequestError });
  };

  const giveUp = (): void => {
    if (current === null || pending !== null) return;
    setHeld(current);
    reveal.mutate({ questionId: current.id }, { onSuccess: (result) => showOutcome(result.outcome), onError: onRequestError });
  };

  /** The verdict was wrong after all: the typed answer becomes an alternative translation and counts as correct. */
  const overrule = (): void => {
    if (outcome === null || accept.isPending) return;
    accept.mutate(
      { questionId: outcome.questionId },
      {
        onSuccess: (result) => {
          // the panel itself names the added translation; a toast would cover its "next" button
          setOutcome(result.outcome);
          haptic('success');
          playSound('success');
        },
        onError: (error) => {
          if (isApiError(error, 'stale_question') || isApiError(error, 'no_session')) toast.show(ACCEPT_COPY.unavailable);
          else reportMutationError(error);
        },
      },
    );
  };

  const finish = (): void => {
    stop.mutate(undefined, {
      onSuccess: (result) => {
        release();
        setSummary({ counters: result.summary });
      },
      onError: reportMutationError,
    });
  };

  const begin = (): void => {
    start.mutate(undefined, { onSuccess: () => setSummary(null), onError: reportMutationError });
  };

  const hideKeyboard = (): void => {
    input.current?.blur();
    hideTelegramKeyboard();
  };

  // Everything that matters must be in view above an open keyboard: after a verdict the panel with its "next"
  // button; while a question is asked, the field with the helper keys and the two buttons under it.
  const questionId = question?.id;
  useEffect(() => {
    if (outcome !== null) panel.current?.scrollIntoView?.({ block: 'nearest' });
    else if (keyboardOpen) input.current?.form?.scrollIntoView?.({ block: 'nearest' });
  }, [outcome, keyboardOpen, questionId]);

  let view: ReactNode;
  if (summary !== null) {
    view = <SessionSummary summary={summary.counters} starting={start.isPending} onAgain={begin} onStats={() => navigate('/stats')} />;
  } else if (question !== null) {
    view = (
      <div className={styles.session}>
        <div className={styles.header}>
          {keyboardOpen && (
            <button type="button" className={styles.hideKeyboard} aria-label={S.train.hideKeyboard} onClick={hideKeyboard}>
              <IconKeyboardHide />
            </button>
          )}
          <Button className={styles.stop} busy={stop.isPending} disabled={pending !== null} keepFocus onClick={finish}>
            {S.train.stop}
          </Button>
        </div>
        <PromptCard
          questionId={question.id}
          direction={question.direction}
          prompt={question.prompt}
          promptLang={question.promptLang}
          answerLang={question.answerLang}
          practiceStarted={question.practiceStarted}
          compact={keyboardOpen}
          celebrate={outcome?.verdict === 'correct'}
        />
        <AnswerForm
          inputRef={input}
          compact={keyboardOpen}
          answerLang={question.answerLang}
          value={value}
          onChange={setValue}
          phase={outcome === null ? 'asking' : 'feedback'}
          pending={pending}
          tone={outcome === null ? null : toneOf(outcome)}
          shake={outcome !== null && outcome.verdict === 'wrong' && !outcome.revealed}
          onSubmit={submit}
          onReveal={giveUp}
          onNext={next}
        >
          {outcome !== null && <FeedbackPanel ref={panel} outcome={outcome} promptLang={question.promptLang} onNext={next} onAccept={overrule} accepting={accept.isPending} />}
        </AnswerForm>
      </div>
    );
  } else if (state !== undefined) {
    view =
      state.counts.total === 0 ? (
        <EmptyState
          title={S.train.noCardsTitle}
          body={S.train.noCardsBody}
          action={
            <Button variant="primary" onClick={() => navigate('/words?add=1')}>
              {S.train.addWords}
            </Button>
          }
        />
      ) : (
        <section className={styles.words}>
          <h2 className="caps">{S.modules.wordsTitle}</h2>
          <IdleView counts={state.counts} starting={start.isPending} onStart={begin} />
        </section>
      );
  } else if (training.isError) {
    view = <ErrorState error={training.error} busy={training.isFetching} onAction={() => void training.refetch()} />;
  } else {
    view = <TrainSkeleton />;
  }

  return (
    <div ref={root} className={cx('screen', styles.screen, keyboardOpen && styles.compact)}>
      <h1 className="vh">{S.tabs.train}</h1>
      {question === null && (
        <div className={styles.hubBar}>
          <SoundToggle />
        </div>
      )}
      {view}
      {/* the learning hub: the word training above, the modules below — both are shown only when no word session runs */}
      {question === null && hasModules() && <ModulesBlock />}
    </div>
  );
}
