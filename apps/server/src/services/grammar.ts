// GrammarService: the grammar modules. One round per (user, surface); the first attempt of every item is written to
// grammar_attempts AND daily_stats, so the streak and «Сьогодні» count grammar too (decisions, question 1).
// Rules come from @words/core (grammar/*): this file stores rounds, maps them to the API DTOs and checks the scope.
import {
  CLOCK_TIMETABLES,
  GRAMMAR_ROUND_IDLE_MS,
  GRAMMAR_SUMMARY_WEAK_MAX,
  GRAMMAR_TOPIC_WEAK_MAX,
  GRAMMAR_TOPICS,
  applyRoundAnswer,
  answerDetailOf,
  buildRound,
  checkItem,
  compareKey,
  computeWeakForms,
  dayKey,
  digitalOf,
  formTranslationOf,
  getGrammarItem,
  getGrammarTopic,
  grammarOtherFormHint,
  IMPERATIVE_NOTES,
  isRoundFinished,
  itemHistory,
  itemsOfVariant,
  listGrammarItems,
  noteParts,
  parseFormKey,
  pronounLabel,
  roundCounters,
  roundWrongFormKeys,
} from '@words/core';
import type {
  ContrastItem,
  FormAttempt,
  FormRef,
  GrammarRoundMode,
  WeakFormDto,
  GrammarAnswerResult,
  GrammarTopicDetail,
  GrammarExerciseKind,
  GrammarItem,
  GrammarPrompt,
  GrammarRound,
  GrammarRoundState,
  GrammarRoundSummary,
  GrammarStopResult,
  GrammarTopic,
  ModuleWord,
  ModuleWordCounts,
  ModuleWordDto,
  ModuleWordStatus,
  Mode,
  Surface,
  WeakForm,
} from '@words/core';
import type { CardsService, GrammarService, ServiceDeps } from '../contracts';
import { AppError } from '../errors';
import type { NoSessionDetails } from '../errors';
import { toCardDto } from './rows';
import type { CardRow, SharedQueries } from './rows';

interface RoundKey {
  userId: number;
  surface: Surface;
}

interface RoundRow {
  user_id: number;
  surface: Surface;
  topic: string;
  exercise: GrammarExerciseKind;
  /** 1 for a 'weak' round (the column predates the modes) */
  weak_only: number;
  state_json: string;
  started_at: number;
  updated_at: number;
}

interface AttemptRow {
  item_id: string;
  form_key: string;
  verdict: 'correct' | 'wrong';
  asked_at: number;
}

/** Every item of every topic by id (ids are unique across topics). */
const ITEMS: ReadonlyMap<string, GrammarItem> = new Map(GRAMMAR_TOPICS.flatMap((t) => t.items.map((i) => [i.id, i] as const)));

const IDLE: GrammarRoundState = { status: 'idle' };

/** The status of each module word the user has a card for: 'added' (new or learning) or 'learned'. Absent = 'available'. */
type WordStatuses = ReadonlyMap<string, Exclude<ModuleWordStatus, 'available'>>;

/**
 * The status of every word of the topic, from the cards of the user (read-only). A word has a card when a card is linked
 * to it (module_word_id) or when the user has a card with its texts, so a typed card of the same words counts as added.
 */
function statusesOf(cards: readonly CardRow[], mode: Mode, topic: GrammarTopic): WordStatuses {
  const byLink = new Map(cards.flatMap((card) => (card.module_word_id === null ? [] : [[card.module_word_id, card] as const])));
  const byText = new Map(cards.map((card) => [`${card.foreign_key}|${card.native_key}`, card] as const));
  const statuses = new Map<string, Exclude<ModuleWordStatus, 'available'>>();
  for (const word of topic.words) {
    const card = byLink.get(word.id) ?? byText.get(`${compareKey(word.de)}|${compareKey(word.uk)}`);
    if (card) statuses.set(word.id, toCardDto(card, mode).stage === 'learned' ? 'learned' : 'added');
  }
  return statuses;
}

function wordListOf(topic: GrammarTopic, statuses: WordStatuses): ModuleWordDto[] {
  return topic.words.map((word) => ({
    id: word.id,
    de: word.de,
    uk: word.uk,
    group: word.group,
    note: word.note,
    status: statuses.get(word.id) ?? 'available',
  }));
}

