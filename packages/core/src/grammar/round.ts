// Round logic: building a round, applying an answer, counters. Pure: the rng is injected, no I/O, no clock.
import { GRAMMAR_MAX_REQUEUES, GRAMMAR_REQUEUE_MAX_GAP, GRAMMAR_REQUEUE_MIN_GAP, GRAMMAR_ROUND_SIZE } from './constants';
import { GRAMMAR_REQUEUE_AT_END } from './kinds';
import { listGrammarItems } from './topics';
import type { GrammarExerciseKind, GrammarItem, GrammarRound, GrammarRoundMode, GrammarTopic, RoundCounters } from './types';

export interface BuildRoundInput {
  topic: GrammarTopic;
  exercise: GrammarExerciseKind;
  /** what the round is made of, see GrammarRoundMode */
  mode: GrammarRoundMode;
  /** weak form keys, weakest first (computeWeakForms order); the 'weak' mode and the table's verb choice */
  weakFormKeys: readonly string[];
  /** item ids the user has already answered (any round) */
  seenItemIds: ReadonlySet<string>;
  /** item ids whose last answer was wrong (itemHistory); the 'mistakes' mode. Default: none */
  wrongItemIds?: ReadonlySet<string>;
  /** the time of the last answer of each answered item (itemHistory); the order of 'continue' once all are seen */
  lastAskedAt?: ReadonlyMap<string, number>;
  /**
   * The verbs of the table rounds of this topic, oldest first, consecutive repeats collapsed; the last one is the verb
   * of the previous table round. Empty when the user has no table round yet.
   */
  recentTableVerbs: readonly string[];
  /** returns a float in [0, 1) */
  rng: () => number;
  /** the module variant the round is for (its items only); absent or null = every item */
  variant?: string | null;
}

/** One answer of an item, as the history reads it: `wrong` = wrong or revealed. */
export interface ItemAttempt {
  itemId: string;
  wrong: boolean;
  askedAt: number;
}

/**
 * The history of the items from their first attempts (every round): the time of the last answer of each item, and
 * the items whose LAST answer was wrong. An item answered right later leaves the wrong set. Order-insensitive input.
 */
export function itemHistory(attempts: readonly ItemAttempt[]): { lastAskedAt: Map<string, number>; wrongItemIds: Set<string> } {
  const lastAskedAt = new Map<string, number>();
  const wrongItemIds = new Set<string>();
  for (const a of [...attempts].sort((x, y) => x.askedAt - y.askedAt)) {
    lastAskedAt.set(a.itemId, a.askedAt);
    if (a.wrong) wrongItemIds.add(a.itemId);
    else wrongItemIds.delete(a.itemId);
  }
  return { lastAskedAt, wrongItemIds };
}

