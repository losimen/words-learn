// TrainingService: one session per (user, surface); progress and statistics are shared between the surfaces.
import {
  ALSO_ACCEPTED_LIMIT,
  MAX_SYNONYMS,
  RECENT_LIMIT,
  TRAINING_IDLE_MS,
  applyReview,
  canOverrule,
  checkAnswer,
  cleanText,
  compareKey,
  dayKey,
  pickNext,
  searchKey,
} from '@words/core';
import type {
  AcceptResult,
  AnswerOutcome,
  AnswerResult,
  Direction,
  ProgressState,
  SessionCounters,
  StopResult,
  Surface,
  Tier,
  TrainingCounts,
  TrainingState,
  Verdict,
} from '@words/core';
import type { CardsService, ServiceDeps, TrainingService } from '../contracts';
import { AppError } from '../errors';
import type { NoSessionDetails } from '../errors';
import { askedOf, countsOf, trainableOf, foldedKeySql, recentOf, sidesOf, toProgressState, toQuestion, toSessionCounters } from './rows';
import type { AskedColumns, CardRow, LoadedItems, ProgressRow, SessionRow, SharedQueries, TrainingItem, UserRow } from './rows';

interface SessionKey {
  userId: number;
  surface: Surface;
}

/** The item chosen for the next question, before it has an id. */
interface Drawn {
  card: CardRow;
  direction: Direction;
  tier: Tier;
  practiceStarted: boolean;
}

/** The verdict part of an AnswerOutcome. */
type Graded = Pick<AnswerOutcome, 'verdict' | 'reason' | 'dictionaryForm' | 'transliterated' | 'articleMismatch' | 'umlautMissing' | 'confusedWith'>;

/** "Don't know": a wrong answer without a text. */
const REVEALED: Graded = {
  verdict: 'wrong',
  reason: null,
  dictionaryForm: null,
  transliterated: false,
  articleMismatch: false,
  umlautMissing: false,
  confusedWith: null,
};

/** What the answer of last_question_id replaced (training_sessions.last_review): accept() grades it again from here. */
interface LastReview {
  /** the progress row before the answer */
  prev: ProgressState | null;
  /** the daily_stats day the answer was counted on */
  day: string;
  verdict: Verdict;
}

/** The asked card as the confusion guard needs it. */
interface AskedCard {
  userId: number;
  cardId: number;
  promptKey: string;
}

/** Synonym cards show the same prompt in the same direction. */
function promptIdentity(item: TrainingItem): string {
  return `${item.direction}|${item.promptKey}`;
}

/** Accepted texts other than the canonical one: a different key, each key once, at most ALSO_ACCEPTED_LIMIT. */
function alsoAcceptedOf(accepted: readonly string[]): string[] {
  const seen = new Set([compareKey(accepted[0] ?? '')]);
  const texts: string[] = [];
  for (const text of accepted.slice(1)) {
    const key = compareKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    texts.push(text);
  }
  return texts.slice(0, ALSO_ACCEPTED_LIMIT);
}

