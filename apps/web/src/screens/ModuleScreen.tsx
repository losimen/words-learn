// One module (`/modules/:topic`): the variant (режим) of a module that has them, the exercises (each opens its menu in a
// sheet), the weak forms with «Повторити слабкі», the module words and the reference table.
import {
  GRAMMAR_COPY,
  GRAMMAR_TOPIC_WEAK_MAX,
  type GrammarExercise,
  type GrammarExerciseKind,
  type GrammarRoundState,
  type GrammarStartRoundRequest,
  type GrammarTopicDetail,
} from '@words/core';
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { reportMutationError, useModuleStateQuery, useModuleTopicQuery, useSetModuleVariant, useStartModuleRound } from '../api/queries';
import { Button } from '../components/Button';
import { Segmented } from '../components/Segmented';
import { ConjugationTable } from '../components/modules/ConjugationTable';
import { ExerciseSheet } from '../components/modules/ExerciseSheet';
import { ModuleWords } from '../components/modules/ModuleWords';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { cx } from '../lib/cx';
import { S } from '../strings';
import styles from './ModuleScreen.module.css';

export function ModuleScreen({ topic }: { topic: string }) {
  const detail = useModuleTopicQuery(topic);
  const roundState = useModuleStateQuery();
  const start = useStartModuleRound();
  const setVariant = useSetModuleVariant(topic);
  const [, navigate] = useLocation();
  /** the exercise whose menu is open */
  const [menu, setMenu] = useState<GrammarExerciseKind | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const round = roundState.data;
  const openRound = round?.status === 'active' && round.topic === topic ? round : null;

  /** The round starts on the server, then the exercise screen (which resumes it) opens. An empty round stays here. */
  const open = (request: GrammarStartRoundRequest): void => {
    setNotice(null);
    start.mutate(request, {
      onSuccess: (state: GrammarRoundState) => {
        if (state.status === 'idle') {
          setNotice(request.mode === 'weak' ? GRAMMAR_COPY.noWeak : GRAMMAR_COPY.noMistakes);
          return;
        }
        setMenu(null);
        navigate(`/modules/${topic}/${request.exercise}`);
      },
      onError: reportMutationError,
    });
  };

  /** Continues the open round of the exercise: no request, the exercise screen shows it. */
  const resume = (kind: GrammarExerciseKind): void => {
    setMenu(null);
    navigate(`/modules/${topic}/${kind}`);
  };

  if (detail.isError && detail.data === undefined) {
    return (
      <div className="screen">
        <Link href="/" className={styles.back}>
          {S.modules.back}
        </Link>
        <ErrorState error={detail.error} busy={detail.isFetching} onAction={() => void detail.refetch()} />
      </div>
    );
  }
  if (detail.data === undefined) {
    return (
      <div className="screen" aria-hidden="true">
        <Skeleton width={96} height={14} className={styles.skeletonBack} />
        <Skeleton width="60%" height={28} />
        <Skeleton height={220} className={styles.skeletonTable} />
      </div>
    );
  }

  const data: GrammarTopicDetail = detail.data;
  const weak = data.weak.slice(0, GRAMMAR_TOPIC_WEAK_MAX);
  const starting = start.isPending ? start.variables : undefined;
  const menuExercise: GrammarExercise | undefined = data.exercises.find((exercise) => exercise.kind === menu);
  const menuActive = openRound !== null && openRound.exercise === menu ? openRound.progress : null;

  return (
    <div className="screen">
      <Link href="/" className={styles.back}>
        {S.modules.back}
      </Link>
      <header className={styles.heading}>
        <p className="caps">{GRAMMAR_COPY.moduleLabel(data.number)}</p>
        <h1 className="title">{data.title}</h1>
        <p className={styles.subtitle}>{data.subtitle}</p>
      </header>

      {data.variants.length > 0 && data.variant !== null && (
        <section className={styles.section}>
          <h2 className="caps">{S.modules.variantTitle}</h2>
          {/* an open round keeps its variant: the switch changes the next round only */}
          <Segmented
            id="variant"
            aria-label={S.modules.variantTitle}
            options={data.variants.map((v) => ({ value: v.id, label: `${v.emoji} ${v.label}` }))}
            value={setVariant.isPending ? (setVariant.variables ?? data.variant) : data.variant}
            onChange={(variant: string) => setVariant.mutate(variant)}
          />
          <p id={`variant-${data.variant}-panel`} role="tabpanel" aria-labelledby={`variant-${data.variant}`} className={styles.subtitle} lang="de">
            {data.variants.find((v) => v.id === data.variant)?.description}
          </p>
        </section>
      )}

      <section className={styles.section}>
        <h2 className="caps">{S.modules.exercisesTitle}</h2>
        <ul className={styles.exercises}>
          {data.exercises.map((exercise) => (
            <li key={exercise.kind}>
              <button
                type="button"
                className={styles.exercise}
                aria-haspopup="dialog"
                onClick={() => {
                  setNotice(null);
                  setMenu(exercise.kind);
                }}
              >
                <span className={styles.texts}>
                  <span className={cx('word', styles.exerciseTitle)}>{exercise.title}</span>
                  <span className={styles.exerciseDescription}>{exercise.description}</span>
                </span>
                <span className={styles.figure}>
                  {exercise.done ? GRAMMAR_COPY.exerciseDone : GRAMMAR_COPY.doneLine(exercise.answered, exercise.total)}
                </span>
                <span className={styles.chevron} aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <ModuleWords topic={data.id} counts={data.words} groupLabels={data.wordGroupLabels} />

      {weak.length > 0 && (
        <section className={styles.section}>
          <h2 className="caps">{S.modules.weakTitle}</h2>
          <ul className={styles.weak}>
            {weak.map((form) => (
              <li key={form.formKey} className={styles.weakRow}>
                <span className={cx('word', styles.weakForm)}>{form.label}</span>
                <span className={styles.weakWrong}>{GRAMMAR_COPY.wrongCount(form.wrong)}</span>
              </li>
            ))}
          </ul>
          <Button variant="primary" block busy={starting?.mode === 'weak'} disabled={start.isPending} onClick={() => open({ topic: data.id, exercise: data.weakExercise, mode: 'weak' })}>
            {S.modules.repeatWeak}
          </Button>
        </section>
      )}

      {data.reference !== null && (
        <section className={styles.section}>
          <h2 className="caps">{S.modules.referenceTitle}</h2>
          <ConjugationTable id="reference" pronouns={data.reference.pronouns} verbs={data.reference.verbs} />
        </section>
      )}

      {menuExercise !== undefined && (
        <ExerciseSheet
          exercise={menuExercise}
          active={menuActive}
          busy={start.isPending}
          notice={notice}
          onContinue={() => open({ topic: data.id, exercise: menuExercise.kind, mode: 'continue' })}
          onMistakes={() => open({ topic: data.id, exercise: menuExercise.kind, mode: 'mistakes' })}
          onResume={() => resume(menuExercise.kind)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
