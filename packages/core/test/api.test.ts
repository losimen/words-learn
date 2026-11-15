// SPEC 7.2 - the HTTP API contract (api.ts): the schema checks listed in 12.1.
import { describe, expect, it } from 'vitest';
import {
  AddCardsRequestSchema, AddErrorCodeSchema, AlmostReasonSchema, AnswerOutcomeSchema, AnswerRequestSchema, AnswerResultSchema, DirectionSchema,
  ErrorCodeSchema, ListCardsQuerySchema, MAX_BULK_TEXT_LENGTH, ModeSchema, ParseErrorCodeSchema, StageSchema, StatsSchema, TierSchema,
  TrainingStateSchema, UpdateCardRequestSchema, VerdictSchema,
  type AddErrorCode, type AlmostReason, type AnswerOutcome, type Direction, type Mode, type ParseErrorCode, type Stage, type Stats, type Tier,
  type TrainingState, type Verdict,
} from '../src/index';

const NOW = 1_700_000_000_000;

const idle: TrainingState = { status: 'idle', counts: { total: 3, due: 1, fresh: 2 } };
const asking: TrainingState = {
  status: 'asking',
  question: {
    id: 'q1w2e3r4t5', cardId: 7, direction: 'foreign_to_native', prompt: 'der Hund', promptLang: 'de', answerLang: 'uk', tier: 'new',
    practiceStarted: false, askedAt: NOW,
  },
  session: { answered: 2, correct: 1, almost: 0, wrong: 1, startedAt: NOW - 60_000 },
  counts: { total: 3, due: 1, fresh: 2 },
};
const outcome: AnswerOutcome = {
  questionId: 'q1w2e3r4t5', cardId: 7, direction: 'foreign_to_native', prompt: 'der Hund', expected: 'собака', answerLang: 'uk', answer: 'собака',
  verdict: 'correct', revealed: false, reason: null, dictionaryForm: null, transliterated: false, articleMismatch: false, umlautMissing: false, confusedWith: null,
  alsoAccepted: [], boxBefore: 0, boxAfter: 1, accepted: false,
};
const day = (n: number): Stats['today'] => ({ day: `2026-10-${String(n).padStart(2, '0')}`, answers: 0, correct: 0, almost: 0, wrong: 0 });
const stats: Stats = {
  totalCards: 3, stages: { new: 1, learning: 1, learned: 1 }, due: 1, fresh: 2, today: day(13), week: [7, 8, 9, 10, 11, 12, 13].map(day),
  streakDays: 0, allTime: { answers: 0, correct: 0, almost: 0, wrong: 0 }, accuracy: null,
};

