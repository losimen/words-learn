import { BOX_INTERVAL_DAYS, DAY_MS, DUE_SLACK_MS, LEARNED_BOX, MAX_BOX, PRACTICE_WEIGHTS } from './constants';
import type { CardProgress, Direction, Mode, Pick, PickContext, ProgressState, ScheduleItem, Stage, Verdict } from './types';

/** Milliseconds until the next review after landing in `box` (0 for box 0). */
export function boxInterval(box: number): number {
  return box <= 0 ? 0 : BOX_INTERVAL_DAYS[Math.min(box, MAX_BOX)]! * DAY_MS - DUE_SLACK_MS;
}

/**
 * New progress of one (card, direction) after an answer (SPEC 4.6.1). `prev` null = never seen.
 * `articleMissing`: an 'almost' for a German word typed without its article.
 */
export function applyReview(prev: ProgressState | null, verdict: Verdict, now: number, articleMissing = false): ProgressState {
  const p = prev ?? { box: 0, dueAt: now, seenCount: 0, correctCount: 0, almostCount: 0, wrongCount: 0, lastSeenAt: now };
  const due = prev === null || prev.dueAt <= now;
  let box = p.box;
  let dueAt = p.dueAt;
  if (verdict === 'wrong') {
    // A failed due review starts over; a slip in free practice costs two levels. Either way the item is due at once.
    box = due ? 0 : Math.max(p.box - 2, 0);
    dueAt = now;
  } else if (verdict === 'almost' && articleMissing) {
    // The gender is part of the word: it is asked again at once. The lost level is what typing the article wins back,
    // so leaving the article out never pays, and it costs less than guessing a wrong one.
    box = Math.max(p.box - 1, 0);
    dueAt = now;
  } else if (due) {
    box = verdict === 'correct' ? Math.min(p.box + 1, MAX_BOX) : Math.max(p.box, 1);
    dueAt = now + boxInterval(box);
  }
  return {
    box,
    dueAt,
    seenCount: p.seenCount + 1,
    correctCount: p.correctCount + (verdict === 'correct' ? 1 : 0),
    almostCount: p.almostCount + (verdict === 'almost' ? 1 : 0),
    wrongCount: p.wrongCount + (verdict === 'wrong' ? 1 : 0),
    lastSeenAt: now,
  };
}

const DIRECTION_ORDER: Readonly<Record<Direction, number>> = { foreign_to_native: 0, native_to_foreign: 1 };

/** Directions that a mode trains, in canonical order. */
export function directionsForMode(mode: Mode): Direction[] {
  return mode === 'random' ? ['foreign_to_native', 'native_to_foreign'] : [mode];
}

/** Chooses the next (card, direction) to ask (SPEC 4.6.2). Returns null only when `items` is empty. */
export function pickNext(items: readonly ScheduleItem[], ctx: PickContext): Pick | null {
  if (items.length === 0) return null;
  const recent = ctx.recentCardIds;
  let pool = items.filter((i) => !recent.includes(i.cardId));
  if (pool.length === 0) pool = items.filter((i) => i.cardId !== recent[0]);
  if (pool.length === 0) pool = [...items];

  const byCard = (a: ScheduleItem, b: ScheduleItem): number =>
    a.cardId - b.cardId || DIRECTION_ORDER[a.direction] - DIRECTION_ORDER[b.direction];

  const due = pool.filter((i) => i.dueAt !== null && i.dueAt <= ctx.now);
  if (due.length > 0) {
    const lowest = Math.min(...due.map((i) => i.box));
    const candidates = due.filter((i) => i.box === lowest);
    let chosen: ScheduleItem;
    if (lowest === 0) {
      // Failed items come back in the order they were failed.
      candidates.sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0) || byCard(a, b));
      chosen = candidates[0]!;
    } else {
      // Ordinary reviews of the lowest level are shuffled, so a pasted list is not rehearsed as a sequence.
      candidates.sort(byCard);
      chosen = candidates[Math.min(Math.floor(ctx.rng() * candidates.length), candidates.length - 1)]!;
    }
    return { cardId: chosen.cardId, direction: chosen.direction, tier: 'due' };
  }

  const fresh = pool.filter((i) => i.dueAt === null);
  if (fresh.length > 0) {
    // The most recently added batch first; inside a batch the order of the pasted lines.
    fresh.sort((a, b) => b.batchId - a.batchId || byCard(a, b));
    const first = fresh[0]!;
    return { cardId: first.cardId, direction: first.direction, tier: 'new' };
  }

  const sorted = [...pool].sort(byCard);
  const weights = sorted.map((i) => PRACTICE_WEIGHTS[Math.min(Math.max(i.box, 0), MAX_BOX)]!);
  const total = weights.reduce((x, y) => x + y, 0);
  const r = ctx.rng() * total;
  let acc = 0;
  for (let k = 0; k < sorted.length; k++) {
    acc += weights[k]!;
    if (r < acc) return { cardId: sorted[k]!.cardId, direction: sorted[k]!.direction, tier: 'practice' };
  }
  const last = sorted[sorted.length - 1]!;
  return { cardId: last.cardId, direction: last.direction, tier: 'practice' };
}

/** Card-level progress hint under a mode: only the directions that the mode trains are considered. */
export function cardStage(progress: CardProgress, mode: Mode): Stage {
  const relevant = directionsForMode(mode).map((d) => progress[d]);
  if (relevant.every((p) => p === null || p.seen === 0)) return 'new';
  if (relevant.every((p) => p !== null && p.box >= LEARNED_BOX)) return 'learned';
  return 'learning';
}
