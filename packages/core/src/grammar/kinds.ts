// The exercise kinds of the grammar modules: ONE list. The TS union (types.ts), the zod enum (api.ts), the web route
// whitelist and the bot callback codes derive from it, so a new kind is wired everywhere or does not compile.
import type { GrammarExerciseKind } from './types';

/** Every exercise kind, in the order they were introduced (modules 1–4, «Години», «Імператив», «Відмінки» and «Wo чи Wohin?»). */
export const GRAMMAR_EXERCISE_KINDS = [
  'sentences', 'context', 'table', 'forms', 'pictures',
  'clock-face', 'set-clock', 'register', 'timetable', 'dialogue',
  'scene', 'transform', 'three-forms', 'note', 'word-order',
  'contrast', 'place',
] as const;

/** Kinds whose «Чому» is shown after every answer, not only after a wrong one (bot and web read this). */
export const GRAMMAR_ALWAYS_WHY: ReadonlySet<GrammarExerciseKind> = new Set<GrammarExerciseKind>([
  'context', 'clock-face', 'register', 'timetable', 'dialogue', 'contrast', 'place',
]);

/** Kinds whose wrong cell is re-queued at the END of the round (a card is answered cell by cell). */
export const GRAMMAR_REQUEUE_AT_END: ReadonlySet<GrammarExerciseKind> = new Set<GrammarExerciseKind>(['table', 'three-forms', 'note', 'contrast']);

/** True for a string that names a known kind (the web route, a stored round). */
export function isGrammarExerciseKind(value: string): value is GrammarExerciseKind {
  return (GRAMMAR_EXERCISE_KINDS as readonly string[]).includes(value);
}