function wordCountsOf(topic: GrammarTopic, statuses: WordStatuses): ModuleWordCounts {
  let added = 0;
  let learned = 0;
  for (const word of topic.words) {
    const status = statuses.get(word.id);
    if (status !== undefined) added += 1;
    if (status === 'learned') learned += 1;
  }
  return { total: topic.words.length, added, learned };
}

/**
 * A form as the API names it (topic.describeForm): «dürfen · ihr»; a word of a topic without a paradigm has no pronoun:
 * «glücklich»; a clock pattern: «halb · пів на наступну».
 */
function formRefOf(verb: string, p: number, topic: GrammarTopic): FormRef {
  const { pronoun, label } = topic.describeForm(verb, p);
  return { formKey: `${verb}:${p}`, verb, p, pronoun, label };
}

function weakDtoOf(weak: WeakForm, topic: GrammarTopic): WeakFormDto {
  return {
    ...formRefOf(weak.verb, weak.p, topic),
    form: topic.describeForm(weak.verb, weak.p).form,
    attempts: weak.attempts,
    wrong: weak.wrong,
    lastWrong: weak.lastWrong,
  };
}

function ukOf(verb: string, topic: GrammarTopic): string {
  return topic.verbs.find((v) => v.inf === verb)?.uk ?? '';
}

/**
 * The state of a cell of a card (three-forms, note) in a round: 'current' (the head of the queue), 'pending' (still to
 * answer in the round), 'done' (answered in the round and not re-queued, or not part of the round at all).
 */
function cellStateOf(itemId: string, round: GrammarRound): 'done' | 'current' | 'pending' {
  if (round.queue[0] === itemId) return 'current';
  return round.queue.includes(itemId) ? 'pending' : 'done';
}

const otherVariant = (variant: 'informal' | 'official'): 'informal' | 'official' => (variant === 'informal' ? 'official' : 'informal');

