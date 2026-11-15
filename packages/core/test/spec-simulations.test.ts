// Executable form of the scheduling simulations S1-S5 of SPEC.md 4.6.4.
import { describe, expect, it } from 'vitest';
import {
  applyReview, pickNext, directionsForMode, RECENT_LIMIT,
  type Direction, type Mode, type ProgressState, type ScheduleItem, type Verdict,
} from '../src/index';

function simulate(opts: {
  cardIds: number[];
  mode: Mode;
  steps: number;
  now: number;
  initial?: Map<string, ProgressState>;
  verdict: (step: number, cardId: number, direction: Direction) => Verdict;
  rng?: () => number;
  tick?: number;
}): string[] {
  const progress = new Map<string, ProgressState>(opts.initial ?? []);
  let recent: number[] = [];
  let now = opts.now;
  const out: string[] = [];
  for (let step = 1; step <= opts.steps; step++) {
    const items: ScheduleItem[] = [];
    for (const cardId of opts.cardIds) {
      for (const direction of directionsForMode(opts.mode)) {
        const p = progress.get(`${cardId}:${direction}`);
        items.push({ cardId, direction, box: p?.box ?? 0, dueAt: p ? p.dueAt : null, batchId: 0 });
      }
    }
    const pick = pickNext(items, { now, rng: opts.rng ?? (() => 0), recentCardIds: recent });
    if (!pick) break;
    const key = `${pick.cardId}:${pick.direction}`;
    const verdict = opts.verdict(step, pick.cardId, pick.direction);
    progress.set(key, applyReview(progress.get(key) ?? null, verdict, now));
    recent = [pick.cardId, ...recent.filter((id) => id !== pick.cardId)].slice(0, RECENT_LIMIT);
    out.push(`${pick.cardId}${pick.direction === 'foreign_to_native' ? 'F' : 'N'}:${pick.tier}${verdict === 'correct' ? '' : '(' + verdict + ')'}`);
    now += opts.tick ?? 1000;
  }
  return out;
}

const T = 1_700_000_000_000;

describe('SPEC 4.6.4 simulations', () => {
  it('S1: random mode, 5 new cards, always correct', () => {
    expect(simulate({ cardIds: [1, 2, 3, 4, 5], mode: 'random', steps: 14, now: T, verdict: () => 'correct' }).join(' ')).toBe(
      '1F:new 2F:new 3F:new 4F:new 1N:new 2N:new 3N:new 4N:new 5F:new 1F:practice 2F:practice 3F:practice 5N:new 1F:practice',
    );
  });

  it('S2: a card answered wrong comes back after three other cards', () => {
    let failed = false;
    const verdict = (_step: number, cardId: number): Verdict => {
      if (cardId === 2 && !failed) {
        failed = true;
        return 'wrong';
      }
      return 'correct';
    };
    expect(simulate({ cardIds: [1, 2, 3, 4, 5], mode: 'foreign_to_native', steps: 9, now: T, verdict }).join(' ')).toBe(
      '1F:new 2F:new(wrong) 3F:new 4F:new 5F:new 2F:due 1F:practice 3F:practice 4F:practice',
    );
  });

  it('S3: a wrong answer in free practice makes the card due again', () => {
    const initial = new Map<string, ProgressState>();
    for (const id of [1, 2, 3, 4, 5]) {
      initial.set(`${id}:foreign_to_native`, { box: 1, dueAt: T + 50_000_000, seenCount: 1, correctCount: 1, almostCount: 0, wrongCount: 0, lastSeenAt: T - 1000 });
    }
    const verdict = (step: number): Verdict => (step === 1 ? 'wrong' : 'correct');
    expect(simulate({ cardIds: [1, 2, 3, 4, 5], mode: 'foreign_to_native', steps: 7, now: T, initial, verdict }).join(' ')).toBe(
      '1F:practice(wrong) 2F:practice 3F:practice 4F:practice 1F:due 2F:practice 3F:practice',
    );
  });

  it('S4: a single card repeats', () => {
    expect(simulate({ cardIds: [9], mode: 'foreign_to_native', steps: 3, now: T, verdict: () => 'correct' }).join(' ')).toBe('9F:new 9F:practice 9F:practice');
  });

  it('S5: two cards in random mode', () => {
    expect(simulate({ cardIds: [1, 2], mode: 'random', steps: 6, now: T, verdict: () => 'correct' }).join(' ')).toBe(
      '1F:new 2F:new 1N:new 2N:new 1F:practice 2F:practice',
    );
  });
});