export function createTrainingService(deps: ServiceDeps, queries: SharedQueries, cards: CardsService): TrainingService {
  const { db, clock } = deps;

  const selectSession = db.prepare<SessionKey, SessionRow>(
    'SELECT * FROM training_sessions WHERE user_id = @userId AND surface = @surface',
  );
  const deleteSession = db.prepare<SessionKey>('DELETE FROM training_sessions WHERE user_id = @userId AND surface = @surface');
  // Word training and a grammar round of one surface are exclusive: starting words ends the round (GrammarService).
  const deleteGrammarRound = db.prepare<SessionKey>('DELETE FROM grammar_rounds WHERE user_id = @userId AND surface = @surface');
  // A new session is written complete in one statement: there is never a row without a question.
  const insertSession = db.prepare<SessionKey & AskedColumns>(`
    INSERT INTO training_sessions (user_id, surface, question_id, card_id, direction, tier, practice_started, asked_at,
                                   recent_card_ids, answered, correct, almost, wrong, last_question_id, last_outcome,
                                   started_at, updated_at)
    VALUES (@userId, @surface, @questionId, @cardId, @direction, @tier, @practiceStarted, @askedAt,
            '[]', 0, 0, 0, 0, NULL, NULL, @askedAt, @askedAt)`);
  const updateQuestion = db.prepare<SessionKey & AskedColumns>(`
    UPDATE training_sessions
    SET question_id = @questionId, card_id = @cardId, direction = @direction, tier = @tier,
        practice_started = @practiceStarted, asked_at = @askedAt, updated_at = @askedAt
    WHERE user_id = @userId AND surface = @surface`);
  const recordAnswer = db.prepare<
    SessionKey & {
      correct: number;
      almost: number;
      wrong: number;
      recent: string;
      questionId: string;
      outcome: string;
      review: string | null;
    }
  >(`
    UPDATE training_sessions
    SET answered = answered + 1, correct = correct + @correct, almost = almost + @almost, wrong = wrong + @wrong,
        recent_card_ids = @recent, last_question_id = @questionId, last_outcome = @outcome, last_review = @review
    WHERE user_id = @userId AND surface = @surface`);
  type Regrade = { correct: number; almost: number; wrong: number };
  // accept(): the answer counted once more, now as correct; it can be accepted only once (last_review is cleared).
  const recordAccept = db.prepare<SessionKey & Regrade & { outcome: string }>(`
    UPDATE training_sessions
    SET correct = correct + @correct, almost = almost + @almost, wrong = wrong + @wrong,
        last_outcome = @outcome, last_review = NULL
    WHERE user_id = @userId AND surface = @surface`);

  // Expected sides of the user's other cards with the same prompt key, oldest first.
  const synonymSql = (promptColumn: string, expectedColumn: string): string => `
    SELECT c.${expectedColumn} AS text FROM cards c
    WHERE c.user_id = @userId AND c.${promptColumn} = @promptKey AND c.id <> @cardId
    ORDER BY c.id ASC LIMIT @limit`;
  type SynonymParams = { userId: number; promptKey: string; cardId: number; limit: number };
  const synonyms = {
    foreign_to_native: db.prepare<SynonymParams, { text: string }>(synonymSql('foreign_key', 'native_text')),
    native_to_foreign: db.prepare<SynonymParams, { text: string }>(synonymSql('native_key', 'foreign_text')),
  };

  // Confusion guard: a card of the user that is neither the asked one nor a synonym of it (its prompt key differs)
  // and whose expected side is exactly what was typed. German answers are compared in their ae/oe/ue/ss folding.
  const confusionSql = (promptColumn: string, expectedColumn: string, folded: boolean): string => `
    SELECT c.foreign_text, c.native_text FROM cards c
    WHERE c.user_id = @userId AND c.id <> @cardId AND c.${promptColumn} <> @promptKey
      AND ${folded ? foldedKeySql(`c.${expectedColumn}`) : `c.${expectedColumn}`} = @answerKey
    ORDER BY c.id ASC LIMIT 1`;
  type ConfusionParams = AskedCard & { answerKey: string };
  type ConfusedCard = { foreign_text: string; native_text: string };
  const confusion = {
    foreign_to_native: {
      plain: db.prepare<ConfusionParams, ConfusedCard>(confusionSql('foreign_key', 'native_key', false)),
      folded: db.prepare<ConfusionParams, ConfusedCard>(confusionSql('foreign_key', 'native_key', true)),
    },
    native_to_foreign: {
      plain: db.prepare<ConfusionParams, ConfusedCard>(confusionSql('native_key', 'foreign_key', false)),
      folded: db.prepare<ConfusionParams, ConfusedCard>(confusionSql('native_key', 'foreign_key', true)),
    },
  };

  type ProgressKey = { userId: number; cardId: number; direction: Direction };
  const selectProgress = db.prepare<ProgressKey, ProgressRow>(`
    SELECT p.box, p.due_at, p.seen_count, p.correct_count, p.almost_count, p.wrong_count, p.last_seen_at
    FROM progress p
    JOIN cards c ON c.id = p.card_id
    WHERE c.user_id = @userId AND p.card_id = @cardId AND p.direction = @direction`);
  const upsertProgress = db.prepare<ProgressKey & ProgressState>(`
    INSERT INTO progress (card_id, direction, box, due_at, seen_count, correct_count, almost_count, wrong_count, last_seen_at)
    SELECT c.id, @direction, @box, @dueAt, @seenCount, @correctCount, @almostCount, @wrongCount, @lastSeenAt
    FROM cards c
    WHERE c.id = @cardId AND c.user_id = @userId
    ON CONFLICT(card_id, direction) DO UPDATE SET
      box = excluded.box, due_at = excluded.due_at, seen_count = excluded.seen_count, correct_count = excluded.correct_count,
      almost_count = excluded.almost_count, wrong_count = excluded.wrong_count, last_seen_at = excluded.last_seen_at`);
  const upsertDay = db.prepare<{ userId: number; day: string; correct: number; almost: number; wrong: number }>(`
    INSERT INTO daily_stats (user_id, day, answers, correct, almost, wrong)
    VALUES (@userId, @day, 1, @correct, @almost, @wrong)
    ON CONFLICT(user_id, day) DO UPDATE SET
      answers = answers + 1, correct = correct + excluded.correct, almost = almost + excluded.almost, wrong = wrong + excluded.wrong`);
  const regradeDay = db.prepare<{ userId: number; day: string } & Regrade>(`
    UPDATE daily_stats SET correct = correct + @correct, almost = almost + @almost, wrong = wrong + @wrong
    WHERE user_id = @userId AND day = @day`);

  /**
   * The session row of that surface. A row idle for longer than TRAINING_IDLE_MS has ended by itself: it is removed
   * and from then on treated as absent (`expired` tells answer / reveal why there is no session).
   */
  function liveSession(key: SessionKey, now: number): { session: SessionRow | undefined; expired: boolean } {
    const session = selectSession.get(key);
    if (session && now - session.updated_at > TRAINING_IDLE_MS) {
      deleteSession.run(key);
      return { session: undefined, expired: true };
    }
    return { session, expired: false };
  }

  /**
   * Steps 1-3 of askNext: the counts of the whole mode and the item to ask next (null when the user has no cards).
   * `practiceStarted` is the notice "everything is repeated": the first practice pick while nothing is due and
   * nothing is new in the whole mode - not merely in the cool-down pool.
   */
  function draw(
    loaded: LoadedItems,
    recent: readonly number[],
    previousTier: Tier | null,
    now: number,
  ): { counts: TrainingCounts; drawn: Drawn | null } {
    const { cards, items } = loaded;
    const counts = countsOf(items, cards.length, now);
    // Synonym cool-down: an item is blocked while a recently asked card shows the same prompt in the same direction.
    const cooling = new Set(items.filter((item) => recent.includes(item.cardId)).map(promptIdentity));
    const open = items.filter((item) => !cooling.has(promptIdentity(item)));
    const pick = pickNext(open.length > 0 ? open : items, { now, rng: deps.rng, recentCardIds: recent });
    const card = pick === null ? undefined : cards.find((c) => c.id === pick.cardId);
    if (pick === null || card === undefined) return { counts, drawn: null };
    const practiceStarted = pick.tier === 'practice' && previousTier !== 'practice' && counts.due === 0 && counts.fresh === 0;
    return { counts, drawn: { card, direction: pick.direction, tier: pick.tier, practiceStarted } };
  }

  /** Gives the drawn item its question id. */
  function newQuestion(drawn: Drawn, now: number): AskedColumns {
    return {
      questionId: deps.randomId(),
      cardId: drawn.card.id,
      direction: drawn.direction,
      tier: drawn.tier,
      practiceStarted: drawn.practiceStarted ? 1 : 0,
      askedAt: now,
    };
  }

  /**
   * Asks the next question of an existing session (always an UPDATE of its row), or ends the session when the user
   * has no cards left. `recent` and `counters` are parameters because answer() has just changed them.
   */
  function askNext(
    key: SessionKey,
    user: UserRow,
    loaded: LoadedItems,
    recent: readonly number[],
    previousTier: Tier,
    counters: SessionCounters,
    now: number,
  ): TrainingState {
    const { counts, drawn } = draw(loaded, recent, previousTier, now);
    if (drawn === null) {
      deleteSession.run(key);
      return { status: 'idle', counts };
    }
    const columns = newQuestion(drawn, now);
    updateQuestion.run({ ...key, ...columns });
    return { status: 'asking', question: toQuestion(columns, drawn.card, user), session: counters, counts };
  }

  /** The state of an existing session; a session whose asked card was deleted is repaired with a fresh question. */
  function stateOf(key: SessionKey, session: SessionRow, user: UserRow, now: number): TrainingState {
    const loaded = trainableOf(queries.loadItems(user.id, user.mode));
    const counters = toSessionCounters(session);
    const card = session.card_id === null ? undefined : loaded.cards.find((c) => c.id === session.card_id);
    if (card === undefined) return askNext(key, user, loaded, recentOf(session), session.tier, counters, now);
    return {
      status: 'asking',
      question: toQuestion(askedOf(session, card), card, user),
      session: counters,
      counts: countsOf(loaded.items, loaded.cards.length, now),
    };
  }

  function idleState(user: UserRow, now: number): TrainingState {
    const { cards, items } = trainableOf(queries.loadItems(user.id, user.mode));
    return { status: 'idle', counts: countsOf(items, cards.length, now) };
  }

  /**
   * Steps 6-7 of answer(): the check of the core, then the confusion guard - a typo-level match that is exactly the
   * text of another card of the user (not the asked one, not a synonym of it) is not a slip of the finger but a
   * confusion of two words: `wrong`, and the feedback names that card.
   */
  function grade(typed: string, accepted: readonly string[], card: AskedCard, direction: Direction, answerLang: string): Graded {
    const check = checkAnswer({ answer: typed, accepted, lang: answerLang });
    const { verdict, reason, transliterated, articleMismatch, umlautMissing } = check;
    const dictionaryForm = check.dictionaryForm ?? null;
    const graded: Graded = { verdict, reason, dictionaryForm, transliterated, articleMismatch, umlautMissing, confusedWith: null };
    if (verdict !== 'almost' || reason !== 'typo') return graded;
    // German answers are compared in their ae/oe/ue/ss folding, so `koennen` is caught as `können`.
    const german = answerLang === 'de';
    const other = confusion[direction][german ? 'folded' : 'plain'].get({
      ...card,
      answerKey: german ? searchKey(typed) : compareKey(typed),
    });
    if (!other) return graded;
    return { ...graded, verdict: 'wrong', reason: null, confusedWith: { foreign: other.foreign_text, native: other.native_text } };
  }

  /** answer() and reveal(): `typed` null = "don't know", which counts as a wrong answer. */
  function submit(key: SessionKey, questionId: string, typed: string | null): AnswerResult {
    const now = clock.now();
    const { userId } = key;
    const result = db
      .transaction((): AnswerResult | NoSessionDetails => {
        const user = queries.requireUser(userId);
        const { session, expired } = liveSession(key, now);
        // Reported after the commit, so that the removal of an expired session row is kept.
        if (!session) return { expired };

        // Exactly once: the question answered last gets its recorded outcome back and nothing is written for it.
        if (questionId === session.last_question_id && session.last_outcome !== null) {
          const outcome = JSON.parse(session.last_outcome) as AnswerOutcome;
          return { outcome, state: stateOf(key, session, user, now), replayed: true };
        }
        const card = session.card_id === null ? undefined : queries.findCard(userId, session.card_id);
        if (questionId !== session.question_id || card === undefined) {
          throw new AppError('stale_question', 'this is not the current question');
        }

        const { direction } = session;
        const { prompt, expected, promptKey, answerLang } = sidesOf(card, direction, user);
        const others = synonyms[direction].all({ userId, promptKey, cardId: card.id, limit: MAX_SYNONYMS });
        const accepted = [expected, ...others.map((row) => row.text)];

        const asked: AskedCard = { userId, cardId: card.id, promptKey };
        const graded = typed === null ? REVEALED : grade(typed, accepted, asked, direction, answerLang);
        const { verdict } = graded;

        const progressKey = { userId, cardId: card.id, direction };
        const stored = selectProgress.get(progressKey);
        const prev = stored ? toProgressState(stored) : null;
        const next = applyReview(prev, verdict, now, graded.reason === 'article_missing');
        upsertProgress.run({ ...progressKey, ...next });

        const hit = { correct: verdict === 'correct' ? 1 : 0, almost: verdict === 'almost' ? 1 : 0, wrong: verdict === 'wrong' ? 1 : 0 };
        const day = dayKey(now, user.timezone);
        upsertDay.run({ userId, day, ...hit });
        // Only a typed answer that was not right can be accepted later.
        const review: LastReview | null = typed === null || verdict === 'correct' ? null : { prev, day, verdict };

        const outcome: AnswerOutcome = {
          questionId,
          cardId: card.id,
          direction,
          prompt,
          expected,
          answerLang,
          answer: typed === null ? null : cleanText(typed),
          revealed: typed === null,
          ...graded,
          alsoAccepted: alsoAcceptedOf(accepted),
          boxBefore: prev?.box ?? 0,
          boxAfter: next.box,
          accepted: false,
        };
        const recent = [card.id, ...recentOf(session).filter((id) => id !== card.id)].slice(0, RECENT_LIMIT);
        recordAnswer.run({
          ...key,
          ...hit,
          recent: JSON.stringify(recent),
          questionId,
          outcome: JSON.stringify(outcome),
          review: review === null ? null : JSON.stringify(review),
        });

        const counters: SessionCounters = {
          answered: session.answered + 1,
          correct: session.correct + hit.correct,
          almost: session.almost + hit.almost,
          wrong: session.wrong + hit.wrong,
          startedAt: session.started_at,
        };
        const state = askNext(key, user, trainableOf(queries.loadItems(userId, user.mode)), recent, session.tier, counters, now);
        return { outcome, state, replayed: false };
      })
      .immediate();

    if ('expired' in result) throw new AppError('no_session', 'there is no active training session', result satisfies NoSessionDetails);
    return result;
  }

  return {
    getState(userId, surface) {
      const now = clock.now();
      const key = { userId, surface };
      return db
        .transaction((): TrainingState => {
          const user = queries.requireUser(userId);
          const { session } = liveSession(key, now);
          return session ? stateOf(key, session, user, now) : idleState(user, now);
        })
        .immediate();
    },

    start(userId, surface) {
      const now = clock.now();
      const key = { userId, surface };
      return db
        .transaction((): TrainingState => {
          const user = queries.requireUser(userId);
          deleteGrammarRound.run(key);
          const { session } = liveSession(key, now);
          if (session) return stateOf(key, session, user, now);
          // The pick comes first, so that the row is inserted complete; without cards no row is created.
          const { counts, drawn } = draw(trainableOf(queries.loadItems(userId, user.mode)), [], null, now);
          if (drawn === null) return { status: 'idle', counts };
          const columns = newQuestion(drawn, now);
          insertSession.run({ ...key, ...columns });
          return {
            status: 'asking',
            question: toQuestion(columns, drawn.card, user),
            session: { answered: 0, correct: 0, almost: 0, wrong: 0, startedAt: now },
            counts,
          };
        })
        .immediate();
    },

    answer: (userId, surface, input) => submit({ userId, surface }, input.questionId, input.answer),

    reveal: (userId, surface, input) => submit({ userId, surface }, input.questionId, null),

    accept(userId, surface, input) {
      const now = clock.now();
      const key = { userId, surface };
      const result = db
        .transaction((): AcceptResult | NoSessionDetails => {
          const user = queries.requireUser(userId);
          const { session, expired } = liveSession(key, now);
          if (!session) return { expired };
          const stale = (why: string): AppError => new AppError('stale_question', why);
          if (input.questionId !== session.last_question_id || session.last_outcome === null) {
            throw stale('this is not the question answered last');
          }
          const recorded = JSON.parse(session.last_outcome) as AnswerOutcome;
          const card = queries.findCard(userId, recorded.cardId);
          if (card === undefined) throw stale('the card of that question was deleted');
          if (recorded.answer === null) throw stale('a revealed answer cannot be accepted');

          // The other card: the same prompt, the typed answer as its expected side. An identical card is reused.
          const pair =
            recorded.direction === 'foreign_to_native'
              ? { foreign: card.foreign_text, native: recorded.answer }
              : { foreign: recorded.answer, native: card.native_text };
          const accepted = recorded.accepted === true;
          if (!accepted && (!canOverrule(recorded) || session.last_review === null)) throw stale('that answer cannot be overruled');
          const added = cards.add(userId, { kind: 'pair', ...pair });
          const alternative = added.added[0] ?? added.duplicates[0]?.existing;
          if (alternative === undefined) {
            throw new AppError('validation', `the alternative translation cannot be added: ${added.errors[0]?.error ?? 'unknown'}`);
          }
          if (accepted) return { outcome: recorded, card: alternative, state: stateOf(key, session, user, now), replayed: true };

          const review = JSON.parse(session.last_review!) as LastReview;
          const progressKey = { userId, cardId: card.id, direction: recorded.direction };
          const next = applyReview(review.prev, 'correct', now);
          upsertProgress.run({ ...progressKey, ...next });
          const regrade: Regrade = { correct: 1, almost: review.verdict === 'almost' ? -1 : 0, wrong: review.verdict === 'wrong' ? -1 : 0 };
          regradeDay.run({ userId, day: review.day, ...regrade });

          const outcome: AnswerOutcome = {
            ...recorded,
            verdict: 'correct',
            reason: null,
            dictionaryForm: null,
            transliterated: false,
            articleMismatch: false,
            umlautMissing: false,
            confusedWith: null,
            boxAfter: next.box,
            accepted: true,
          };
          recordAccept.run({ ...key, ...regrade, outcome: JSON.stringify(outcome) });
          const updated = selectSession.get(key)!;
          return { outcome, card: alternative, state: stateOf(key, updated, user, now), replayed: false };
        })
        .immediate();

      if ('expired' in result) throw new AppError('no_session', 'there is no active training session', result satisfies NoSessionDetails);
      return result;
    },

    stop(userId, surface) {
      const now = clock.now();
      const key = { userId, surface };
      return db
        .transaction((): StopResult => {
          const user = queries.requireUser(userId);
          // The age of the row does not matter here: a session left for hours still gets its summary.
          const session = selectSession.get(key);
          if (session) deleteSession.run(key);
          const state = idleState(user, now);
          return session ? { stopped: true, summary: toSessionCounters(session), state } : { stopped: false, summary: null, state };
        })
        .immediate();
    },
  };
}