/** The prompt of the current item: everything the UI shows, never the expected answer. */
function promptOf(item: GrammarItem, round: GrammarRound, topic: GrammarTopic): GrammarPrompt {
  switch (item.exercise) {
    case 'clock-face':
      return {
        exercise: 'clock-face', itemId: item.id, h: item.h, m: item.m, dayPart: item.dayPart, variant: item.variant,
        hint: digitalOf(item.h, item.m), answerLang: 'de',
      };
    case 'set-clock':
      return { exercise: 'set-clock', itemId: item.id, de: item.de, dayPart: item.dayPart, variant: item.variant, answerLang: 'time' };
    case 'register':
      return {
        exercise: 'register', itemId: item.id, given: item.given, givenVariant: otherVariant(item.variant), dayPart: item.dayPart,
        variant: item.variant, hint: digitalOf(item.h, item.m), answerLang: 'de',
      };
    case 'timetable': {
      const doc = CLOCK_TIMETABLES[item.doc];
      if (doc === undefined) throw new Error(`timetable item ${item.id} points at an unknown document`);
      return {
        exercise: 'timetable', itemId: item.id,
        doc: { kind: doc.kind, title: doc.title, columns: [...doc.columns], rows: doc.rows.map((row) => [...row]) },
        question: item.question, gap: item.gap, variant: item.variant, answerLang: 'de',
      };
    }
    case 'dialogue':
      return {
        exercise: 'dialogue', itemId: item.id, lines: item.lines.map((line) => ({ who: line.who, de: line.de })),
        question: item.question, variant: item.variant, answerLang: 'de',
      };
    case 'scene':
      return {
        exercise: 'scene', itemId: item.id, addressee: item.addressee, label: item.label, emoji: item.emoji, uk: item.uk, svg: item.svg,
        alt: item.alt, hint: `${item.verb} · ${pronounLabel(item.p, topic.pronounLabels)}`, answerLang: 'de',
      };
    case 'transform':
      return {
        exercise: 'transform', itemId: item.id, statement: item.statement, particle: item.particle, ask: item.ask ?? null, uk: item.uk ?? null,
        answerLang: 'de',
      };
    case 'three-forms': {
      // The three cells of the card (du, ihr, Sie): a done one shows its answer, the others wait.
      const cells = topic.items
        .filter((cell) => cell.exercise === 'three-forms' && cell.group === item.group)
        .sort((a, b) => a.p - b.p)
        .map((cell) => {
          const done = cellStateOf(cell.id, round) === 'done';
          return { itemId: cell.id, pronoun: pronounLabel(cell.p, topic.pronounLabels), done, answer: done ? cell.answer : null };
        });
      return {
        exercise: 'three-forms', itemId: item.id, verb: item.verb, uk: item.uk, cue: item.cue,
        // the imperative's cells are persons (du, ihr, Sie); a topic without a paradigm has other cells (Komparativ …)
        pronoun: pronounLabel(item.p, topic.pronounLabels), cells, persons: topic.paradigm, answerLang: 'de',
      };
    }
    case 'note': {
      const note = IMPERATIVE_NOTES[item.note];
      if (note === undefined) throw new Error(`note item ${item.id} points at an unknown note`);
      const parts = noteParts(item.note).map((part) => {
        if (part.kind === 'text') return part;
        const state = cellStateOf(part.itemId, round);
        return { kind: 'gap' as const, itemId: part.itemId, infinitive: part.infinitive, state, text: state === 'done' ? part.expected : null };
      });
      return { exercise: 'note', itemId: item.id, greeting: note.greeting, signature: note.signature, parts, answerLang: 'de' };
    }
    case 'word-order':
      return { exercise: 'word-order', itemId: item.id, tiles: [...item.tiles], uk: item.uk, answerLang: 'de' };
    case 'contrast': {
      // every line of the card, in content order: an answered line shows its answer and its question
      const lines = topic.items
        .filter((cell): cell is ContrastItem => cell.exercise === 'contrast' && cell.group === item.group)
        .map((cell) => {
          const state = cellStateOf(cell.id, round);
          const done = state === 'done';
          return { itemId: cell.id, de: cell.de, state, answer: done ? cell.answer : null, label: done ? cell.label : null };
        });
      return { exercise: 'contrast', itemId: item.id, cue: item.cue, uk: item.uk, lines, answerLang: 'de' };
    }
    case 'place':
      return { exercise: 'place', itemId: item.id, svg: item.svg, alt: item.alt, de: item.de, noun: item.noun, uk: item.uk, answerLang: 'de' };
    case 'sentences':
      // The infinitive is the verb to conjugate; in a topic without a paradigm it would be the answer itself, so it is not sent.
      return {
        exercise: 'sentences', itemId: item.id, de: item.de, infinitive: topic.paradigm ? item.verb : null, uk: item.uk, hint: item.hint, answerLang: 'de',
      };
    case 'context':
      return { exercise: 'context', itemId: item.id, uk: item.uk, de: item.de, answerLang: 'de' };
    case 'forms':
      return { exercise: 'forms', itemId: item.id, pronoun: pronounLabel(item.p, topic.pronounLabels), verb: item.verb, answerLang: 'de' };
    case 'pictures':
      return { exercise: 'pictures', itemId: item.id, svg: item.svg, alt: item.alt, emoji: item.emoji, uk: item.uk, answerLang: 'de' };
    case 'table': {
      // The cells of the verb in this round, in pronoun order: answered ones stay visible as done.
      const ids = new Set([...Object.keys(round.firstResults), ...round.queue]);
      const cells = [...ids]
        .map((id) => ITEMS.get(id))
        .filter((cell): cell is GrammarItem => cell !== undefined && cell.exercise === 'table' && cell.verb === item.verb)
        .sort((a, b) => a.p - b.p)
        .map((cell) => ({ itemId: cell.id, pronoun: pronounLabel(cell.p, topic.pronounLabels), done: cell.id in round.firstResults }));
      return {
        exercise: 'table',
        itemId: item.id,
        verb: item.verb,
        uk: ukOf(item.verb, topic),
        pronouns: [...topic.pronounLabels],
        cells,
        pronoun: pronounLabel(item.p, topic.pronounLabels),
        answerLang: 'de',
      };
    }
  }
}

/** The summary of a finished or stopped round: the counters of its first attempts and up to three weak forms. */
function summaryOf(round: GrammarRound, topic: GrammarTopic): GrammarRoundSummary {
  const counters = roundCounters(round);
  const weak = roundWrongFormKeys(round, ITEMS)
    .slice(0, GRAMMAR_SUMMARY_WEAK_MAX)
    .map((key) => {
      const { verb, p } = parseFormKey(key);
      return formRefOf(verb, p, topic);
    });
  return {
    topic: round.topic,
    exercise: round.exercise,
    total: counters.total,
    answered: counters.answered,
    correct: counters.correct,
    wrong: counters.wrong,
    weak,
  };
}

