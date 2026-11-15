// SPEC 4.6 - scheduling (schedule.ts).
// Tables T11 (with the counter rules), T11b, T12 and T13: every row of the document is one test, numbered like the row;
// a trailing comment is the row's note. Then the simulations S1-S5 of 4.6.4 and the properties of pickNext (12.1).
import { describe, expect, it } from 'vitest';
import {
  MAX_BOX, RECENT_LIMIT, applyReview, boxInterval, cardStage, directionsForMode, pickNext,
  type CardProgress, type Direction, type DirectionProgress, type Mode, type Pick, type ProgressState, type ScheduleItem, type Stage, type Tier,
  type Verdict,
} from '../src/index';

const F: Direction = 'foreign_to_native';
const N: Direction = 'native_to_foreign';

describe('T11: applyReview', () => {
  const T = 1_700_000_000_000;
  /** Progress before the answer. The counters are arbitrary; each must grow as 4.6.1 says. */
  const progress = (box: number, dueDelta: number): ProgressState =>
    ({ box, dueAt: T + dueDelta, seenCount: 9, correctCount: 5, almostCount: 3, wrongCount: 1, lastSeenAt: T - 86_400_000 });

  // #, prev as the document writes it, verdict, prev, box, dueAt - T
  const rows: Array<[number, string, Verdict, ProgressState | null, number, number]> = [
    [1, 'null (new)', 'correct', null, 1, 72000000], // first success
    [2, 'null (new)', 'almost', null, 1, 72000000],
    [3, 'null (new)', 'wrong', null, 0, 0], // due immediately
    [4, 'box 0, dueAt T-5000', 'correct', progress(0, -5000), 1, 72000000], // failed card answered correctly
    [5, 'box 0, dueAt T-5000', 'almost', progress(0, -5000), 1, 72000000], // "almost" lifts box 0 to 1
    [6, 'box 1, dueAt T (due: dueAt <= now)', 'correct', progress(1, 0), 2, 244800000], // boundary counts as due
    [7, 'box 1, dueAt T+1000 (not due)', 'correct', progress(1, 1000), 1, 1000], // early practice: box and dueAt unchanged
    [8, 'box 3, dueAt T-1', 'almost', progress(3, -1), 3, 590400000], // "almost" keeps the box, reschedules
    [9, 'box 3, dueAt T+1000 (not due)', 'almost', progress(3, 1000), 3, 1000], // early practice: unchanged
    [10, 'box 4, dueAt T+1000 (not due)', 'wrong', progress(4, 1000), 2, 0], // a slip in free practice: two levels down, due now
    [11, 'box 1, dueAt T+1000 (not due)', 'wrong', progress(1, 1000), 0, 0], // never below 0
    [12, 'box 4, dueAt T-1', 'correct', progress(4, -1), 5, 2577600000],
    [13, 'box 5, dueAt T-1', 'correct', progress(5, -1), 5, 2577600000], // box is capped at 5
    [14, 'box 5, dueAt T-1', 'wrong', progress(5, -1), 0, 0],
  ];

  it.each(rows)('#%i prev %s, answered %s', (_n, _label, verdict, prev, box, dueDelta) => {
    const counters = prev ?? { seenCount: 0, correctCount: 0, almostCount: 0, wrongCount: 0 };
    // prev is frozen: applyReview must return a new state, not change the old one.
    const next = applyReview(prev === null ? null : Object.freeze({ ...prev }), verdict, T);

    expect(next).toStrictEqual({
      box,
      dueAt: T + dueDelta,
      seenCount: counters.seenCount + 1,
      correctCount: counters.correctCount + (verdict === 'correct' ? 1 : 0),
      almostCount: counters.almostCount + (verdict === 'almost' ? 1 : 0),
      wrongCount: counters.wrongCount + (verdict === 'wrong' ? 1 : 0),
      lastSeenAt: T,
    });
  });
});

describe('T11b: boxInterval', () => {
  // #, box, boxInterval(box) in ms
  const rows: Array<[number, number, number]> = [
    [1, 0, 0],
    [2, 1, 72000000],
    [3, 2, 244800000],
    [4, 3, 590400000],
    [5, 4, 1195200000],
    [6, 5, 2577600000],
  ];

  it.each(rows)('#%i boxInterval(%i) -> %i', (_n, box, expected) => {
    expect(boxInterval(box)).toBe(expected);
  });
});

