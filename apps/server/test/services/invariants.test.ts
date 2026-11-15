// Model-based test: long random sequences of service calls of two users on both surfaces, with a small model of what
// must be true after every call (6.4-6.7, 6.9, 8.6). Deterministic: the "randomness" is a seeded generator.
import {
  AddCardsResultSchema,
  AnswerResultSchema,
  CardPageSchema,
  MAX_LIST_LIMIT,
  RECENT_LIMIT,
  StatsSchema,
  StopResultSchema,
  TRAINING_IDLE_MS,
  TrainingStateSchema,
  UNDO_WINDOW_MS,
  isSentence,
} from '@words/core';
import type { AnswerOutcome, AnswerResult, CardDto, Direction, Mode, Surface, TrainingState } from '@words/core';
import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors';
import { createHarness, seedUser } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { DAY, HOUR, MINUTE, expectAppError, sessionRow } from './support';

const USERS = [7, 8] as const;
const SURFACES: readonly Surface[] = ['bot', 'web'];
const MODES: readonly Mode[] = ['random', 'foreign_to_native', 'native_to_foreign'];
const ZONES = ['Europe/Kyiv', 'America/Los_Angeles', 'Asia/Tokyo'];
const SEEDS = [1, 2, 3, 4, 5, 6];
const STEPS = 300;

/** Synonyms in both directions, words that are confused, umlauts, a sentence and a bracketed note. */
const POOL: ReadonlyArray<readonly [foreign: string, native: string]> = [
  ['der Hund', 'собака'],
  ['der Hund', 'пес'],
  ['das Hündchen', 'собака'],
  ['die Katze', 'кішка'],
  ['leben', 'жити'],
  ['lieben', 'любити'],
  ['können', 'могти'],
  ['kennen', 'знати'],
  ['schön', 'гарний'],
  ['schon', 'вже'],
  ['die Straße', 'вулиця'],
  ['das Mädchen', 'дівчина'],
  ['gehen', 'йти'],
  ['gehen', 'ходити'],
  ['das Haus', 'дім'],
  ['das Haus', 'будинок'],
  ['Ich bin müde.', 'Я втомився.'],
  ['eins', 'один'],
  ['zwei', 'два'],
  ['die Familie', 'родина'],
  ['die Stunde', 'година'],
  ['der Tisch (die Tische)', 'стіл'],
];
const BAD_LINES = ['nonsense', 'gut --- ', 'a --- b --- c', '?! --- ...'];
/** Answers that are close to the expected text: a slip, a missing article or umlaut - or another card of the pool. */
const NEAR: Readonly<Record<string, string>> = {
  lieben: 'leben',
  leben: 'lieben',
  kennen: 'koennen',
  können: 'kennen',
  schön: 'schon',
  schon: 'schoen',
  родина: 'година',
  година: 'родина',
  'der Hund': 'Hund',
  'die Katze': 'die Kazze',
  'das Mädchen': 'das Madchen',
  'die Straße': 'die Strasse',
  'das Hündchen': 'das Huendchen',
  'die Familie': 'der Familie',
  'Ich bin müde.': 'ich bin mude',
  вулиця: 'вулеця',
  будинок: 'будинак',
  дівчина: 'девчина',
  'Я втомився.': 'я втомилася',
};

