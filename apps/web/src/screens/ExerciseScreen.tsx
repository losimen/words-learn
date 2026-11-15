// One round of one exercise (`/modules/:topic/:exercise`). The server owns the round; this screen owns what is on
// screen: the item being answered and its verdict (held until «Далі»), the retype after a wrong answer, and the
// table's check. Opening the route without a round of this exercise starts one; a reload resumes the round.
import {
  GRAMMAR_EXERCISE_KINDS,
  sameGrammarRetype,
  type GrammarAnswerResult,
  type GrammarExerciseKind,
  type GrammarRoundMode,
  type GrammarRoundSummary,
  type RoundCounters,
} from '@words/core';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Redirect, useLocation } from 'wouter';
import {
  reportMutationError,
  useModuleAnswer,
  useModuleReveal,
  useModuleStateQuery,
  useModuleTopicQuery,
  useStartModuleRound,
  useStopModuleRound,
} from '../api/queries';
import { cx } from '../lib/cx';
import { FormRound, type FormPrompt } from '../components/modules/FormRound';
import { RoundSummary } from '../components/modules/RoundSummary';
import { TableRound, type TablePrompt } from '../components/modules/TableRound';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { haptic, hideTelegramKeyboard } from '../env/telegram';
import { useKeyboardOpen } from '../env/viewport';
import { playSound } from '../lib/sound';
import { S } from '../strings';
import styles from './ExerciseScreen.module.css';

const KINDS: readonly GrammarExerciseKind[] = GRAMMAR_EXERCISE_KINDS;

/**
 * «Постав годинник»: only digits and the separators stay, and a ':' follows two digits typed forward («14» → «14:»),
 * so the numeric keyboard is enough.
 */
function formatTime(next: string, previous: string): string {
  const kept = next.replace(/[^0-9:.]/gu, '');
  // only two digits that can open an hour (00..24) get the colon: «83» stays as typed, so «830» is 8:30
  return /^[0-2]\d$/u.test(kept) && Number(kept) <= 24 && previous.length === 1 ? `${kept}:` : kept;
}

export function ExerciseScreen({ topic, exercise }: { topic: string; exercise: string }) {
  const kind = KINDS.find((known) => known === exercise);
  if (kind === undefined) return <Redirect to={`/modules/${topic}`} replace />;
  return <Round topic={topic} kind={kind} />;
}