/** Fisher-Yates on a copy. */
function shuffle<T>(list: readonly T[], rng: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Random order, unseen items first; takes at most `n`. (The 'weak' mode.) */
function pickUnseen(items: readonly GrammarItem[], seen: ReadonlySet<string>, rng: () => number, n: number): GrammarItem[] {
  const shuffled = shuffle(items, rng);
  return [...shuffled.filter((i) => !seen.has(i.id)), ...shuffled.filter((i) => seen.has(i.id))].slice(0, Math.max(0, n));
}

/**
 * Chooses the verb of a table round and returns the ids of its cells (in pronoun order), or [] when the mode has none.
 * The previous table verb is avoided while another verb can take the round (no lock on one verb); it is used only
 * when no other verb has what the round needs. Per mode:
 * - continue: a verb with unseen cells (a verb with weak forms first, the weakest one), and only its unseen cells;
 *   when every cell is seen: a verb with weak forms (the weakest one), else the least recently practised verb, all cells;
 * - mistakes: the verb with most wrong cells (first in table order on a tie), only its wrong cells;
 * - weak: the weakest verb with weak forms, only its weak cells.
 */
function buildTableRound(input: BuildRoundInput, weakRank: ReadonlyMap<string, number>, rng: () => number): string[] {
  const cells = listGrammarItems(input.topic, 'table');
  const verbs = [...new Set(cells.map((c) => c.verb))];
  const seen = input.seenItemIds;
  const wrong = input.wrongItemIds ?? new Set<string>();
  const cellsOf = (verb: string) => cells.filter((c) => c.verb === verb);
  const isWeak = (cell: GrammarItem) => weakRank.has(cell.formKey);
  // the rank of a verb = the rank of its weakest form (weakFormKeys is weakest first); absent = not weak
  const weakRankOf = (verb: string): number | undefined => {
    const ranks = cellsOf(verb).filter(isWeak).map((c) => weakRank.get(c.formKey)!);
    return ranks.length > 0 ? Math.min(...ranks) : undefined;
  };
  const hasWeak = (verb: string) => weakRankOf(verb) !== undefined;
  const hasUnseen = (verb: string) => cellsOf(verb).some((c) => !seen.has(c.id));
  const mistakesOf = (verb: string) => cellsOf(verb).filter((c) => wrong.has(c.id));
  const weakest = (list: readonly string[]): string => [...list].sort((a, b) => weakRankOf(a)! - weakRankOf(b)!)[0]!;
  const lastPicked = input.recentTableVerbs.length > 0 ? input.recentTableVerbs[input.recentTableVerbs.length - 1] : undefined;
  // the previous verb only when there is no other verb at all
  const pool = verbs.filter((v) => v !== lastPicked);
  const candidates = pool.length > 0 ? pool : verbs;

  if (input.mode === 'mistakes') {
    const withMistakes = candidates.filter((v) => mistakesOf(v).length > 0);
    const choices = withMistakes.length > 0 ? withMistakes : verbs.filter((v) => mistakesOf(v).length > 0);
    if (choices.length === 0) return [];
    const verb = [...choices].sort((a, b) => mistakesOf(b).length - mistakesOf(a).length || verbs.indexOf(a) - verbs.indexOf(b))[0]!;
    return mistakesOf(verb).map((c) => c.id);
  }

  if (input.mode === 'weak') {
    const weakPool = candidates.filter(hasWeak);
    const choices = weakPool.length > 0 ? weakPool : verbs.filter(hasWeak);
    if (choices.length === 0) return [];
    return cellsOf(weakest(choices)).filter(isWeak).map((c) => c.id);
  }

  // continue: the verb with unseen cells is needed even when it is the previous one, or the round would be empty
  const unseen = candidates.filter(hasUnseen);
  const unseenAny = unseen.length > 0 ? unseen : verbs.filter(hasUnseen);
  if (unseenAny.length > 0) {
    const weakUnseen = unseenAny.filter(hasWeak);
    const verb = weakUnseen.length > 0 ? weakest(weakUnseen) : unseenAny[Math.floor(rng() * unseenAny.length)]!;
    return cellsOf(verb).filter((c) => !seen.has(c.id)).map((c) => c.id);
  }
  const weakPool = candidates.filter(hasWeak);
  // least recently practised: the one whose last table round is oldest
  const lastIndex = (v: string) => input.recentTableVerbs.lastIndexOf(v);
  const verb = weakPool.length > 0 ? weakest(weakPool) : [...candidates].sort((a, b) => lastIndex(a) - lastIndex(b))[0]!;
  return cellsOf(verb).map((c) => c.id);
}

/**
 * Builds a round: at most GRAMMAR_ROUND_SIZE distinct items, or the cells of one verb for the table. The queue order is
 * shuffled (except the least recently answered order of a finished exercise). See GrammarRoundMode for the items.
 * An empty queue is a round that has nothing to ask (no mistakes, no weak forms).
 */
export function buildRound(input: BuildRoundInput): GrammarRound {
  const variant = input.variant ?? null;
  const base = { topic: input.topic.id, exercise: input.exercise, mode: input.mode, firstResults: {}, requeues: {}, variant };
  const weakRank = new Map(input.weakFormKeys.map((k, i) => [k, i] as const));
  if (input.exercise === 'table') {
    const queue = buildTableRound(input, weakRank, input.rng);
    return { ...base, total: queue.length, queue };
  }

  const pool = listGrammarItems(input.topic, input.exercise, variant);
  if (pool.some((item) => item.group !== undefined)) {
    const queue = buildGroupedRound(input, pool, weakRank);
    return { ...base, total: queue.length, queue };
  }
  const wrong = input.wrongItemIds ?? new Set<string>();
  const lastAskedAt = input.lastAskedAt ?? new Map<string, number>();
  let picked: GrammarItem[];
  if (input.mode === 'mistakes') {
    picked = shuffle(pool.filter((i) => wrong.has(i.id)), input.rng).slice(0, GRAMMAR_ROUND_SIZE);
  } else if (input.mode === 'weak') {
    const weakItems = pool.filter((i) => weakFormRank(i, weakRank) !== undefined);
    const ordered = [...weakItems].sort((a, b) => weakFormRank(a, weakRank)! - weakFormRank(b, weakRank)!);
    picked = pickUnseen(ordered, input.seenItemIds, input.rng, GRAMMAR_ROUND_SIZE);
  } else {
    const unseen = pool.filter((i) => !input.seenItemIds.has(i.id));
    if (unseen.length > 0) {
      picked = shuffle(unseen, input.rng).slice(0, GRAMMAR_ROUND_SIZE);
    } else {
      // every item is seen: the least recently answered first (ties in random order)
      const at = (i: GrammarItem) => lastAskedAt.get(i.id) ?? -Infinity;
      picked = shuffle(pool, input.rng)
        .sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0))
        .slice(0, GRAMMAR_ROUND_SIZE);
    }
  }
  const queue = picked.map((i) => i.id);
  return { ...base, total: queue.length, queue };
}

/**
 * A round of a kind whose items are cells of cards (item.group): whole cards, cells in content order, as many cards as
 * fit in GRAMMAR_ROUND_SIZE (always at least one). The cards are ordered like the items of the other kinds:
 * - continue: the cards with unseen cells first (random order, only their unseen cells); all seen: the least recently
 *   answered cards first, all cells;
 * - mistakes: the cards with wrong cells (random order), only those cells;
 * - weak: the cards with weak cells, weakest card first, only the weak cells.
 */