describe('AddCardsRequestSchema', () => {
  it('accepts { text }', () => {
    expect(AddCardsRequestSchema.parse({ text: 'der Hund --- собака' })).toStrictEqual({ text: 'der Hund --- собака' });
    expect(AddCardsRequestSchema.safeParse({ text: 'a'.repeat(MAX_BULK_TEXT_LENGTH) }).success).toBe(true);
  });

  it('accepts { foreign, native }', () => {
    expect(AddCardsRequestSchema.parse({ foreign: 'der Hund', native: 'собака' })).toStrictEqual({ foreign: 'der Hund', native: 'собака' });
  });

  const rejected: Array<[string, unknown]> = [
    ['{}', {}],
    ["{ text: '' }", { text: '' }],
    ['{ text, foreign }', { text: 'der Hund --- собака', foreign: 'der Hund' }],
    ['an unknown key next to text', { text: 'der Hund --- собака', extra: true }],
    ['an unknown key next to foreign and native', { foreign: 'der Hund', native: 'собака', extra: true }],
    ['a text of MAX_BULK_TEXT_LENGTH + 1 characters', { text: 'a'.repeat(MAX_BULK_TEXT_LENGTH + 1) }],
  ];

  it.each(rejected)('rejects %s', (_label, body) => {
    expect(AddCardsRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('ListCardsQuerySchema', () => {
  it("{} gets the defaults '' / 0 / 30", () => {
    expect(ListCardsQuerySchema.parse({})).toStrictEqual({ query: '', offset: 0, limit: 30 });
  });

  it("{ offset: '5', limit: '50' } is coerced to numbers", () => {
    expect(ListCardsQuerySchema.parse({ offset: '5', limit: '50' })).toStrictEqual({ query: '', offset: 5, limit: 50 });
  });

  const rejected: Array<[string, unknown]> = [
    ['limit 0', { limit: 0 }],
    ['limit 51', { limit: 51 }],
    ['offset -1', { offset: -1 }],
    ["limit '0'", { limit: '0' }],
    ["limit '51'", { limit: '51' }],
    ["offset '-1'", { offset: '-1' }],
  ];

  it.each(rejected)('rejects %s', (_label, query) => {
    expect(ListCardsQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('UpdateCardRequestSchema', () => {
  it('accepts { foreign } and { native }', () => {
    expect(UpdateCardRequestSchema.parse({ foreign: 'die Katze' })).toStrictEqual({ foreign: 'die Katze' });
    expect(UpdateCardRequestSchema.parse({ native: 'кішка' })).toStrictEqual({ native: 'кішка' });
  });

  it('rejects {}', () => {
    expect(UpdateCardRequestSchema.safeParse({}).success).toBe(false);
  });

  it('rejects unknown keys', () => {
    expect(UpdateCardRequestSchema.safeParse({ foreign: 'die Katze', extra: true }).success).toBe(false);
  });
});

describe('TrainingStateSchema', () => {
  it('parses the idle variant', () => {
    expect(TrainingStateSchema.parse(idle)).toStrictEqual(idle);
  });

  it('parses the asking variant', () => {
    expect(TrainingStateSchema.parse(asking)).toStrictEqual(asking);
  });

  it('rejects asking without question', () => {
    const { question: _question, ...withoutQuestion } = asking;
    expect(TrainingStateSchema.safeParse(withoutQuestion).success).toBe(false);
  });
});

describe('StatsSchema', () => {
  it('parses stats with a week of 7 entries', () => {
    expect(StatsSchema.parse(stats)).toStrictEqual(stats);
  });

  it('rejects a week of 6 entries', () => {
    expect(StatsSchema.safeParse({ ...stats, week: stats.week.slice(1) }).success).toBe(false);
  });
});

describe('AnswerRequestSchema', () => {
  it('rejects a missing questionId', () => {
    expect(AnswerRequestSchema.safeParse({ questionId: 'q1w2e3r4t5', answer: 'собака' }).success).toBe(true);
    expect(AnswerRequestSchema.safeParse({ answer: 'собака' }).success).toBe(false);
  });
});

describe('AnswerOutcomeSchema', () => {
  it('accepts confusedWith: null', () => {
    expect(AnswerOutcomeSchema.parse(outcome)).toStrictEqual(outcome);
  });

  it('accepts confusedWith: { foreign, native }', () => {
    const confused: AnswerOutcome = { ...outcome, verdict: 'wrong', boxAfter: 0, confusedWith: { foreign: 'die Katze', native: 'кішка' } };
    expect(AnswerOutcomeSchema.parse(confused)).toStrictEqual(confused);
  });
});

describe('AnswerResultSchema', () => {
  it('rejects a result without replayed', () => {
    expect(AnswerResultSchema.safeParse({ outcome, state: asking, replayed: false }).success).toBe(true);
    expect(AnswerResultSchema.safeParse({ outcome, state: asking }).success).toBe(false);
  });
});

describe('ErrorCodeSchema', () => {
  it('contains rate_limited', () => {
    expect(ErrorCodeSchema.options).toContain('rate_limited');
  });
});

describe('enum schemas: .options equals the list in types.ts', () => {
  // A Record over a union type must name every member and nothing else, so the compiler ties these lists to types.ts;
  // the keys are written in the order of the type.
  const directions: Record<Direction, true> = { foreign_to_native: true, native_to_foreign: true };
  const modes: Record<Mode, true> = { random: true, foreign_to_native: true, native_to_foreign: true };
  const verdicts: Record<Verdict, true> = { correct: true, almost: true, wrong: true };
  const almostReasons: Record<AlmostReason, true> = { typo: true, spacing: true, article_missing: true, article_extra: true, verb_form: true, plural_missing: true };
  const tiers: Record<Tier, true> = { due: true, new: true, practice: true };
  const stages: Record<Stage, true> = { new: true, learning: true, learned: true };
  const parseErrorCodes: Record<ParseErrorCode, true> = { no_separator: true, multiple_separators: true, empty_side: true, too_long: true, too_many_lines: true, plural_missing: true };
  // Not a type of types.ts: the parse errors plus the one error only the service can report.
  const addErrorCodes: Record<AddErrorCode, true> = { ...parseErrorCodes, card_limit: true };

  const enums: Array<[string, readonly string[], Record<string, true>]> = [
    ['DirectionSchema', DirectionSchema.options, directions],
    ['ModeSchema', ModeSchema.options, modes],
    ['VerdictSchema', VerdictSchema.options, verdicts],
    ['AlmostReasonSchema', AlmostReasonSchema.options, almostReasons],
    ['TierSchema', TierSchema.options, tiers],
    ['StageSchema', StageSchema.options, stages],
    ['ParseErrorCodeSchema', ParseErrorCodeSchema.options, parseErrorCodes],
    ['AddErrorCodeSchema', AddErrorCodeSchema.options, addErrorCodes],
  ];

  it.each(enums)('%s', (_name, options, members) => {
    expect(options).toStrictEqual(Object.keys(members));
  });
});