describe('T12: pickNext', () => {
  const now = 1000;
  const item = (cardId: number, direction: Direction, box: number, dueAt: number | null, batchId = 0): ScheduleItem =>
    ({ cardId, direction, box, dueAt, batchId });

  /** An item list as the document writes it: "(1,F,2,500) (2,F,0,new,b3)". */
  const notation = (items: ScheduleItem[]): string =>
    items.map((i) => `(${i.cardId},${i.direction === F ? 'F' : 'N'},${i.box},${i.dueAt ?? 'new'}${i.batchId === 0 ? '' : `,b${i.batchId}`})`).join(' ') || '(none)';

  // #, items (cardId, direction, box, dueAt[, batchId]), recentCardIds, rng(), result
  const rows: Array<[number, ScheduleItem[], number[], number, Pick | null]> = [
    [1, [], [], 0, null], // no items
    [2, [item(1, F, 0, null)], [1], 0, { cardId: 1, direction: F, tier: 'new' }], // the only card may repeat
    [3, [item(1, F, 2, 500), item(2, F, 0, null)], [], 0, { cardId: 1, direction: F, tier: 'due' }], // due beats new
    [4, [item(1, F, 2, 100), item(2, F, 0, 900), item(3, F, 0, 800)], [], 0, { cardId: 3, direction: F, tier: 'due' }], // due: lowest box first; failed items (box 0) oldest first
    [5, [item(1, F, 2, 100), item(2, F, 0, 900), item(3, F, 0, 800)], [3], 0, { cardId: 2, direction: F, tier: 'due' }], // last asked card excluded
    [6, [item(1, F, 2, 100), item(2, F, 0, 900), item(3, F, 0, 800)], [3, 2], 0, { cardId: 1, direction: F, tier: 'due' }], // recent cards excluded
    [7, [item(1, F, 1, 100), item(2, F, 1, 200)], [2, 1], 0, { cardId: 1, direction: F, tier: 'due' }], // everything recent -> only the last asked card (2) is excluded
    [8, [item(1, F, 1, 1000)], [], 0, { cardId: 1, direction: F, tier: 'due' }], // dueAt == now is due
    [9, [item(1, F, 1, 1001), item(2, F, 0, null)], [], 0, { cardId: 2, direction: F, tier: 'new' }], // new beats practice
    [10, [item(5, N, 0, null), item(5, F, 0, null), item(3, N, 0, null)], [], 0, { cardId: 3, direction: N, tier: 'new' }], // new, same batch: lowest cardId first
    [11, [item(5, N, 0, null), item(5, F, 0, null)], [], 0, { cardId: 5, direction: F, tier: 'new' }], // new, same card: foreign_to_native first
    [12, [item(1, F, 0, 900), item(2, F, 1, 5000), item(3, F, 1, 5000), item(4, F, 1, 5000), item(5, F, 0, null)], [1, 2, 3], 0, { cardId: 5, direction: F, tier: 'new' }], // failed card 1 is cooling down; a new card fills the gap
    [13, [item(1, F, 0, 900), item(2, F, 1, 5000), item(3, F, 1, 5000), item(4, F, 1, 5000), item(5, F, 1, 5000)], [4, 3, 2], 0, { cardId: 1, direction: F, tier: 'due' }], // failed card 1 returns once 3 other cards were asked
    [14, [item(1, F, 1, 5000), item(2, F, 3, 5000), item(3, F, 5, 5000)], [], 0, { cardId: 1, direction: F, tier: 'practice' }], // practice weights 16/4/1, total 21, r = 0
    [15, [item(1, F, 1, 5000), item(2, F, 3, 5000), item(3, F, 5, 5000)], [], 0.75, { cardId: 1, direction: F, tier: 'practice' }], // r = 15.75 < 16
    [16, [item(1, F, 1, 5000), item(2, F, 3, 5000), item(3, F, 5, 5000)], [], 0.77, { cardId: 2, direction: F, tier: 'practice' }], // r = 16.17 < 20
    [17, [item(1, F, 1, 5000), item(2, F, 3, 5000), item(3, F, 5, 5000)], [], 0.96, { cardId: 3, direction: F, tier: 'practice' }], // r = 20.16 < 21
    [18, [item(1, F, 4, 5000), item(1, N, 1, 5000)], [], 0.05, { cardId: 1, direction: F, tier: 'practice' }], // random mode: weights 2/16, total 18, r = 0.9
    [19, [item(1, F, 4, 5000), item(1, N, 1, 5000)], [], 0.5, { cardId: 1, direction: N, tier: 'practice' }], // r = 9: the weaker direction is 8x more likely
    [20, [item(1, F, 1, 5000), item(2, F, 1, 5000)], [1], 0, { cardId: 2, direction: F, tier: 'practice' }], // practice never repeats the last card
    [21, [item(2, F, 1, 5000), item(1, F, 1, 5000)], [], 0.5, { cardId: 2, direction: F, tier: 'practice' }], // practice order is by cardId (input order irrelevant): weights 16/16, r = 16 -> second
    [22, [item(1, F, 1, 100), item(2, F, 1, 200), item(3, F, 1, 300)], [], 0, { cardId: 1, direction: F, tier: 'due' }], // due, lowest box >= 1: one of its 3 items by rng (index floor(rng * 3))
    [23, [item(1, F, 1, 100), item(2, F, 1, 200), item(3, F, 1, 300)], [], 0.5, { cardId: 2, direction: F, tier: 'due' }],
    [24, [item(1, F, 1, 100), item(2, F, 1, 200), item(3, F, 1, 300)], [], 0.99, { cardId: 3, direction: F, tier: 'due' }],
    [25, [item(1, F, 1, 100), item(2, F, 0, 900)], [], 0.9, { cardId: 2, direction: F, tier: 'due' }], // box 0 goes first and is never shuffled
    [26, [item(1, F, 2, 100), item(2, F, 1, 900), item(3, F, 1, 950)], [], 0.6, { cardId: 3, direction: F, tier: 'due' }], // only the lowest box takes part: candidates are cards 2 and 3
    [27, [item(1, F, 0, null, 1), item(2, F, 0, null, 1), item(9, F, 0, null, 2)], [], 0, { cardId: 9, direction: F, tier: 'new' }], // new: the most recently added batch first
    [28, [item(1, F, 0, null), item(2, F, 0, null, 3), item(3, F, 0, null, 3)], [], 0, { cardId: 2, direction: F, tier: 'new' }], // inside a batch the lowest cardId; cards without a batch come last
  ];
  const titled = rows.map(([n, items, recentCardIds, random, expected]): [number, string, number[], number, ScheduleItem[], Pick | null] =>
    [n, notation(items), recentCardIds, random, items, expected]);

  it.each(titled)('#%i %s, recent %j, rng %f', (_n, _notation, recentCardIds, random, items, expected) => {
    expect(pickNext(items, { now, rng: () => random, recentCardIds })).toStrictEqual(expected);
  });
});