function buildGroupedRound(input: BuildRoundInput, pool: readonly GrammarItem[], weakRank: ReadonlyMap<string, number>): string[] {
  const groups = new Map<string, GrammarItem[]>();
  for (const item of pool) {
    const key = item.group ?? item.id;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const cards = [...groups.values()];
  const seen = input.seenItemIds;
  const wrong = input.wrongItemIds ?? new Set<string>();
  const lastAskedAt = input.lastAskedAt ?? new Map<string, number>();

  let ordered: GrammarItem[][];
  if (input.mode === 'mistakes') {
    ordered = shuffle(cards.map((cells) => cells.filter((c) => wrong.has(c.id))).filter((cells) => cells.length > 0), input.rng);
  } else if (input.mode === 'weak') {
    const rankOf = (cells: readonly GrammarItem[]): number => Math.min(...cells.map((c) => weakFormRank(c, weakRank)!));
    ordered = shuffle(cards, input.rng)
      .map((cells) => cells.filter((c) => weakFormRank(c, weakRank) !== undefined))
      .filter((cells) => cells.length > 0)
      .sort((a, b) => rankOf(a) - rankOf(b));
  } else {
    const unseen = cards.map((cells) => cells.filter((c) => !seen.has(c.id))).filter((cells) => cells.length > 0);
    if (unseen.length > 0) {
      ordered = shuffle(unseen, input.rng);
    } else {
      // the card answered longest ago: the latest answer of its cells is the oldest
      const at = (cells: readonly GrammarItem[]): number => Math.max(...cells.map((c) => lastAskedAt.get(c.id) ?? -Infinity));
      ordered = shuffle(cards, input.rng).sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0));
    }
  }

  const queue: string[] = [];
  for (const cells of ordered) {
    if (queue.length > 0 && queue.length + cells.length > GRAMMAR_ROUND_SIZE) break;
    queue.push(...cells.map((c) => c.id));
  }
  return queue;
}

/** The rank of the item's form among the weak forms (weakest 0), or undefined when the form is not weak. */
function weakFormRank(item: GrammarItem, weakRank: ReadonlyMap<string, number>): number | undefined {
  return weakRank.get(item.formKey);
}

export type RoundAnswerResult = { ok: true; round: GrammarRound; firstAttempt: boolean } | { ok: false };

/**
 * Applies the verdict of the CURRENT item (queue[0]). A wrong or revealed answer re-queues the item
 * GRAMMAR_REQUEUE_MIN_GAP..GRAMMAR_REQUEUE_MAX_GAP positions later, at most GRAMMAR_MAX_REQUEUES times per round.
 * Only the first attempt of an item is recorded in firstResults (the counters). `{ ok: false }` when itemId is not current.
 */
export function applyRoundAnswer(round: GrammarRound, itemId: string, correct: boolean, rng: () => number): RoundAnswerResult {
  if (round.queue[0] !== itemId) return { ok: false };
  const firstAttempt = !(itemId in round.firstResults);
  const firstResults = firstAttempt ? { ...round.firstResults, [itemId]: correct } : round.firstResults;
  const rest = round.queue.slice(1);
  const requeues = { ...round.requeues };
  let queue = rest;
  if (!correct && (requeues[itemId] ?? 0) < GRAMMAR_MAX_REQUEUES) {
    requeues[itemId] = (requeues[itemId] ?? 0) + 1;
    const gap = GRAMMAR_REQUEUE_MIN_GAP + Math.floor(rng() * (GRAMMAR_REQUEUE_MAX_GAP - GRAMMAR_REQUEUE_MIN_GAP + 1));
    // A card (a table row, the three forms, a note) is answered cell by cell, so a missed cell goes after the whole round.
    const at = GRAMMAR_REQUEUE_AT_END.has(round.exercise) ? rest.length : Math.min(gap, rest.length);
    queue = [...rest.slice(0, at), itemId, ...rest.slice(at)];
  }
  return { ok: true, round: { ...round, queue, firstResults, requeues }, firstAttempt };
}

/** Counters from the first attempts only: `answered` = distinct items answered once. */
export function roundCounters(round: GrammarRound): RoundCounters {
  const values = Object.values(round.firstResults);
  const correct = values.filter(Boolean).length;
  return { total: round.total, answered: values.length, correct, wrong: values.length - correct };
}

export function isRoundFinished(round: GrammarRound): boolean {
  return round.queue.length === 0;
}

/** Form keys of the items answered wrong on the first attempt, in answer order (duplicates removed). */
export function roundWrongFormKeys(round: GrammarRound, items: ReadonlyMap<string, GrammarItem>): string[] {
  const keys: string[] = [];
  for (const [id, correct] of Object.entries(round.firstResults)) {
    const key = items.get(id)?.formKey;
    if (!correct && key && !keys.includes(key)) keys.push(key);
  }
  return keys;
}
