// The menu of one exercise on the module page, in a sheet: «Продовжити» while a round of it is open, the continue round
// («Зробити вправу», or «Пройти ще раз» once every item was answered), and «Повторити помилки (N)» while N is above 0.
import { GRAMMAR_COPY, type GrammarExercise } from '@words/core';
import { Button } from '../Button';
import { Sheet } from '../Sheet';
import styles from './ExerciseSheet.module.css';

export interface ExerciseSheetProps {
  exercise: GrammarExercise;
  /** the open round of this exercise and its progress; null when there is none */
  active: { answered: number; total: number } | null;
  /** a round is being started */
  busy: boolean;
  /** why the last start gave no round (no mistakes any more); null when there is nothing to say */
  notice: string | null;
  onContinue(): void;
  onMistakes(): void;
  onResume(): void;
  onClose(): void;
}

export function ExerciseSheet({ exercise, active, busy, notice, onContinue, onMistakes, onResume, onClose }: ExerciseSheetProps) {
  return (
    <Sheet open title={exercise.title} onClose={onClose}>
      <p className={styles.progress}>
        {exercise.done ? GRAMMAR_COPY.exerciseDone : GRAMMAR_COPY.doneLine(exercise.answered, exercise.total)}
      </p>
      <div className={styles.actions}>
        {active !== null && (
          <Button variant="primary" block disabled={busy} onClick={onResume}>
            {GRAMMAR_COPY.resumeRound(active.answered, active.total)}
          </Button>
        )}
        <Button variant={active === null ? 'primary' : 'secondary'} block busy={busy} onClick={onContinue}>
          {exercise.done ? GRAMMAR_COPY.againExercise : GRAMMAR_COPY.continueExercise}
        </Button>
        {exercise.mistakes > 0 && (
          <Button block disabled={busy} onClick={onMistakes}>
            {GRAMMAR_COPY.mistakesRound(exercise.mistakes)}
          </Button>
        )}
      </div>
      {notice !== null && (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      )}
    </Sheet>
  );
}