describe('T13: cardStage', () => {
  const seen = (box: number, times: number): DirectionProgress => ({ box, seen: times, dueAt: 0 });

  // #, foreign_to_native, native_to_foreign, mode, cardStage
  const rows: Array<[number, DirectionProgress | null, DirectionProgress | null, Mode, Stage]> = [
    [1, null, null, 'random', 'new'],
    [2, seen(1, 1), null, 'random', 'learning'],
    [3, seen(4, 6), seen(4, 5), 'random', 'learned'],
    [4, seen(5, 9), seen(3, 4), 'random', 'learning'], // both directions must reach box 4
    [5, seen(4, 6), null, 'foreign_to_native', 'learned'], // only the admissible direction counts
    [6, seen(4, 6), null, 'native_to_foreign', 'new'],
    [7, seen(0, 2), null, 'foreign_to_native', 'learning'], // seen but failed
  ];

  it.each(rows)('#%i %j / %j in mode %s -> %s', (_n, foreignToNative, nativeToForeign, mode, expected) => {
    const progress: CardProgress = { foreign_to_native: foreignToNative, native_to_foreign: nativeToForeign };
    expect(cardStage(progress, mode)).toBe(expected);
  });

  it('a direction with seen === 0 was never seen', () => {
    expect(cardStage({ foreign_to_native: seen(0, 0), native_to_foreign: null }, 'random')).toBe('new');
    expect(cardStage({ foreign_to_native: seen(0, 0), native_to_foreign: seen(1, 1) }, 'random')).toBe('learning');
  });
});