/** The state DTO of a stored round: active with its current prompt, or finished with its summary. */
function stateOf(round: GrammarRound, topic: GrammarTopic): GrammarRoundState {
  if (isRoundFinished(round)) return { status: 'finished', summary: summaryOf(round, topic) };
  const item = getGrammarItem(round.queue[0]!);
  if (item === null) throw new Error(`round points at an unknown item ${round.queue[0]}`);
  return {
    status: 'active',
    topic: round.topic,
    exercise: round.exercise,
    mode: round.mode,
    variant: round.variant ?? null,
    progress: roundCounters(round),
    current: promptOf(item, round, topic),
  };
}

export function createGrammarService(deps: ServiceDeps, queries: SharedQueries, cards: CardsService): GrammarService {
  const { db, clock, rng } = deps;

  const selectRound = db.prepare<RoundKey, RoundRow>('SELECT * FROM grammar_rounds WHERE user_id = @userId AND surface = @surface');
  const upsertRound = db.prepare<
    RoundKey & { topic: string; exercise: string; weak: number; state: string; now: number }
  >(`
    INSERT INTO grammar_rounds (user_id, surface, topic, exercise, weak_only, state_json, started_at, updated_at)
    VALUES (@userId, @surface, @topic, @exercise, @weak, @state, @now, @now)
    ON CONFLICT(user_id, surface) DO UPDATE SET
      topic = excluded.topic, exercise = excluded.exercise, weak_only = excluded.weak_only,
      state_json = excluded.state_json, started_at = excluded.started_at, updated_at = excluded.updated_at`);
  const saveRound = db.prepare<RoundKey & { state: string; now: number }>(`
    UPDATE grammar_rounds SET state_json = @state, updated_at = @now WHERE user_id = @userId AND surface = @surface`);
  const deleteRound = db.prepare<RoundKey>('DELETE FROM grammar_rounds WHERE user_id = @userId AND surface = @surface');
  // The word training session of the surface ends when a grammar round starts (exclusive per surface).
  const deleteSession = db.prepare<RoundKey>('DELETE FROM training_sessions WHERE user_id = @userId AND surface = @surface');

  const insertAttempt = db.prepare<{
    userId: number;
    surface: Surface;
    topic: string;
    exercise: string;
    itemId: string;
    formKey: string;
    verdict: string;
    revealed: number;
    askedAt: number;
  }>(`
    INSERT INTO grammar_attempts (user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at)
    VALUES (@userId, @surface, @topic, @exercise, @itemId, @formKey, @verdict, @revealed, @askedAt)`);
  const upsertDay = db.prepare<{ userId: number; day: string; correct: number; wrong: number }>(`
    INSERT INTO daily_stats (user_id, day, answers, correct, almost, wrong)
    VALUES (@userId, @day, 1, @correct, 0, @wrong)
    ON CONFLICT(user_id, day) DO UPDATE SET
      answers = answers + 1, correct = correct + excluded.correct, wrong = wrong + excluded.wrong`);
  const attemptsOfTopic = db.prepare<{ userId: number; topic: string }, AttemptRow>(`
    SELECT item_id, form_key, verdict, asked_at FROM grammar_attempts
    WHERE user_id = @userId AND topic = @topic ORDER BY asked_at, id`);
  const answeredItemsOfTopic = db.prepare<{ userId: number; topic: string }, { item_id: string }>(`
    SELECT DISTINCT item_id FROM grammar_attempts WHERE user_id = @userId AND topic = @topic`);
  const tableItemsOfTopic = db.prepare<{ userId: number; topic: string }, { item_id: string }>(`
    SELECT item_id FROM grammar_attempts
    WHERE user_id = @userId AND topic = @topic AND exercise = 'table' ORDER BY asked_at, id`);
  const selectVariant = db.prepare<{ userId: number; topic: string }, { variant: string }>(
    'SELECT variant FROM grammar_settings WHERE user_id = @userId AND topic = @topic',
  );
  const upsertVariant = db.prepare<{ userId: number; topic: string; variant: string; now: number }>(`
    INSERT INTO grammar_settings (user_id, topic, variant, updated_at) VALUES (@userId, @topic, @variant, @now)
    ON CONFLICT(user_id, topic) DO UPDATE SET variant = excluded.variant, updated_at = excluded.updated_at`);

  /** The user's variant of the topic: the stored one while the topic still has it, else the first; null without variants. */
  function variantOf(userId: number, topic: GrammarTopic): string | null {
    const first = topic.variants[0];
    if (first === undefined) return null;
    const stored = selectVariant.get({ userId, topic: topic.id })?.variant;
    return topic.variants.some((v) => v.id === stored) ? stored! : first.id;
  }

  /** The weak forms a variant shows: those whose form key occurs among the variant's items. */
  function weakOfVariant(weak: readonly WeakForm[], topic: GrammarTopic, variant: string | null): WeakForm[] {
    if (variant === null) return [...weak];
    const keys = new Set(itemsOfVariant(topic, variant).map((item) => item.formKey));
    return weak.filter((w) => keys.has(w.formKey));
  }

  /** The topic page in the user's variant. Reads only: callers own the transaction (setVariant). */
  function detailOf(userId: number, topic: GrammarTopic): GrammarTopicDetail {
    const user = queries.requireUser(userId);
    const variant = variantOf(userId, topic);
    const { weak, answered, history } = progressOf(userId, topic);
    return {
      id: topic.id,
      number: topic.number,
      title: topic.title,
      subtitle: topic.subtitle,
      exercises: topic.exercises.map((exercise) => {
        const items = listGrammarItems(topic, exercise.kind, variant);
        const answeredCount = items.filter((item) => answered.has(item.id)).length;
        return {
          kind: exercise.kind,
          title: exercise.title,
          description: exercise.description,
          emoji: exercise.emoji ?? null,
          total: items.length,
          answered: answeredCount,
          done: items.length > 0 && answeredCount === items.length,
          mistakes: items.filter((item) => history.wrongItemIds.has(item.id)).length,
        };
      }),
      // Only a topic with the 7-person paradigm has the reference table.
      reference: topic.reference
        ? { pronouns: [...topic.pronounLabels], verbs: topic.verbs.map((v) => ({ verb: v.inf, uk: v.uk, forms: [...v.forms] })) }
        : null,
      weakExercise: topic.weakExercise,
      weak: weakOfVariant(weak, topic, variant).map((w) => weakDtoOf(w, topic)),
      words: wordCountsOf(topic, statusesOf(queries.loadItems(userId, user.mode).cards, user.mode, topic)),
      wordGroupLabels: { ...topic.wordGroupLabels },
      variants: topic.variants.map((v) => ({ id: v.id, label: v.label, emoji: v.emoji, description: v.description })),
      variant,
    };
  }

  /** The row of the surface; an ended round (idle longer than GRAMMAR_ROUND_IDLE_MS) is removed and reported as expired. */
  function liveRound(key: RoundKey, now: number): { row: RoundRow | undefined; expired: boolean } {
    const row = selectRound.get(key);
    if (row && now - row.updated_at > GRAMMAR_ROUND_IDLE_MS) {
      deleteRound.run(key);
      return { row: undefined, expired: true };
    }
    return { row, expired: false };
  }

  /**
   * The progress of the topic from its first attempts: the weak forms (weakest first), the ids of the items answered
   * at least once, and the history of the items (the time of the last answer, the items whose last answer was wrong).
   */
  function progressOf(userId: number, topic: GrammarTopic): {
    weak: WeakForm[];
    answered: Set<string>;
    history: ReturnType<typeof itemHistory>;
  } {
    const rows = attemptsOfTopic.all({ userId, topic: topic.id });
    const attempts: FormAttempt[] = rows.map((row) => ({ formKey: row.form_key, wrong: row.verdict === 'wrong', askedAt: row.asked_at }));
    const answered = new Set(answeredItemsOfTopic.all({ userId, topic: topic.id }).map((row) => row.item_id));
    const history = itemHistory(rows.map((row) => ({ itemId: row.item_id, wrong: row.verdict === 'wrong', askedAt: row.asked_at })));
    return { weak: computeWeakForms(attempts), answered, history };
  }

  /** The verbs of the table rounds of the topic, oldest first, consecutive repeats collapsed (the rule of buildRound). */
  function recentTableVerbsOf(userId: number, topic: GrammarTopic): string[] {
    const verbs: string[] = [];
    for (const row of tableItemsOfTopic.all({ userId, topic: topic.id })) {
      const verb = ITEMS.get(row.item_id)?.verb;
      if (verb !== undefined && verbs[verbs.length - 1] !== verb) verbs.push(verb);
    }
    return verbs;
  }

  const topicOrThrow = (topicId: string): GrammarTopic => {
    const topic = getGrammarTopic(topicId);
    if (topic === null) throw new AppError('not_found', `topic ${topicId} not found`);
    return topic;
  };


  /** Answers the current item: typed = null is «Не знаю». */
  function submit(userId: number, surface: Surface, itemId: string, typed: string | null): GrammarAnswerResult {
    const now = clock.now();
    const key: RoundKey = { userId, surface };
    const result = db
      .transaction((): GrammarAnswerResult | NoSessionDetails => {
        const user = queries.requireUser(userId);
        const { row, expired } = liveRound(key, now);
        if (!row) return { expired };

        const round = JSON.parse(row.state_json) as GrammarRound;
        const topic = topicOrThrow(row.topic);
        const item = getGrammarItem(itemId);
        if (item === null || round.queue[0] !== itemId) {
          throw new AppError('stale_question', 'this is not the current item of the round');
        }

        const check = typed === null ? null : checkItem(item, typed, topic);
        // A soft reject (digits in a words exercise …): nothing is written, the round stays where it is.
        if (check?.verdict === 'retry') {
          return {
            itemId,
            verdict: 'retry',
            revealed: false,
            expected: '',
            why: check.retryHint ?? '',
            transliterated: false,
            otherFormHint: null,
            formTranslation: null,
            note: null,
            detail: null,
            state: stateOf(round, topic),
          };
        }
        const correct = check?.verdict === 'correct';
        const applied = applyRoundAnswer(round, itemId, correct, rng);
        if (!applied.ok) throw new AppError('stale_question', 'this is not the current item of the round');

        // Only the first attempt of an item is a statistic: a retype or a re-queued item writes nothing.
        if (applied.firstAttempt) {
          const day = dayKey(now, user.timezone);
          insertAttempt.run({
            userId,
            surface,
            topic: topic.id,
            exercise: item.exercise,
            itemId,
            formKey: item.formKey,
            verdict: correct ? 'correct' : 'wrong',
            revealed: typed === null ? 1 : 0,
            askedAt: now,
          });
          upsertDay.run({ userId, day, correct: correct ? 1 : 0, wrong: correct ? 0 : 1 });
        }
        saveRound.run({ ...key, state: JSON.stringify(applied.round), now });

        const form = item.answer;
        return {
          itemId,
          verdict: correct ? 'correct' : 'wrong',
          revealed: typed === null,
          expected: form,
          why: item.why,
          transliterated: check?.transliterated ?? false,
          otherFormHint:
            check?.trapWhy ??
            (check?.otherForm === undefined ? null : grammarOtherFormHint(check.otherForm, item.p, form, topic.pronounLabels)),
          formTranslation: formTranslationOf(topic, item),
          note: check?.note ?? null,
          detail: answerDetailOf(item, typed),
          state: stateOf(applied.round, topic),
        };
      })
      .immediate();

    if ('expired' in result) throw new AppError('no_session', 'there is no active grammar round', result satisfies NoSessionDetails);
    return result;
  }

  return {
    topics(userId) {
      const user = queries.requireUser(userId);
      const cards = queries.loadItems(userId, user.mode).cards;
      return {
        topics: GRAMMAR_TOPICS.map((topic) => {
          const { weak, answered } = progressOf(userId, topic);
          const variant = variantOf(userId, topic);
          const items = itemsOfVariant(topic, variant);
          return {
            id: topic.id,
            number: topic.number,
            title: topic.title,
            subtitle: topic.subtitle,
            progress: { answered: items.filter((item) => answered.has(item.id)).length, total: items.length },
            weak: weakOfVariant(weak, topic, variant).slice(0, GRAMMAR_TOPIC_WEAK_MAX).map((w) => weakDtoOf(w, topic)),
            words: wordCountsOf(topic, statusesOf(cards, user.mode, topic)),
            variant,
          };
        }),
      };
    },

    topic(userId, topicId) {
      return detailOf(userId, topicOrThrow(topicId));
    },

    setVariant(userId, topicId, variant) {
      const now = clock.now();
      return db
        .transaction((): GrammarTopicDetail => {
          queries.requireUser(userId);
          const topic = topicOrThrow(topicId);
          if (!topic.variants.some((v) => v.id === variant)) throw new AppError('validation', `${topic.id} has no variant ${variant}`);
          upsertVariant.run({ userId, topic: topic.id, variant, now });
          return detailOf(userId, topic);
        })
        .immediate();
    },

    words(userId, topicId) {
      const user = queries.requireUser(userId);
      const topic = topicOrThrow(topicId);
      return { words: wordListOf(topic, statusesOf(queries.loadItems(userId, user.mode).cards, user.mode, topic)) };
    },

    addWords(userId, topicId, input) {
      const user = queries.requireUser(userId);
      const topic = topicOrThrow(topicId);
      // The given words (each once, in list order), or every word the user does not have yet.
      let wanted: readonly ModuleWord[];
      if (input.ids === undefined) {
        const statuses = statusesOf(queries.loadItems(userId, user.mode).cards, user.mode, topic);
        wanted = topic.words.filter((word) => !statuses.has(word.id));
      } else {
        const known = new Set(topic.words.map((word) => word.id));
        const unknown = input.ids.filter((id) => !known.has(id));
        if (unknown.length > 0) throw new AppError('validation', `not words of ${topic.id}: ${unknown.join(', ')}`);
        const requested = new Set(input.ids);
        wanted = topic.words.filter((word) => requested.has(word.id));
      }
      // One add batch, in the same transaction and with the same undo as a typed add (CardsService.addModuleWords).
      const outcome = cards.addModuleWords(
        userId,
        wanted.map((word) => ({ moduleWordId: word.id, foreign: word.de, native: word.uk })),
      );
      const words = wordListOf(topic, statusesOf(queries.loadItems(userId, user.mode).cards, user.mode, topic));
      return { added: outcome.added, alreadyHad: outcome.alreadyHad, words };
    },

    state(userId, surface) {
      const now = clock.now();
      const key: RoundKey = { userId, surface };
      return db
        .transaction((): GrammarRoundState => {
          queries.requireUser(userId);
          const { row } = liveRound(key, now);
          return row ? stateOf(JSON.parse(row.state_json) as GrammarRound, topicOrThrow(row.topic)) : IDLE;
        })
        .immediate();
    },

    start(userId, surface, input) {
      const now = clock.now();
      const key: RoundKey = { userId, surface };
      return db
        .transaction((): GrammarRoundState => {
          queries.requireUser(userId);
          const topic = topicOrThrow(input.topic);
          if (!topic.exercises.some((e) => e.kind === input.exercise)) {
            throw new AppError('not_found', `exercise ${input.exercise} not found in ${topic.id}`);
          }
          const mode: GrammarRoundMode = input.mode ?? 'continue';
          const variant = variantOf(userId, topic);
          const { weak, answered, history } = progressOf(userId, topic);
          const round = buildRound({
            topic,
            exercise: input.exercise,
            mode,
            variant,
            weakFormKeys: weak.map((w) => w.formKey),
            seenItemIds: answered,
            wrongItemIds: history.wrongItemIds,
            lastAskedAt: history.lastAskedAt,
            recentTableVerbs: recentTableVerbsOf(userId, topic),
            rng,
          });
          // A new round replaces the old one of the surface, even when it is empty.
          deleteRound.run(key);
          if (round.queue.length === 0) return IDLE;

          deleteSession.run(key);
          upsertRound.run({ ...key, topic: topic.id, exercise: input.exercise, weak: mode === 'weak' ? 1 : 0, state: JSON.stringify(round), now });
          return stateOf(round, topic);
        })
        .immediate();
    },

    answer: (userId, surface, input) => submit(userId, surface, input.itemId, input.answer),

    reveal: (userId, surface, input) => submit(userId, surface, input.itemId, null),

    stop(userId, surface) {
      const key: RoundKey = { userId, surface };
      return db
        .transaction((): GrammarStopResult => {
          queries.requireUser(userId);
          // The age of the row does not matter: a round left for hours still gets its summary.
          const row = selectRound.get(key);
          if (row) deleteRound.run(key);
          const summary = row ? summaryOf(JSON.parse(row.state_json) as GrammarRound, topicOrThrow(row.topic)) : null;
          return { stopped: row !== undefined, summary, state: IDLE };
        })
        .immediate();
    },
  };
}