/** mulberry32: a small deterministic generator, floats in [0, 1). */
function generator(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ModelCard {
  foreign: string;
  native: string;
  batchId: number;
}

interface Totals {
  answers: number;
  correct: number;
  almost: number;
  wrong: number;
}

/** What the test knows without asking the services. */
interface UserModel {
  cards: Map<number, ModelCard>;
  totals: Totals;
  /** The answer recorded last on that surface: what a repeated submission must get back. */
  answered: Partial<Record<Surface, { questionId: string; outcome: AnswerOutcome }>>;
}

interface ModelBatch {
  userId: number;
  batchId: number;
  createdAt: number;
  undone: boolean;
}

/** How often each path was taken: the scenarios must not pass by never getting anywhere. */
type Tally = Record<string, number>;

function runScenario(seed: number, steps: number): Tally {
  const h: Harness = createHarness();
  const s = h.services;
  const next = generator(seed);
  const int = (n: number): number => Math.floor(next() * n);
  const pick = <T>(list: readonly T[]): T => list[int(list.length)]!;
  const tally: Tally = {};
  const count = (name: string): void => {
    tally[name] = (tally[name] ?? 0) + 1;
  };

  const model = new Map<number, UserModel>();
  for (const id of USERS) {
    seedUser(h, id);
    model.set(id, { cards: new Map(), totals: { answers: 0, correct: 0, almost: 0, wrong: 0 }, answered: {} });
  }
  const of = (userId: number): UserModel => model.get(userId)!;
  const other = (userId: number): number => (userId === 7 ? 8 : 7);
  const batches: ModelBatch[] = [];

  /** Runs a call that may fail on purpose; anything but an AppError is a bug. */
  function attempt<T>(call: () => T): { ok: true; value: T } | { ok: false; error: AppError } {
    try {
      return { ok: true, value: call() };
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      return { ok: false, error };
    }
  }

  const expectedSide = (card: ModelCard, direction: Direction): string => (direction === 'foreign_to_native' ? card.native : card.foreign);
  const cardsOfBatch = (userId: number, batchId: number): number[] =>
    [...of(userId).cards.entries()].filter(([, card]) => card.batchId === batchId).map(([id]) => id);
  const isUndoable = (batch: ModelBatch, userId: number): boolean =>
    batch.userId === userId && !batch.undone && h.clock.now() <= batch.createdAt + UNDO_WINDOW_MS && cardsOfBatch(userId, batch.batchId).length > 0;

  /** A session row that the next training call still treats as a session. */
  function liveRow(userId: number, surface: Surface): Record<string, unknown> | undefined {
    const row = sessionRow(h, userId, surface);
    return row && h.clock.now() - Number(row.updated_at) <= TRAINING_IDLE_MS ? row : undefined;
  }

  /** `justAsked`: the question of `state` was picked by the call that returned it (not read back from the session). */
  function checkState(userId: number, surface: Surface, state: TrainingState, justAsked = false): void {
    TrainingStateSchema.parse(state);
    expect(state.counts.total).toBe([...of(userId).cards.values()].filter((c) => !isSentence(c.foreign)).length);
    if (state.status !== 'asking') {
      expect(sessionRow(h, userId, surface), 'an idle state leaves no session row').toBeUndefined();
      return;
    }
    const card = of(userId).cards.get(state.question.cardId);
    expect(card, 'the asked card is a card of that user').toBeDefined();
    expect(state.question.prompt).toBe(state.question.direction === 'foreign_to_native' ? card!.foreign : card!.native);
    expect(state.session.answered).toBe(state.session.correct + state.session.almost + state.session.wrong);
    expect(sessionRow(h, userId, surface)).toMatchObject({ question_id: state.question.id, card_id: state.question.cardId });
    if (state.question.practiceStarted) expect(state.question.tier).toBe('practice');
    if (justAsked) {
      expect(state.question.askedAt).toBe(h.clock.now());
      // The notice "everything is repeated" is never given while something is due or new.
      if (state.question.practiceStarted) expect(state.counts).toMatchObject({ due: 0, fresh: 0 });
      if (state.question.tier === 'new') expect(state.counts.fresh).toBeGreaterThan(0);
      if (state.question.tier === 'due') expect(state.counts.due).toBeGreaterThan(0);
    }
  }

  function recordAnswer(userId: number, surface: Surface, cardsBefore: number, result: AnswerResult): void {
    AnswerResultSchema.parse(result);
    const { outcome, state } = result;
    expect(result.replayed).toBe(false);
    const user = of(userId);
    user.totals.answers += 1;
    user.totals[outcome.verdict] += 1;
    user.answered[surface] = { questionId: outcome.questionId, outcome };
    count(`verdict ${outcome.verdict}`);

    const card = user.cards.get(outcome.cardId)!;
    const own = [...user.cards.values()];
    expect(outcome.expected).toBe(expectedSide(card, outcome.direction));
    expect(outcome.reason !== null).toBe(outcome.verdict === 'almost');
    if (outcome.revealed) expect(outcome).toMatchObject({ answer: null, verdict: 'wrong' });
    if (outcome.confusedWith !== null) {
      count('confused');
      expect(outcome.verdict).toBe('wrong');
      const { foreign, native } = outcome.confusedWith;
      expect(own.some((c) => c.foreign === foreign && c.native === native), 'the confused card is an own card').toBe(true);
    }
    if (outcome.verdict === 'wrong') expect(outcome.boxAfter).toBeLessThanOrEqual(outcome.boxBefore);
    else if (outcome.reason === 'article_missing') expect(outcome.boxAfter).toBe(Math.max(outcome.boxBefore - 1, 0));
    else expect(outcome.boxAfter).toBeGreaterThanOrEqual(outcome.boxBefore);
    if (outcome.alsoAccepted.length > 0) count('synonyms');
    for (const text of outcome.alsoAccepted) {
      expect(own.some((c) => expectedSide(c, outcome.direction) === text), 'synonyms are own cards').toBe(true);
    }

    // The asked card exists, so there is always a next question - and never the same card while another one exists.
    checkState(userId, surface, state, true);
    expect(state.status).toBe('asking');
    if (state.status === 'asking') {
      expect(state.question.id).not.toBe(outcome.questionId);
      if (cardsBefore >= 2) expect(state.question.cardId).not.toBe(outcome.cardId);
      if (state.question.practiceStarted) count('practice notice');
      count(`tier ${state.question.tier}`);
    }
  }

  /** Everything that must hold between two calls. `deep` also calls the methods that may repair or expire a session. */
  function checkInvariants(deep: boolean): void {
    expect(h.db.inTransaction).toBe(false);
    expect(h.db.pragma('foreign_key_check')).toEqual([]);

    for (const userId of USERS) {
      const user = of(userId);

      // The cards are exactly those of the model: nothing of the other user leaks in, nothing is lost.
      const listed: CardDto[] = [];
      for (let offset = 0; ; offset += MAX_LIST_LIMIT) {
        const page = CardPageSchema.parse(s.cards.list(userId, { offset, limit: MAX_LIST_LIMIT }));
        expect(page.total).toBe(user.cards.size);
        listed.push(...page.items);
        if (page.items.length < MAX_LIST_LIMIT) break;
      }
      expect(listed.map((c) => c.id)).toEqual([...user.cards.keys()].sort((a, b) => b - a));
      for (const card of listed) {
        const known = user.cards.get(card.id)!;
        expect(card).toMatchObject({ foreign: known.foreign, native: known.native });
      }

      const stats = StatsSchema.parse(s.stats.get(userId));
      expect(stats.totalCards).toBe(user.cards.size);
      expect(stats.stages.new + stats.stages.learning + stats.stages.learned).toBe(user.cards.size);
      expect(stats.allTime).toEqual(user.totals);
      expect(stats.accuracy).toBe(user.totals.answers === 0 ? null : Math.round((100 * user.totals.correct) / user.totals.answers));
      expect(stats.week[6]).toEqual(stats.today);
      if (stats.today.answers > 0) expect(stats.streakDays).toBeGreaterThan(0);
      const questionsPerCard = s.settings.get(userId).mode === 'random' ? 2 : 1;
      expect(stats.due + stats.fresh).toBeLessThanOrEqual(questionsPerCard * user.cards.size);

      // "The last add" is the newest batch of that user and nothing else.
      const newest = batches.filter((b) => b.userId === userId).at(-1);
      expect(s.cards.getLastAdd(userId)).toEqual(
        newest !== undefined && isUndoable(newest, userId)
          ? {
              batchId: newest.batchId,
              count: cardsOfBatch(userId, newest.batchId).length,
              createdAt: newest.createdAt,
              undoableUntil: newest.createdAt + UNDO_WINDOW_MS,
            }
          : null,
      );

      if (!deep) continue;
      for (const surface of SURFACES) {
        const before = sessionRow(h, userId, surface);
        const state = s.training.getState(userId, surface);
        checkState(userId, surface, state);
        // Both surfaces and the statistics count the same queue.
        expect(state.counts).toEqual({ total: [...user.cards.values()].filter((c) => !isSentence(c.foreign)).length, due: stats.due, fresh: stats.fresh });
        if (before && before.card_id === null && h.clock.now() - Number(before.updated_at) <= TRAINING_IDLE_MS) count('repair');
      }
    }

    const progress = h.db
      .prepare<[], { seen_count: number; correct_count: number; almost_count: number; wrong_count: number; owner: number | null }>(
        'SELECT p.seen_count, p.correct_count, p.almost_count, p.wrong_count, c.user_id AS owner FROM progress p LEFT JOIN cards c ON c.id = p.card_id',
      )
      .all();
    for (const row of progress) {
      expect(row.owner).not.toBeNull();
      expect(row.seen_count).toBe(row.correct_count + row.almost_count + row.wrong_count);
    }
    for (const day of h.db.prepare<[], Totals>('SELECT answers, correct, almost, wrong FROM daily_stats').all()) {
      expect(day.answers).toBeGreaterThan(0);
      expect(day.answers).toBe(day.correct + day.almost + day.wrong);
    }
    for (const session of h.db.prepare<[], { recent_card_ids: string }>('SELECT recent_card_ids FROM training_sessions').all()) {
      const recent = JSON.parse(session.recent_card_ids) as number[];
      expect(recent.length).toBeLessThanOrEqual(RECENT_LIMIT);
      expect(new Set(recent).size).toBe(recent.length);
    }
  }

  function add(userId: number): void {
    const lines = Array.from({ length: 1 + int(4) }, () => {
      if (next() < 0.15) return pick(BAD_LINES);
      const [foreign, native] = pick(POOL);
      return next() < 0.2 ? `${native} --- ${foreign}` : `${foreign} --- ${native}`;
    });
    const asPair = lines.length === 1 && next() < 0.5 && !BAD_LINES.includes(lines[0]!);
    const [left = '', right = ''] = lines[0]!.split(' --- ');
    const result = AddCardsResultSchema.parse(
      asPair ? s.cards.add(userId, { kind: 'pair', foreign: left, native: right }) : s.cards.add(userId, { kind: 'text', text: lines.join('\n') }),
    );
    expect(result.added.length + result.duplicates.length + result.errors.length).toBe(lines.length);
    expect(result.batchId !== null).toBe(result.added.length > 0);
    expect(result.undoableUntil).toBe(result.batchId === null ? null : h.clock.now() + UNDO_WINDOW_MS);
    for (const card of result.added) of(userId).cards.set(card.id, { foreign: card.foreign, native: card.native, batchId: result.batchId! });
    for (const duplicate of result.duplicates) expect(of(userId).cards.has(duplicate.existing.id), 'a duplicate is an own card').toBe(true);
    if (result.batchId !== null) batches.push({ userId, batchId: result.batchId, createdAt: h.clock.now(), undone: false });
    if (result.duplicates.length > 0) count('add duplicate');
    if (result.errors.length > 0) count('add error');
  }

  function remove(userId: number): void {
    const ids = [...of(userId).cards.keys()];
    if (ids.length === 0) return;
    // Now and then the very card a session is asking.
    const asked = SURFACES.map((surface) => sessionRow(h, userId, surface)?.card_id).filter((id): id is number => typeof id === 'number');
    const id = asked.length > 0 && next() < 0.3 ? pick(asked) : pick(ids);
    expect(s.cards.remove(userId, id)).toMatchObject({ id, foreign: of(userId).cards.get(id)!.foreign });
    of(userId).cards.delete(id);
    expectAppError(() => s.cards.get(userId, id), 'not_found');
  }

  function update(userId: number): void {
    const ids = [...of(userId).cards.keys()];
    if (ids.length === 0) return;
    const id = pick(ids);
    if (ids.length >= 2 && next() < 0.2) {
      // The texts of another own card in another punctuation: always an exact duplicate, and the error names that card.
      const twin = pick(ids.filter((candidate) => candidate !== id));
      const { foreign, native } = of(userId).cards.get(twin)!;
      const error = expectAppError(() => s.cards.update(userId, id, { foreign: `«${foreign}»`, native: `${native}!` }), 'duplicate');
      expect(error.details).toEqual({ existingId: twin });
      count('update duplicate');
      return;
    }
    const [foreign, native] = pick(POOL);
    const patch = next() < 0.5 ? { foreign } : { native };
    const result = attempt(() => s.cards.update(userId, id, patch));
    if (result.ok) {
      expect(result.value).toMatchObject(patch);
      of(userId).cards.set(id, { ...of(userId).cards.get(id)!, foreign: result.value.foreign, native: result.value.native });
      return;
    }
    count('update duplicate');
    expect(result.error.code).toBe('duplicate');
    const { existingId } = result.error.details as { existingId: number };
    expect(existingId).not.toBe(id);
    expect(of(userId).cards.has(existingId), 'the duplicate is an own card').toBe(true);
  }

  function undo(userId: number): void {
    if (batches.length === 0) return;
    // Mostly a recent batch (also one of the other user), sometimes any.
    const batch = next() < 0.8 ? pick(batches.slice(-4)) : pick(batches);
    const cards = cardsOfBatch(userId, batch.batchId);
    const undoable = isUndoable(batch, userId);
    const result = attempt(() => s.cards.undoAdd(userId, batch.batchId));
    expect(result.ok).toBe(undoable);
    if (result.ok) {
      count('undo done');
      expect(result.value).toEqual({ removed: cards.length });
      for (const id of cards) of(userId).cards.delete(id);
      batch.undone = true;
    } else {
      count('undo refused');
      expect(result.error.code).toBe('undo_unavailable');
    }
  }

  function start(userId: number, surface: Surface): void {
    const running = liveRow(userId, surface);
    const state = s.training.start(userId, surface);
    checkState(userId, surface, state, !running || running.card_id === null);
    expect(state.status).toBe(of(userId).cards.size > 0 ? 'asking' : 'idle');
    // An active session whose card still exists is resumed with the very same question.
    if (running && running.card_id !== null && state.status === 'asking') expect(state.question.id).toBe(running.question_id);
    if (running && running.card_id === null) count('repair');
    if (!running) of(userId).answered[surface] = undefined;
    if (!running && state.status === 'asking') expect(state.session).toMatchObject({ answered: 0, startedAt: h.clock.now() });
    expect(s.training.start(userId, surface)).toEqual(state);
  }

  function answer(userId: number, surface: Surface): void {
    // Most answers are given in a running session; the rest hits whatever is there (nothing, or an ended session).
    if (!liveRow(userId, surface) && sessionRow(h, userId, surface) === undefined && next() < 0.85) start(userId, surface);
    const row = liveRow(userId, surface);
    const expired = row === undefined && sessionRow(h, userId, surface) !== undefined;
    // the cards the training can ask: a sentence card is never asked
    const cardsBefore = [...of(userId).cards.values()].filter((c) => !isSentence(c.foreign)).length;
    const kind = next();

    const submit = (questionId: string, cardId: number | null, direction: Direction): AnswerResult => {
      if (kind < 0.12) return s.training.reveal(userId, surface, { questionId });
      const card = cardId === null ? undefined : of(userId).cards.get(cardId);
      const right = card ? expectedSide(card, direction) : 'x';
      if (kind < 0.55) {
        const result = s.training.answer(userId, surface, { questionId, answer: right });
        expect(result.outcome.verdict).toBe('correct');
        return result;
      }
      if (kind < 0.7) {
        const result = s.training.answer(userId, surface, { questionId, answer: 'qqqq' });
        expect(result.outcome.verdict).toBe('wrong');
        return result;
      }
      // Close to the right text, or the text of some other card: the verdict depends on the cards the user has.
      const text = kind < 0.9 ? (NEAR[right] ?? `${right}х`) : pick(POOL)[direction === 'foreign_to_native' ? 1 : 0];
      return s.training.answer(userId, surface, { questionId, answer: text });
    };

    if (!row) {
      const error = expectAppError(() => submit('q-none', null, 'foreign_to_native'), 'no_session');
      expect(error.details).toEqual({ expired });
      expect(sessionRow(h, userId, surface), 'an ended session is removed').toBeUndefined();
      of(userId).answered[surface] = undefined;
      count(expired ? 'answer expired' : 'answer without session');
      return;
    }
    const direction = row.direction as Direction;
    if (row.card_id === null) {
      // The asked card was deleted: nothing can be answered until the session is repaired.
      expectAppError(() => submit(String(row.question_id), null, direction), 'stale_question');
      count('answer stale');
      return;
    }
    recordAnswer(userId, surface, cardsBefore, submit(String(row.question_id), Number(row.card_id), direction));
  }

  function replay(userId: number, surface: Surface): void {
    const last = of(userId).answered[surface];
    if (!last) return;
    const row = liveRow(userId, surface);
    const totals = { ...of(userId).totals };
    const progress = h.db.prepare('SELECT * FROM progress ORDER BY card_id, direction').all();
    const result = attempt(() =>
      next() < 0.5
        ? s.training.answer(userId, surface, { questionId: last.questionId, answer: 'зовсім інше' })
        : s.training.reveal(userId, surface, { questionId: last.questionId }),
    );
    if (row && row.last_question_id === last.questionId) {
      count('replay done');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.replayed).toBe(true);
        expect(result.value.outcome).toEqual(last.outcome);
        checkState(userId, surface, result.value.state);
      }
    } else {
      count('replay refused');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe(row ? 'stale_question' : 'no_session');
      if (!row) of(userId).answered[surface] = undefined;
    }
    // Exactly once: a repeated submission never counts.
    expect(of(userId).totals).toEqual(totals);
    expect(s.stats.get(userId).allTime).toEqual(totals);
    expect(h.db.prepare('SELECT * FROM progress ORDER BY card_id, direction').all()).toEqual(progress);
  }

  function stop(userId: number, surface: Surface): void {
    const row = sessionRow(h, userId, surface);
    const result = StopResultSchema.parse(s.training.stop(userId, surface));
    expect(result.stopped).toBe(row !== undefined);
    // Whatever the age of the row: a session left for hours still gets its summary.
    expect(result.summary).toEqual(
      row ? { answered: row.answered, correct: row.correct, almost: row.almost, wrong: row.wrong, startedAt: row.started_at } : null,
    );
    expect(result.state.status).toBe('idle');
    expect(sessionRow(h, userId, surface)).toBeUndefined();
    of(userId).answered[surface] = undefined;
  }

  /** Ids of the other user behave exactly like ids that do not exist (8.6). */
  function foreignIds(userId: number, surface: Surface): void {
    const theirs = of(other(userId));
    const snapshot = JSON.stringify([...theirs.cards.entries()]);
    for (const id of [...theirs.cards.keys()].slice(0, 2)) {
      expectAppError(() => s.cards.get(userId, id), 'not_found');
      expectAppError(() => s.cards.update(userId, id, { native: 'чуже' }), 'not_found');
      expectAppError(() => s.cards.remove(userId, id), 'not_found');
    }
    for (const batch of batches.filter((b) => b.userId !== userId).slice(-2)) {
      expectAppError(() => s.cards.undoAdd(userId, batch.batchId), 'undo_unavailable');
    }
    const their = sessionRow(h, other(userId), surface);
    if (their && liveRow(userId, surface)) {
      expectAppError(() => s.training.answer(userId, surface, { questionId: String(their.question_id), answer: 'x' }), 'stale_question');
      expectAppError(() => s.training.reveal(userId, surface, { questionId: String(their.question_id) }), 'stale_question');
    }
    expect(JSON.stringify([...theirs.cards.entries()])).toBe(snapshot);
  }

  const actions: Array<[weight: number, name: string, run: (userId: number, surface: Surface) => void]> = [
    [7, 'add', add],
    [3, 'remove', remove],
    [3, 'update', update],
    [3, 'undo', undo],
    [2, 'mode', (userId) => expect(s.settings.setMode(userId, pick(MODES))).toEqual({ mode: s.settings.get(userId).mode })],
    [
      1,
      'zone',
      (userId) => {
        const timezone = pick(ZONES);
        expect(s.users.upsertFromTelegram({ id: userId, firstName: 'Тест', username: 'tester' }, { timezone }).timezone).toBe(timezone);
      },
    ],
    [4, 'start', start],
    [22, 'answer', answer],
    [4, 'replay', replay],
    [1, 'stop', stop],
    [2, 'foreign ids', foreignIds],
    // Mostly seconds; now and then long enough to end the undo window, a session, a review interval or a streak.
    [5, 'time', () => h.clock.advance(pick([1000, 1000, 1000, 1000, 30_000, 5 * MINUTE, 16 * MINUTE, HOUR, 4 * HOUR + 1, 20 * HOUR, 3 * DAY]))],
  ];
  const totalWeight = actions.reduce((sum, [weight]) => sum + weight, 0);

  for (let step = 0; step < steps; step++) {
    let r = next() * totalWeight;
    const [, name, run] = actions.find(([weight]) => (r -= weight) < 0) ?? actions[0]!;
    // The picks of the services draw from the same deterministic source.
    h.rng.push(next(), next());
    count(name);
    run(pick(USERS), pick(SURFACES));
    checkInvariants(next() < 0.5);
  }
  checkInvariants(true);
  h.close();
  return tally;
}