describe('directionsForMode', () => {
  it('random trains both directions, foreign_to_native first; the other modes train their own direction', () => {
    expect(directionsForMode('random')).toStrictEqual([F, N]);
    expect(directionsForMode('foreign_to_native')).toStrictEqual([F]);
    expect(directionsForMode('native_to_foreign')).toStrictEqual([N]);
  });
});

describe('4.6.4: simulations of the whole loop', () => {
  const T = 1_700_000_000_000;

  interface Simulation {
    cardIds: number[];
    mode: Mode;
    steps: number;
    /** Box and dueAt every (card, direction) of the mode starts with; absent = all new. */
    initial?: { box: number; dueAt: number };
    /** The verdict of a step (1-based); `askedBefore` tells whether the picked item was asked earlier in the run. */
    verdict: (step: number, cardId: number, askedBefore: boolean) => Verdict;
  }

  /** The harness of 4.6.4. Returns the picks in the notation of the document: "1F:new 2F:new ...". */
  function simulate(s: Simulation): string {
    const progress = new Map<string, ProgressState>();
    const key = (cardId: number, direction: Direction): string => `${cardId}:${direction}`;
    if (s.initial) {
      for (const cardId of s.cardIds) {
        for (const direction of directionsForMode(s.mode)) {
          progress.set(key(cardId, direction), { ...s.initial, seenCount: 1, correctCount: 1, almostCount: 0, wrongCount: 0, lastSeenAt: T - 1000 });
        }
      }
    }
    let recent: number[] = [];
    let now = T;
    const sequence: string[] = [];
    for (let step = 1; step <= s.steps; step++) {
      const items = s.cardIds.flatMap((cardId) =>
        directionsForMode(s.mode).map((direction): ScheduleItem => {
          const p = progress.get(key(cardId, direction));
          return { cardId, direction, box: p?.box ?? 0, dueAt: p?.dueAt ?? null, batchId: 0 };
        }),
      );
      const pick = pickNext(items, { now, rng: () => 0, recentCardIds: recent });
      if (pick === null) throw new Error(`step ${step}: nothing was picked`);
      const prev = progress.get(key(pick.cardId, pick.direction)) ?? null;
      progress.set(key(pick.cardId, pick.direction), applyReview(prev, s.verdict(step, pick.cardId, prev !== null), now));
      recent = [pick.cardId, ...recent.filter((id) => id !== pick.cardId)].slice(0, RECENT_LIMIT);
      sequence.push(`${pick.cardId}${pick.direction === F ? 'F' : 'N'}:${pick.tier}`);
      now += 1000;
    }
    return sequence.join(' ');
  }

  // #, setup as the document writes it, setup, expected sequence
  const simulations: Array<[string, string, Simulation, string]> = [
    [
      'S1', 'cards 1-5, all new, mode random, always correct, 14 steps',
      { cardIds: [1, 2, 3, 4, 5], mode: 'random', steps: 14, verdict: () => 'correct' },
      '1F:new 2F:new 3F:new 4F:new 1N:new 2N:new 3N:new 4N:new 5F:new 1F:practice 2F:practice 3F:practice 5N:new 1F:practice',
    ],
    [
      'S2', 'cards 1-5, all new, mode foreign_to_native, card 2 answered wrong the first time, otherwise correct, 9 steps',
      { cardIds: [1, 2, 3, 4, 5], mode: 'foreign_to_native', steps: 9, verdict: (_step, cardId, askedBefore) => (cardId === 2 && !askedBefore ? 'wrong' : 'correct') },
      '1F:new 2F:new 3F:new 4F:new 5F:new 2F:due 1F:practice 3F:practice 4F:practice',
    ],
    [
      'S3', 'cards 1-5 each { box: 1, dueAt: now + 50 000 000 }, mode foreign_to_native, step 1 wrong, then correct, 7 steps',
      { cardIds: [1, 2, 3, 4, 5], mode: 'foreign_to_native', steps: 7, initial: { box: 1, dueAt: T + 50_000_000 }, verdict: (step) => (step === 1 ? 'wrong' : 'correct') },
      '1F:practice 2F:practice 3F:practice 4F:practice 1F:due 2F:practice 3F:practice',
    ],
    [
      'S4', 'one card 9, new, mode foreign_to_native, always correct, 3 steps',
      { cardIds: [9], mode: 'foreign_to_native', steps: 3, verdict: () => 'correct' },
      '9F:new 9F:practice 9F:practice',
    ],
    [
      'S5', 'cards 1-2, new, mode random, always correct, 6 steps',
      { cardIds: [1, 2], mode: 'random', steps: 6, verdict: () => 'correct' },
      '1F:new 2F:new 1N:new 2N:new 1F:practice 2F:practice',
    ],
  ];

  it.each(simulations)('%s: %s', (_id, _setup, simulation, expected) => {
    expect(simulate(simulation)).toBe(expected);
  });
});