function Round({ topic, kind }: { topic: string; kind: GrammarExerciseKind }) {
  const detail = useModuleTopicQuery(topic);
  const roundState = useModuleStateQuery();
  const start = useStartModuleRound();
  const startRound = start.mutate;
  const answer = useModuleAnswer();
  const reveal = useModuleReveal();
  const stop = useStopModuleRound();
  const [, navigate] = useLocation();
  const keyboardOpen = useKeyboardOpen();

  const state = roundState.data;
  const active = state?.status === 'active' && state.topic === topic && state.exercise === kind ? state : null;
  const finished = state?.status === 'finished' && state.summary.topic === topic && state.summary.exercise === kind ? state.summary : null;
  const current = active?.current ?? null;
  const formCurrent = current !== null && current.exercise !== 'table' ? current : null;
  const tableCurrent = current !== null && current.exercise === 'table' ? current : null;

  /** The round's end as the screen shows it: the summary of the stop, or of the round that just finished. */
  const [summary, setSummary] = useState<GrammarRoundSummary | null>(null);

  // the item on screen while its answer is sent and while its verdict is shown (the next one is already in the cache)
  const [held, setHeld] = useState<FormPrompt | null>(null);
  const [outcome, setOutcome] = useState<GrammarAnswerResult | null>(null);
  const [value, setValue] = useState('');
  const [fieldId, setFieldId] = useState<string | null>(null);
  const [retyped, setRetyped] = useState(false);
  const [typing, setTyping] = useState(false);
  const [shaking, setShaking] = useState(false);
  /** the soft reject of the last answer («Напиши словами …»): no verdict, the field keeps the text */
  const [retryHint, setRetryHint] = useState<string | null>(null);
  // the table: the check on screen (the verdicts of every form), or null while the forms are being typed
  const [tableHeld, setTableHeld] = useState<{ prompt: TablePrompt; verdicts: Record<string, GrammarAnswerResult> } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const pending = answer.isPending ? 'answer' : reveal.isPending ? 'reveal' : stop.isPending ? 'stop' : null;
  const holding = held !== null || tableHeld !== null;

  // A new item of the round: the field starts empty. (Render-time update, as the word training does.)
  if (held === null && formCurrent !== null && formCurrent.itemId !== fieldId) {
    setFieldId(formCurrent.itemId);
    setValue('');
  }

  // Without a round of this exercise the screen starts one, once. A round that is finished stays on screen as its summary.
  const needsRound = roundState.isSuccess && active === null && finished === null && summary === null;
  const started = useRef(false);
  useEffect(() => {
    if (!needsRound || started.current) return;
    started.current = true;
    startRound({ topic, exercise: kind, mode: 'continue' });
  }, [needsRound, startRound, topic, kind]);

  // the verdict is scrolled into view, so the «Далі» button keeps some air above the keyboard
  useEffect(() => {
    if (outcome !== null) panelRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [outcome]);

  /** Lets go of the item: the screen shows whatever the server says is current. */
  const clearItem = (): void => {
    setHeld(null);
    setOutcome(null);
    setRetyped(false);
    setTyping(false);
    setShaking(false);
    setRetryHint(null);
    setValue('');
  };

  const next = useCallback((): void => {
    clearItem();
    inputRef.current?.focus({ preventScroll: true });
    // clearItem only sets state (stable setters): the callback can be stable too
  }, []);

  const verdict = (result: GrammarAnswerResult): void => {
    if (result.verdict === 'retry') {
      // not a verdict: the item stays asked, the text stays in the field, the hint says what to change
      setHeld(null);
      setRetryHint(result.why);
      haptic('warning');
      return;
    }
    setOutcome(result);
    setRetyped(false);
    setTyping(false);
    if (result.verdict === 'wrong') {
      // the field is emptied: the form is typed again, from memory
      setValue('');
      setShaking(true);
    }
    haptic(result.verdict === 'correct' ? 'success' : 'error');
    playSound(result.revealed ? 'reveal' : result.verdict === 'correct' ? 'success' : 'error');
  };

  const failed = (error: unknown): void => {
    setHeld(null);
    setOutcome(null);
    reportMutationError(error);
    void roundState.refetch();
  };

  const submit = (): void => {
    if (outcome !== null) {
      // the retype after a wrong answer is client-side only (the server has its verdict already): Enter moves on
      // once the form is right, and a wrong form shakes the field
      if (retyped) next();
      else {
        haptic('error');
        setShaking(false);
        window.requestAnimationFrame(() => setShaking(true));
      }
      return;
    }
    if (formCurrent === null || pending !== null) return;
    setHeld(formCurrent);
    answer.mutate({ itemId: formCurrent.itemId, answer: value }, { onSuccess: verdict, onError: failed });
  };

  const giveUp = (): void => {
    if (formCurrent === null || pending !== null || outcome !== null) return;
    setHeld(formCurrent);
    reveal.mutate({ itemId: formCurrent.itemId }, { onSuccess: verdict, onError: failed });
  };

  // While the form is retyped, the check is live: «Далі» waits for the right form, not for an Enter
  const onChange = (next: string): void => {
    const text = formCurrent?.exercise === 'set-clock' && outcome === null ? formatTime(next, value) : next;
    setValue(text);
    setRetryHint(null);
    if (outcome !== null) {
      setTyping(true);
      setRetyped(sameGrammarRetype(text, outcome.expected));
    }
  };

  /** «Збери наказ»: a tapped tile is appended to the field (with its space), the field keeps the focus. */
  const insert = (text: string): void => {
    if (outcome !== null || pending !== null) return;
    onChange(`${value}${text}`);
    inputRef.current?.focus({ preventScroll: true });
  };

  const checkTable = async (values: Record<string, string>): Promise<void> => {
    if (tableCurrent === null || tableHeld !== null) return;
    const snapshot = tableCurrent;
    const verdicts: Record<string, GrammarAnswerResult> = {};
    // The forms go in the order of the round: each answer is the head of the queue, and the next head comes back in
    // its state. A wrong form is re-queued by the server: it is asked again once the others are through.
    const sent = new Set<string>();
    let head: string | undefined = snapshot.itemId;
    try {
      while (head !== undefined && !sent.has(head)) {
        const typed = values[head];
        if (typed === undefined) break;
        sent.add(head);
        const result = await answer.mutateAsync({ itemId: head, answer: typed });
        verdicts[head] = result;
        head = result.state.status === 'active' && result.state.current.exercise === 'table' ? result.state.current.itemId : undefined;
      }
      setTableHeld({ prompt: snapshot, verdicts });
    } catch (error) {
      failed(error);
    }
  };

  const nextTable = (): void => setTableHeld(null);

  const finish = (): void => {
    if (pending !== null) return;
    stop.mutate(undefined, {
      onSuccess: (result) => {
        clearItem();
        setTableHeld(null);
        if (result.summary !== null) setSummary(result.summary);
        else navigate(`/modules/${topic}`);
      },
      onError: reportMutationError,
    });
  };

  const begin = (mode: GrammarRoundMode): void => {
    if (start.isPending) return;
    start.mutate(
      { topic, exercise: kind, mode },
      {
        onSuccess: () => {
          setSummary(null);
          clearItem();
          setTableHeld(null);
        },
        onError: reportMutationError,
      },
    );
  };

  const hideKeyboard = (): void => {
    (document.activeElement as HTMLElement | null)?.blur();
    hideTelegramKeyboard();
  };

  // an exercise the topic does not have (a table of a topic without a paradigm) goes back to the module
  if (detail.data !== undefined && !detail.data.exercises.some((item) => item.kind === kind)) {
    return <Redirect to={`/modules/${topic}`} replace />;
  }

  const shownSummary = summary ?? (!holding && finished !== null ? finished : null);
  const counters: RoundCounters | null = active?.progress ?? finished ?? null;
  const shownForm = held ?? formCurrent;
  const shownTable = tableHeld?.prompt ?? tableCurrent;
  const exercise = detail.data?.exercises.find((item) => item.kind === kind);
  const title = exercise?.title ?? S.modules.title;

  let body: ReactNode;
  if (shownSummary !== null) {
    body = (
      <RoundSummary
        summary={shownSummary}
        starting={start.isPending}
        onAgain={() => begin('continue')}
        onWeak={() => begin('weak')}
        onModule={() => navigate(`/modules/${topic}`)}
      />
    );
  } else if (detail.data !== undefined && detail.data.reference !== null && counters !== null && kind === 'table' && shownTable !== null) {
    body = (
      <TableRound
        prompt={shownTable}
        verdicts={tableHeld?.verdicts ?? null}
        counters={counters}
        checking={answer.isPending}
        stopping={stop.isPending}
        keyboardOpen={keyboardOpen}
        reference={detail.data.reference}
        onCheck={(values) => void checkTable(values)}
        onNext={nextTable}
        onStop={finish}
        onHideKeyboard={hideKeyboard}
      />
    );
  } else if (detail.data !== undefined && counters !== null && kind !== 'table' && shownForm !== null) {
    body = (
      <FormRound
        prompt={shownForm}
        caption={exercise?.title ?? ''}
        counters={counters}
        outcome={outcome}
        retryHint={retryHint}
        onInsert={insert}
        value={value}
        onChange={onChange}
        retyped={retyped}
        typing={typing}
        shaking={shaking}
        pending={pending}
        keyboardOpen={keyboardOpen}
        inputRef={inputRef}
        panelRef={panelRef}
        onSubmit={submit}
        onReveal={giveUp}
        onNext={next}
        onStop={finish}
        onHideKeyboard={hideKeyboard}
      />
    );
  } else if (roundState.isError || detail.isError) {
    body = (
      <ErrorState
        error={roundState.error ?? detail.error}
        busy={roundState.isFetching}
        onAction={() => {
          void detail.refetch();
          void roundState.refetch();
        }}
      />
    );
  } else if (start.isError) {
    body = <ErrorState message={S.modules.roundFailed} onAction={() => begin('continue')} />;
  } else {
    body = (
      <div aria-hidden="true" className={styles.skeleton}>
        <Skeleton height={44} />
        <Skeleton height={176} className={styles.skeletonCard} />
        <Skeleton height={48} />
      </div>
    );
  }

  return (
    <div className={cx('screen', styles.screen, keyboardOpen && styles.compact)}>
      <h1 className="vh">{title}</h1>
      {body}
    </div>
  );
}