describe('invariants under random use', () => {
  const tallies = new Map<number, Tally>();
  const tallyOf = (seed: number): Tally => {
    const known = tallies.get(seed) ?? runScenario(seed, STEPS);
    tallies.set(seed, known);
    return known;
  };

  it.each(SEEDS)(`seed %i: ${STEPS} random calls of two users on both surfaces keep every invariant`, (seed) => {
    const tally = tallyOf(seed);
    expect(tally['verdict correct']).toBeGreaterThan(20);
    expect(tally['verdict wrong']).toBeGreaterThan(10);
  });

  it('the scenarios together took every interesting path', () => {
    const total: Tally = {};
    for (const seed of SEEDS) {
      for (const [name, n] of Object.entries(tallyOf(seed))) total[name] = (total[name] ?? 0) + n;
    }
    for (const path of [
      'add duplicate',
      'add error',
      'update duplicate',
      'undo done',
      'undo refused',
      'verdict correct',
      'verdict almost',
      'verdict wrong',
      'confused',
      'synonyms',
      'tier due',
      'tier new',
      'tier practice',
      'practice notice',
      'answer without session',
      'answer expired',
      'answer stale',
      'repair',
      'replay done',
      'replay refused',
    ]) {
      expect(total[path] ?? 0, path).toBeGreaterThan(0);
    }
  });
});