describe('pickNext: properties over 200 random item sets and recent lists', () => {
  const NOW = 1_700_000_000_000;

  /** mulberry32, a small seeded generator: the 200 cases are the same on every run. */
  function seededRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
  }

  interface Case {
    index: number;
    /** Frozen, like recentCardIds: a pickNext that reordered or changed its input would throw. */
    items: readonly ScheduleItem[];
    recentCardIds: readonly number[];
    /** The cool-down pool of 4.6.2 step 2, worked out here from its definition. */
    pool: readonly ScheduleItem[];
    /** Which rule of step 2 produced the pool. */
    poolRule: 'not recent' | 'not the last card' | 'all items';
  }

  const KINDS = ['new', 'due', 'later'] as const;
  const MODES: readonly Mode[] = ['random', 'foreign_to_native', 'native_to_foreign'];

  function buildCase(index: number): Case {
    const random = seededRandom(index + 1);
    const below = (n: number): number => Math.floor(random() * n);
    const shuffle = <T>(list: T[]): T[] => {
      for (let i = list.length - 1; i > 0; i--) {
        const j = below(i + 1);
        [list[i], list[j]] = [list[j]!, list[i]!];
      }
      return list;
    };

    // The kinds of items this set may contain: each of the seven non-empty subsets of {new, due, later} occurs.
    const mask = 1 + below(7);
    const kinds = KINDS.filter((_, bit) => ((mask >> bit) & 1) === 1);
    const cardCount = 1 + below(6);
    const directions = directionsForMode(MODES[below(MODES.length)]!);
    const items: ScheduleItem[] = [];
    for (let cardId = 1; cardId <= cardCount; cardId++) {
      const batchId = below(4); // 0 = the card has no batch
      for (const direction of directions) {
        const kind = kinds[below(kinds.length)]!;
        if (kind === 'new') items.push({ cardId, direction, box: 0, dueAt: null, batchId });
        // Due items share a few dueAt values (the boundary dueAt === now among them), so ties occur.
        else items.push({ cardId, direction, box: below(MAX_BOX + 1), dueAt: kind === 'due' ? NOW - 1000 * below(3) : NOW + 1 + below(5000), batchId });
      }
    }
    shuffle(items); // the order of the input must not matter
    // Up to RECENT_LIMIT different cards, most recent first; the id cardCount + 1 is a card that was deleted meanwhile.
    const recentCardIds = shuffle(Array.from({ length: cardCount + 1 }, (_, i) => i + 1)).slice(0, below(RECENT_LIMIT + 1));

    const notRecent = items.filter((i) => !recentCardIds.includes(i.cardId));
    const notLast = items.filter((i) => i.cardId !== recentCardIds[0]);
    const [pool, poolRule]: [ScheduleItem[], Case['poolRule']] =
      notRecent.length > 0 ? [notRecent, 'not recent'] : notLast.length > 0 ? [notLast, 'not the last card'] : [[...items], 'all items'];

    return { index, items: Object.freeze(items.map((i) => Object.freeze(i))), recentCardIds: Object.freeze(recentCardIds), pool, poolRule };
  }

  const cases = Array.from({ length: 200 }, (_, index) => buildCase(index));
  const at = (c: Case): string => `case ${c.index}: items ${JSON.stringify(c.items)}, recentCardIds ${JSON.stringify(c.recentCardIds)}`;

  /** Calls pickNext for the case. Throws when it returns null or names an item that is not in the input. */
  function run(c: Case): { pick: Pick; picked: ScheduleItem; rngCalls: number } {
    const random = seededRandom(1000 + c.index);
    let rngCalls = 0;
    const pick = pickNext(c.items, {
      now: NOW,
      recentCardIds: c.recentCardIds,
      rng: () => {
        rngCalls += 1;
        return random();
      },
    });
    if (pick === null) throw new Error(`nothing was picked; ${at(c)}`);
    const picked = c.items.find((i) => i.cardId === pick.cardId && i.direction === pick.direction);
    if (picked === undefined) throw new Error(`the pick ${JSON.stringify(pick)} is not an item of the input; ${at(c)}`);
    return { pick, picked, rngCalls };
  }

  const isDue = (i: ScheduleItem): boolean => i.dueAt !== null && i.dueAt <= NOW;
  const isNew = (i: ScheduleItem): boolean => i.dueAt === null;
  const byCard = (a: ScheduleItem, b: ScheduleItem): number => a.cardId - b.cardId || (a.direction === b.direction ? 0 : a.direction === F ? -1 : 1);

  it('the 200 cases reach every tier and every rule of the cool-down pool', () => {
    const tiers: Record<Tier, number> = { due: 0, new: 0, practice: 0 };
    const rules: Record<Case['poolRule'], number> = { 'not recent': 0, 'not the last card': 0, 'all items': 0 };
    for (const c of cases) {
      tiers[run(c).pick.tier] += 1;
      rules[c.poolRule] += 1;
    }

    expect(cases).toHaveLength(200);
    for (const count of [...Object.values(tiers), ...Object.values(rules)]) expect(count, JSON.stringify({ tiers, rules })).toBeGreaterThanOrEqual(5);
  });

  it('returns an item of the input, whose state fits the tier', () => {
    for (const c of cases) {
      const { pick, picked } = run(c);
      if (pick.tier === 'due') expect(isDue(picked), at(c)).toBe(true);
      if (pick.tier === 'new') expect(isNew(picked), at(c)).toBe(true);
      if (pick.tier === 'practice') expect(isDue(picked) || isNew(picked), at(c)).toBe(false);
    }
  });

  it('never returns the last asked card when another card exists, and always picks from the cool-down pool', () => {
    for (const c of cases) {
      const { pick, picked } = run(c);
      const last = c.recentCardIds[0];
      if (last !== undefined && c.items.some((i) => i.cardId !== last)) expect(pick.cardId, at(c)).not.toBe(last);
      expect(c.pool.includes(picked), at(c)).toBe(true);
    }
  });

  it('picks a due item whenever the pool contains one: one of the lowest box, and of failed items the one that failed first', () => {
    for (const c of cases) {
      const { pick, picked } = run(c);
      const due = c.pool.filter(isDue);
      expect(pick.tier === 'due', at(c)).toBe(due.length > 0);
      if (due.length === 0) continue;
      const lowest = Math.min(...due.map((i) => i.box));
      expect(due.includes(picked), at(c)).toBe(true);
      expect(picked.box, at(c)).toBe(lowest);
      if (lowest === 0) {
        const fifo = due.filter((i) => i.box === 0).sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0) || byCard(a, b));
        expect(picked, at(c)).toBe(fifo[0]);
      }
    }
  });

  it('picks a new item only when nothing in the pool is due, and only from the greatest batchId among the new items of the pool', () => {
    for (const c of cases) {
      const { pick, picked } = run(c);
      const fresh = c.pool.filter(isNew);
      const expectNew = fresh.length > 0 && !c.pool.some(isDue);
      expect(pick.tier === 'new', at(c)).toBe(expectNew);
      if (!expectNew) continue;
      const greatest = Math.max(...fresh.map((i) => i.batchId));
      expect(picked.batchId, at(c)).toBe(greatest);
      // Inside that batch: the lowest cardId, foreign_to_native before native_to_foreign.
      expect(picked, at(c)).toBe(fresh.filter((i) => i.batchId === greatest).sort(byCard)[0]);
    }
  });

  it('practises only when the pool has nothing due and nothing new; draws from rng once for a shuffled pick, never otherwise', () => {
    for (const c of cases) {
      const { pick, picked, rngCalls } = run(c);
      expect(pick.tier === 'practice', at(c)).toBe(!c.pool.some(isDue) && !c.pool.some(isNew));
      // rng decides among ordinary reviews (lowest due box >= 1) and in free practice; failed and new items have a fixed order.
      const shuffled = pick.tier === 'practice' || (pick.tier === 'due' && picked.box >= 1);
      expect(rngCalls, at(c)).toBe(shuffled ? 1 : 0);
    }
  });
});
