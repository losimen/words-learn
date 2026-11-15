// Grammar tunables. Shared by the server and both surfaces.
import { TRAINING_IDLE_MS } from '../constants';

/** Items in one round of an exercise, except the table (one verb = 7 cells). A round takes the unseen items first. */
export const GRAMMAR_ROUND_SIZE = 20;
/** A wrong or revealed item comes back this many positions later (inclusive range). */
export const GRAMMAR_REQUEUE_MIN_GAP = 3;
export const GRAMMAR_REQUEUE_MAX_GAP = 5;
/** Max re-queues of one item within one round. */
export const GRAMMAR_MAX_REQUEUES = 2;
/** Weak form: looks at this many last attempts... */
export const GRAMMAR_WEAK_WINDOW = 10;
/** ...needs at least this many attempts in total... */
export const GRAMMAR_WEAK_MIN_ATTEMPTS = 2;
/** ...and at least 1/3 of the window wrong (or the last attempt wrong). */
export const GRAMMAR_WEAK_WRONG_SHARE = 1 / 3;
/** Weak forms listed in a round summary. */
export const GRAMMAR_SUMMARY_WEAK_MAX = 3;
/** Weak forms listed on a topic page. */
export const GRAMMAR_TOPIC_WEAK_MAX = 5;
/** A round that has not moved for this long ends by itself (same as word training). */
export const GRAMMAR_ROUND_IDLE_MS = TRAINING_IDLE_MS;
/** Module words in one add request, at most (a request of all the words of one module is 42 here). */
export const GRAMMAR_WORDS_REQUEST_MAX = 100;
