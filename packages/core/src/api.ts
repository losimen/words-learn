// HTTP API contract: zod schemas + inferred types. Shared by the server (validation) and the web app (types).
// The same DTO types are what the server-side services return, so the bot renders exactly the data the web gets.
import { z } from 'zod';
import { MAX_ANSWER_LENGTH, MAX_BULK_TEXT_LENGTH } from './constants';
import { GRAMMAR_SUMMARY_WEAK_MAX, GRAMMAR_TOPIC_WEAK_MAX, GRAMMAR_WORDS_REQUEST_MAX } from './grammar/constants';
import { GRAMMAR_EXERCISE_KINDS } from './grammar/kinds';
import type {
  ClockVariant, DayPart, GrammarExerciseKind, GrammarRoundMode, ImperativeAddressee, ModuleWordGroup, ModuleWordStatus, TimetableKind,
} from './grammar/types';
import type { AlmostReason, CardProgress, Direction, Mode, ParseErrorCode, Stage, Tier, Verdict } from './types';

const int = () => z.number().int();
const count = () => z.number().int().min(0);

// ── enums (kept assignable to the plain domain types) ──
export const DirectionSchema = z.enum(['foreign_to_native', 'native_to_foreign']) satisfies z.ZodType<Direction>;
export const ModeSchema = z.enum(['random', 'foreign_to_native', 'native_to_foreign']) satisfies z.ZodType<Mode>;
export const VerdictSchema = z.enum(['correct', 'almost', 'wrong']) satisfies z.ZodType<Verdict>;
export const AlmostReasonSchema = z.enum(['typo', 'spacing', 'article_missing', 'article_extra', 'verb_form', 'plural_missing']) satisfies z.ZodType<AlmostReason>;
export const TierSchema = z.enum(['due', 'new', 'practice']) satisfies z.ZodType<Tier>;
export const StageSchema = z.enum(['new', 'learning', 'learned']) satisfies z.ZodType<Stage>;
export const ParseErrorCodeSchema = z.enum(['no_separator', 'multiple_separators', 'empty_side', 'too_long', 'too_many_lines', 'plural_missing']) satisfies z.ZodType<ParseErrorCode>;
export const AddErrorCodeSchema = z.enum([...ParseErrorCodeSchema.options, 'card_limit']);
export type AddErrorCode = z.infer<typeof AddErrorCodeSchema>;

// ── errors ──
export const ErrorCodeSchema = z.enum([
  'validation', // 400 (or the 4xx status Fastify chose: 413 body too large, 415 unsupported media type)
  'unauthorized', // 401
  'not_found', // 404
  'duplicate', // 409  an edit would create an exact duplicate of another card
  'stale_question', // 409  the question id is not the current one, or its card was deleted
  'no_session', // 409  answer/reveal without an active training session; details { expired: boolean }
  'undo_unavailable', // 409  unknown batch, already undone, or the undo window has passed
  'rate_limited', // 429  too many requests; the response carries Retry-After (seconds)
  'unavailable', // 503  feature needs something that is not configured/ready (e.g. no bot token)
  'internal', // 500
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
export const ErrorResponseSchema = z.object({
  error: z.object({ code: ErrorCodeSchema, message: z.string(), details: z.unknown().optional() }),
});
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

// ── user & settings ──
export const UserSchema = z.object({
  id: int(),
  firstName: z.string(),
  username: z.string().nullable(),
  foreignLang: z.string(),
  nativeLang: z.string(),
  timezone: z.string(),
});
export type UserDto = z.infer<typeof UserSchema>;

export const SettingsSchema = z.object({ mode: ModeSchema });
export type SettingsDto = z.infer<typeof SettingsSchema>;

// ── cards ──
export const DirectionProgressSchema = z.object({ box: int().min(0).max(5), seen: count(), dueAt: int() });
export const CardProgressSchema = z.object({
  foreign_to_native: DirectionProgressSchema.nullable(),
  native_to_foreign: DirectionProgressSchema.nullable(),
}) satisfies z.ZodType<CardProgress>;

export const CardSchema = z.object({
  id: int(),
  foreign: z.string(),
  native: z.string(),
  createdAt: int(),
  updatedAt: int(),
  progress: CardProgressSchema,
  /** cardStage(progress, the user's current mode) */
  stage: StageSchema,
});
export type CardDto = z.infer<typeof CardSchema>;

export const ListCardsQuerySchema = z.object({
  query: z.string().max(200).default(''),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});
export type ListCardsQuery = z.infer<typeof ListCardsQuerySchema>;

export const CardPageSchema = z.object({
  items: z.array(CardSchema),
  /** number of cards matching the query (all pages) */
  total: count(),
  offset: count(),
  limit: int().min(1),
  /** the query as it was applied (cleaned, truncated) */
  query: z.string(),
});
export type CardPage = z.infer<typeof CardPageSchema>;

export const AddCardsRequestSchema = z.union([
  z.strictObject({ text: z.string().min(1).max(MAX_BULK_TEXT_LENGTH) }),
  z.strictObject({ foreign: z.string().max(2000), native: z.string().max(2000) }),
]);
export type AddCardsRequest = z.infer<typeof AddCardsRequestSchema>;

export const AddCardsResultSchema = z.object({
  added: z.array(CardSchema),
  duplicates: z.array(z.object({ line: int(), raw: z.string(), existing: CardSchema })),
  errors: z.array(z.object({ line: int(), raw: z.string(), error: AddErrorCodeSchema })),
  /** set iff added.length > 0 */
  batchId: int().nullable(),
  /** Unix ms until which the batch can be undone; set iff batchId is set */
  undoableUntil: int().nullable(),
});
export type AddCardsResult = z.infer<typeof AddCardsResultSchema>;

export const LastAddSchema = z.object({ batchId: int(), count: count(), createdAt: int(), undoableUntil: int() });
export type LastAdd = z.infer<typeof LastAddSchema>;
export const LastAddResponseSchema = z.object({ lastAdd: LastAddSchema.nullable() });
export type LastAddResponse = z.infer<typeof LastAddResponseSchema>;

export const UndoAddRequestSchema = z.object({ batchId: int().positive() });
export type UndoAddRequest = z.infer<typeof UndoAddRequestSchema>;
export const UndoAddResultSchema = z.object({ removed: count() });
export type UndoAddResult = z.infer<typeof UndoAddResultSchema>;

export const CardIdParamsSchema = z.object({ id: z.coerce.number().int().positive() });

export const UpdateCardRequestSchema = z
  .strictObject({ foreign: z.string().max(2000).optional(), native: z.string().max(2000).optional() })
  .refine((v) => v.foreign !== undefined || v.native !== undefined, { message: 'foreign or native is required' });
export type UpdateCardRequest = z.infer<typeof UpdateCardRequestSchema>;

export const CardResponseSchema = z.object({ card: CardSchema });
export type CardResponse = z.infer<typeof CardResponseSchema>;

// ── training ──
export const QuestionSchema = z.object({
  /** opaque id; a new one for every asked question */
  id: z.string(),
  cardId: int(),
  direction: DirectionSchema,
  /** text shown to the user */
  prompt: z.string(),
  promptLang: z.string(),
  /** language the answer must be typed in ('de' -> show the umlaut helper keys) */
  answerLang: z.string(),
  tier: TierSchema,
  /** true on a 'practice' question that follows a non-practice one (or starts the session) while nothing is due and nothing is new: show the notice */
  practiceStarted: z.boolean(),
  askedAt: int(),
});
export type Question = z.infer<typeof QuestionSchema>;

export const SessionCountersSchema = z.object({
  answered: count(),
  correct: count(),
  almost: count(),
  /** includes "don't know" */
  wrong: count(),
  startedAt: int(),
});
export type SessionCounters = z.infer<typeof SessionCountersSchema>;

export const TrainingCountsSchema = z.object({
  /** number of cards the user owns */
  total: count(),
  /** QUESTIONS, not cards: (card, direction) items of the current mode that have progress and dueAt <= now */
  due: count(),
  /** QUESTIONS, not cards: (card, direction) items of the current mode that were never asked */
  fresh: count(),
});
export type TrainingCounts = z.infer<typeof TrainingCountsSchema>;

export const TrainingStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('idle'), counts: TrainingCountsSchema }),
  z.object({ status: z.literal('asking'), question: QuestionSchema, session: SessionCountersSchema, counts: TrainingCountsSchema }),
]);
export type TrainingState = z.infer<typeof TrainingStateSchema>;

export const AnswerRequestSchema = z.object({ questionId: z.string().min(1).max(32), answer: z.string().max(4096) });
export type AnswerRequest = z.infer<typeof AnswerRequestSchema>;
export const RevealRequestSchema = z.object({ questionId: z.string().min(1).max(32) });
export type RevealRequest = z.infer<typeof RevealRequestSchema>;
/** «Мій переклад теж правильний»: the question answered last, whose typed answer becomes an alternative translation. */
export const AcceptRequestSchema = z.object({ questionId: z.string().min(1).max(32) });
export type AcceptRequest = z.infer<typeof AcceptRequestSchema>;

export const AnswerOutcomeSchema = z.object({
  questionId: z.string(),
  cardId: int(),
  direction: DirectionSchema,
  prompt: z.string(),
  /** canonical answer: the asked card's expected side, exactly as stored */
  expected: z.string(),
  answerLang: z.string(),
  /** what the user typed (cleanText form); null when revealed */
  answer: z.string().nullable(),
  verdict: VerdictSchema,
  /** true for "don't know" (verdict is then 'wrong') */
  revealed: z.boolean(),
  reason: AlmostReasonSchema.nullable(),
  transliterated: z.boolean(),
  articleMismatch: z.boolean(),
  /** the answer has a bare a/o/u/ss where ä/ö/ü/ß is needed (never with 'correct') */
  umlautMissing: z.boolean(),
  /** set iff reason is 'verb_form': the entry the card asks for, as the note names it */
  dictionaryForm: z.string().nullable().default(null),
  /** set when the answer is the text of ANOTHER card of the user (the verdict is then 'wrong'): that card */
  confusedWith: z.object({ foreign: z.string(), native: z.string() }).nullable(),
  /** expected sides of the user's other cards with the same prompt (synonyms), at most ALSO_ACCEPTED_LIMIT */
  alsoAccepted: z.array(z.string()),
  boxBefore: int().min(0).max(5),
  boxAfter: int().min(0).max(5),
  /** the user overruled the verdict (TrainingService.accept): the answer is now an alternative translation, verdict 'correct' */
  accepted: z.boolean().default(false),
});
export type AnswerOutcome = z.infer<typeof AnswerOutcomeSchema>;

export const AnswerResultSchema = z.object({
  outcome: AnswerOutcomeSchema,
  state: TrainingStateSchema,
  /** true when this question had been answered before and the recorded outcome is returned again (nothing was written) */
  replayed: z.boolean(),
});
export type AnswerResult = z.infer<typeof AnswerResultSchema>;

export const AcceptResultSchema = z.object({
  /** the recorded outcome, overruled: verdict 'correct', accepted true */
  outcome: AnswerOutcomeSchema,
  /** the card that carries the alternative translation (an existing identical card when there was one) */
  card: CardSchema,
  /** the session went on to the next question when the answer was given; only the counts can have changed */
  state: TrainingStateSchema,
  /** true when this answer had been accepted before (nothing was written) */
  replayed: z.boolean(),
});
export type AcceptResult = z.infer<typeof AcceptResultSchema>;

export const StopResultSchema = z.object({
  /** false when there was no active session */
  stopped: z.boolean(),
  summary: SessionCountersSchema.nullable(),
  /** always status 'idle' */
  state: TrainingStateSchema,
});
export type StopResult = z.infer<typeof StopResultSchema>;

// ── stats ──
export const DayStatSchema = z.object({ day: z.string(), answers: count(), correct: count(), almost: count(), wrong: count() });
export type DayStat = z.infer<typeof DayStatSchema>;

export const StatsSchema = z.object({
  totalCards: count(),
  /** card-level stages under the current mode; the three numbers sum to totalCards */
  stages: z.object({ new: count(), learning: count(), learned: count() }),
  /** same numbers as TrainingCounts.due / .fresh */
  due: count(),
  fresh: count(),
  today: DayStatSchema,
  /** exactly 7 entries, oldest first, the last one is today */
  week: z.array(DayStatSchema).length(7),
  streakDays: count(),
  /** words only: grammar answers are not counted here (they are in today, week and streak) */
  allTime: z.object({ answers: count(), correct: count(), almost: count(), wrong: count() }),
  /** round(100 * allTime.correct / allTime.answers); null when there are no answers */
  accuracy: int().min(0).max(100).nullable(),
  /** grammar modules totals; absent until the user has answered a grammar item */
  grammar: z.object({ answers: count(), accuracy: int().min(0).max(100) }).optional(),
});
export type Stats = z.infer<typeof StatsSchema>;

// ── auth & misc ──
const timezone = () => z.string().min(1).max(64).optional();
export const AuthTelegramRequestSchema = z.object({ initData: z.string().min(1).max(8192), timezone: timezone() });
export type AuthTelegramRequest = z.infer<typeof AuthTelegramRequestSchema>;
export const AuthLinkRequestSchema = z.object({ token: z.string().min(20).max(128), timezone: timezone() });
export type AuthLinkRequest = z.infer<typeof AuthLinkRequestSchema>;
export const AuthDevRequestSchema = z.object({ timezone: timezone() });
export type AuthDevRequest = z.infer<typeof AuthDevRequestSchema>;

export const AuthResultSchema = z.object({
  /** bearer token; shown to the client exactly once */
  token: z.string(),
  /** informational: the server alone decides when a session ends (it slides while the session is used) */
  expiresAt: int(),
  user: UserSchema,
  settings: SettingsSchema,
});
export type AuthResult = z.infer<typeof AuthResultSchema>;

export const MeResponseSchema = z.object({ user: UserSchema, settings: SettingsSchema });
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const UpdateSettingsRequestSchema = z.object({ mode: ModeSchema });
export type UpdateSettingsRequest = z.infer<typeof UpdateSettingsRequestSchema>;
export const SettingsResponseSchema = z.object({ settings: SettingsSchema });
export type SettingsResponse = z.infer<typeof SettingsResponseSchema>;

export const ConfigResponseSchema = z.object({
  /** bot @username without '@'; null when the bot is disabled or not initialised yet */
  botUsername: z.string().nullable(),
  /** true when POST /api/auth/dev is available */
  devAuth: z.boolean(),
});
export type ConfigResponse = z.infer<typeof ConfigResponseSchema>;

export const HealthResponseSchema = z.object({ ok: z.literal(true) });
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

// ── grammar (modules) ──
export const GrammarExerciseKindSchema = z.enum(GRAMMAR_EXERCISE_KINDS) satisfies z.ZodType<GrammarExerciseKind>;
export const ClockVariantSchema = z.enum(['informal', 'official']) satisfies z.ZodType<ClockVariant>;
export const DayPartSchema = z.enum(['nachts', 'morgens', 'vormittags', 'mittags', 'nachmittags', 'abends']) satisfies z.ZodType<DayPart>;
export const ImperativeAddresseeSchema = z.enum([
  'boy', 'girl', 'friend', 'kids', 'friends', 'woman', 'man', 'doctor', 'teacher',
]) satisfies z.ZodType<ImperativeAddressee>;
export const TimetableKindSchema = z.enum(['fahrplan', 'oeffnungszeiten', 'kino', 'arzt', 'kurs']) satisfies z.ZodType<TimetableKind>;

/** A variant (режим) of a module: «💬 Розмовний» / «🕐 Офіційний». */
export const GrammarVariantSchema = z.object({ id: z.string(), label: z.string(), emoji: z.string(), description: z.string() });
export type GrammarVariantDto = z.infer<typeof GrammarVariantSchema>;
/** continue: the items not answered yet («Зробити вправу»; all seen: the least recently answered, «Пройти ще раз») · mistakes: the wrong ones of the exercise · weak: the weak forms of the module */
export const GrammarRoundModeSchema = z.enum(['continue', 'mistakes', 'weak']) satisfies z.ZodType<GrammarRoundMode>;
const pronounIndex = () => z.number().int().min(0).max(6);

/** One form (a cell of the paradigm): «dürfen · ihr». */
export const FormRefSchema = z.object({
  formKey: z.string(),
  verb: z.string(),
  p: pronounIndex(),
  pronoun: z.string(),
  /** GRAMMAR_COPY.formLabel(verb, pronoun) */
  label: z.string(),
});
export type FormRef = z.infer<typeof FormRefSchema>;

export const WeakFormSchema = FormRefSchema.extend({
  /** the expected form, e.g. "dürft" */
  form: z.string(),
  /** first attempts of the form */
  attempts: count(),
  /** wrong answers among the last GRAMMAR_WEAK_WINDOW attempts */
  wrong: count(),
  lastWrong: z.boolean(),
});
export type WeakFormDto = z.infer<typeof WeakFormSchema>;

export const GrammarExerciseSchema = z.object({
  kind: GrammarExerciseKindSchema,
  title: z.string(),
  description: z.string(),
  /** the emoji of the bot button when the topic names the exercise itself; null = the kind's own button */
  emoji: z.string().nullable(),
  /** items of this exercise */
  total: count(),
  /** distinct items answered at least once on the first try */
  answered: count(),
  /** every item answered once: «Пройдено ✓» */
  done: z.boolean(),
  /** items of this exercise whose last answer was wrong: the «Повторити помилки» round, hidden when 0 */
  mistakes: count(),
});
export type GrammarExercise = z.infer<typeof GrammarExerciseSchema>;

// ── grammar module words (decisions «Module words») ──
export const ModuleWordGroupSchema = z.enum(['verbs', 'phrases', 'words']) satisfies z.ZodType<ModuleWordGroup>;
/** available: no card of the user; added: the card is new or learning; learned: the card is learned. */
export const ModuleWordStatusSchema = z.enum(['available', 'added', 'learned']) satisfies z.ZodType<ModuleWordStatus>;

/** The module words of a topic and how many of them the user has. */
export const ModuleWordCountsSchema = z.object({
  total: count(),
  /** words the user has as cards: the added ones AND the learned ones */
  added: count(),
  /** the words whose card is learned; always <= added */
  learned: count(),
});
export type ModuleWordCounts = z.infer<typeof ModuleWordCountsSchema>;

export const ModuleWordSchema = z.object({
  id: z.string(),
  /** German side = the card's foreign text */
  de: z.string(),
  /** Ukrainian side = the card's native text */
  uk: z.string(),
  group: ModuleWordGroupSchema,
  /** Ukrainian hint for the learner; not a card side. null when there is none */
  note: z.string().nullable(),
  status: ModuleWordStatusSchema,
});
export type ModuleWordDto = z.infer<typeof ModuleWordSchema>;

/** GET /api/modules/:topic/words: the whole vocabulary of the topic, in list order. */
export const ModuleWordsResponseSchema = z.object({ words: z.array(ModuleWordSchema) });
export type ModuleWordsResponse = z.infer<typeof ModuleWordsResponseSchema>;

/** POST /api/modules/:topic/words/add: ids absent (or the body empty) = every word that is 'available'. Unknown ids are a validation error. */
export const ModuleWordsAddRequestSchema = z
  .strictObject({ ids: z.array(z.string().min(1).max(32)).max(GRAMMAR_WORDS_REQUEST_MAX).optional() })
  .default({});
export type ModuleWordsAddRequest = z.infer<typeof ModuleWordsAddRequestSchema>;

export const ModuleWordsAddResultSchema = z.object({
  /** new cards created by this call (one add batch, undoable like any add) */
  added: count(),
  /** requested words that were already in the user's words: linked to an identical existing card, or already linked */
  alreadyHad: count(),
  /** the whole vocabulary of the topic after the call */
  words: z.array(ModuleWordSchema),
});
export type ModuleWordsAddResult = z.infer<typeof ModuleWordsAddResultSchema>;

export const GrammarModuleCardSchema = z.object({
  id: z.string(),
  /** «Модуль N» */
  number: z.number().int().min(1),
  title: z.string(),
  subtitle: z.string(),
  progress: z.object({ answered: count(), total: count() }),
  /** weakest first, at most GRAMMAR_TOPIC_WEAK_MAX */
  weak: z.array(WeakFormSchema).max(GRAMMAR_TOPIC_WEAK_MAX),
  /** the module's vocabulary and the user's share of it */
  words: ModuleWordCountsSchema,
  /** the user's variant of the module (progress and weak forms are of this variant); null for a module without variants */
  variant: z.string().nullable(),
});
export type GrammarModuleCard = z.infer<typeof GrammarModuleCardSchema>;

export const GrammarTopicsResponseSchema = z.object({ topics: z.array(GrammarModuleCardSchema) });
export type GrammarTopicsResponse = z.infer<typeof GrammarTopicsResponseSchema>;

export const GrammarTopicDetailSchema = z.object({
  id: z.string(),
  number: z.number().int().min(1),
  title: z.string(),
  subtitle: z.string(),
  exercises: z.array(GrammarExerciseSchema),
  /** the reference table («Таблиця дієслів»); null for a topic without a paradigm (no table to show) */
  reference: z
    .object({
      pronouns: z.array(z.string()).length(7),
      verbs: z.array(z.object({ verb: z.string(), uk: z.string(), forms: z.array(z.string()).length(7) })),
    })
    .nullable(),
  /** the exercise the «Повторити слабкі» round works in: 'forms' when the topic has it, else 'sentences' */
  weakExercise: GrammarExerciseKindSchema,
  /** all weak forms, weakest first */
  weak: z.array(WeakFormSchema),
  /** the module's vocabulary and the user's share of it (the words themselves: GET /api/modules/:topic/words) */
  words: ModuleWordCountsSchema,
  /** the headings of the word groups of this module */
  wordGroupLabels: z.object({ verbs: z.string(), phrases: z.string(), words: z.string() }),
  /** the module's variants (режим), the default first; empty for a module without variants */
  variants: z.array(GrammarVariantSchema),
  /** the user's current variant (the exercises, counts and weak forms above are of it); null without variants */
  variant: z.string().nullable(),
});
export type GrammarTopicDetail = z.infer<typeof GrammarTopicDetailSchema>;

/** The prompt of the current item; everything a UI needs for the exercise, never the expected answer. */
export const GrammarPromptSchema = z.discriminatedUnion('exercise', [
  z.object({
    exercise: z.literal('sentences'),
    itemId: z.string(),
    /** German sentence with the gap "___" */
    de: z.string(),
    /** the verb to conjugate, shown in brackets; null for a topic without a paradigm (the word would give the answer away) */
    infinitive: z.string().nullable(),
    uk: z.string(),
    /** disambiguation for sie/Sie, e.g. "sie — вона"; null when there is none */
    hint: z.string().nullable(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('context'),
    itemId: z.string(),
    /** Ukrainian sentence; no verb */
    uk: z.string(),
    /** German frame with the gap "___", shown under the field */
    de: z.string(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('forms'),
    itemId: z.string(),
    pronoun: z.string(),
    verb: z.string(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('pictures'),
    itemId: z.string(),
    /** the drawing: one <svg> element, shown as an image (never inlined as markup) */
    svg: z.string().max(16000),
    /** what the drawing shows, in Ukrainian; never the word itself */
    alt: z.string(),
    /** the emoji of the picture, for the text-only bot */
    emoji: z.string(),
    /** Ukrainian translation of the word: the hint, shown on request */
    uk: z.string(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('clock-face'),
    itemId: z.string(),
    h: int().min(0).max(23),
    m: int().min(0).max(59),
    dayPart: DayPartSchema,
    variant: ClockVariantSchema,
    /** the time in digits 'HH:MM': the hint, shown on request */
    hint: z.string(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('set-clock'),
    itemId: z.string(),
    /** the sentence with the time in words; the time itself is the answer, so no time fields */
    de: z.string(),
    dayPart: DayPartSchema.nullable(),
    variant: ClockVariantSchema,
    /** 'time': digits */
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('register'),
    itemId: z.string(),
    /** «Es ist zwanzig Uhr vierzig.» */
    given: z.string(),
    givenVariant: ClockVariantSchema,
    dayPart: DayPartSchema.nullable(),
    /** the variant to answer in */
    variant: ClockVariantSchema,
    /** the time in digits, behind the hint */
    hint: z.string(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('timetable'),
    itemId: z.string(),
    doc: z.object({ kind: TimetableKindSchema, title: z.string(), columns: z.array(z.string()), rows: z.array(z.array(z.string())) }),
    question: z.string(),
    /** the sentence with the gap «___» the time goes in */
    gap: z.string(),
    variant: ClockVariantSchema,
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('dialogue'),
    itemId: z.string(),
    lines: z.array(z.object({ who: z.string(), de: z.string() })),
    question: z.string(),
    variant: ClockVariantSchema,
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('scene'),
    itemId: z.string(),
    addressee: ImperativeAddresseeSchema,
    /** Ukrainian addressee, e.g. «Максу (8 років)» */
    label: z.string(),
    emoji: z.string(),
    /** the Ukrainian command */
    uk: z.string(),
    /** the drawing: one <svg> element, shown as an image */
    svg: z.string().max(16000),
    alt: z.string(),
    /** «nehmen · du», behind the hint */
    hint: z.string(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('transform'),
    itemId: z.string(),
    statement: z.string(),
    /** a particle to put in («+ mal»), or null */
    particle: z.string().nullable(),
    /** the task line when the topic gives its own («Виправ помилку»); null = «Перетвори на наказ» */
    ask: z.string().nullable(),
    /** the Ukrainian translation of the sentence, behind the hint; null = none */
    uk: z.string().nullable(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('three-forms'),
    itemId: z.string(),
    verb: z.string(),
    uk: z.string(),
    /** «sehen · mal» */
    cue: z.string(),
    /** the pronoun of the current cell */
    pronoun: z.string(),
    /** the cells of the card (du, ihr, Sie; Komparativ, Superlativ; der, ein, kein, mein); `answer` only for done cells */
    cells: z.array(z.object({ itemId: z.string(), pronoun: z.string(), done: z.boolean(), answer: z.string().nullable() })).min(2).max(4),
    /** true: the cells are persons (du, ihr, Sie) and get their icons */
    persons: z.boolean(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('note'),
    itemId: z.string(),
    greeting: z.string(),
    signature: z.string(),
    /** the note, text and gaps in order; a separable verb's prefix gap has `infinitive: null` */
    parts: z.array(
      z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('text'), text: z.string() }),
        z.object({
          kind: z.literal('gap'),
          itemId: z.string().nullable(),
          infinitive: z.string().nullable(),
          state: z.enum(['done', 'current', 'pending']),
          /** the filled text of a done gap; null otherwise */
          text: z.string().nullable(),
        }),
      ]),
    ),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('word-order'),
    itemId: z.string(),
    tiles: z.array(z.string()),
    uk: z.string(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('contrast'),
    itemId: z.string(),
    /** the noun of the card, with its article */
    cue: z.string(),
    /** the Ukrainian translation of the current line, behind the hint */
    uk: z.string(),
    /** every sentence of the card; `answer` and `label` only for answered lines */
    lines: z
      .array(
        z.object({
          itemId: z.string(),
          de: z.string(),
          state: z.enum(['done', 'current', 'pending']),
          answer: z.string().nullable(),
          label: z.string().nullable(),
        }),
      )
      .min(2)
      .max(3),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('place'),
    itemId: z.string(),
    /** the drawing: one <svg> element, shown as an image */
    svg: z.string(),
    alt: z.string(),
    /** the sentence with the gap the place goes in */
    de: z.string(),
    /** the landmark with its article: its gender is given, the case is the exercise */
    noun: z.string(),
    /** the Ukrainian translation, behind the hint */
    uk: z.string(),
    answerLang: z.string(),
  }),
  z.object({
    exercise: z.literal('table'),
    /** the current cell */
    itemId: z.string(),
    verb: z.string(),
    uk: z.string(),
    /** the 7 pronoun labels, in row order */
    pronouns: z.array(z.string()).length(7),
    /** cells of the round in queue order; the current one is `itemId` */
    cells: z.array(z.object({ itemId: z.string(), pronoun: z.string(), done: z.boolean() })),
    pronoun: z.string(),
    answerLang: z.string(),
  }),
]);
export type GrammarPrompt = z.infer<typeof GrammarPromptSchema>;

export const RoundCountersSchema = z.object({ total: count(), answered: count(), correct: count(), wrong: count() });
export type RoundCountersDto = z.infer<typeof RoundCountersSchema>;

export const GrammarRoundSummarySchema = z.object({
  topic: z.string(),
  exercise: GrammarExerciseKindSchema,
  total: count(),
  answered: count(),
  correct: count(),
  wrong: count(),
  /** weak forms among this round's wrong first answers, at most GRAMMAR_SUMMARY_WEAK_MAX */
  weak: z.array(FormRefSchema).max(GRAMMAR_SUMMARY_WEAK_MAX),
});
export type GrammarRoundSummary = z.infer<typeof GrammarRoundSummarySchema>;

export const GrammarRoundStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('idle') }),
  z.object({
    status: z.literal('active'),
    topic: z.string(),
    exercise: GrammarExerciseKindSchema,
    mode: GrammarRoundModeSchema,
    /** the module variant the round was started in (a switch changes only the next round); null without variants */
    variant: z.string().nullable(),
    progress: RoundCountersSchema,
    current: GrammarPromptSchema,
  }),
  z.object({ status: z.literal('finished'), summary: GrammarRoundSummarySchema }),
]);
export type GrammarRoundState = z.infer<typeof GrammarRoundStateSchema>;

export const GrammarTopicParamsSchema = z.object({ topic: z.string().min(1).max(64) });
export type GrammarTopicParams = z.infer<typeof GrammarTopicParamsSchema>;

export const GrammarStartRoundRequestSchema = z.object({
  topic: z.string().min(1).max(64),
  exercise: GrammarExerciseKindSchema,
  /** absent = 'continue' */
  mode: GrammarRoundModeSchema.optional(),
});
export type GrammarStartRoundRequest = z.infer<typeof GrammarStartRoundRequestSchema>;

export const GrammarAnswerRequestSchema = z.object({ itemId: z.string().min(1).max(32), answer: z.string().max(MAX_ANSWER_LENGTH) });
export type GrammarAnswerRequest = z.infer<typeof GrammarAnswerRequestSchema>;

export const GrammarRevealRequestSchema = z.object({ itemId: z.string().min(1).max(32) });
export type GrammarRevealRequest = z.infer<typeof GrammarRevealRequestSchema>;

/** POST /api/modules/:topic/variant: the variant (режим) of the module for the user, on both surfaces. */
export const GrammarVariantRequestSchema = z.object({ variant: z.string().min(1).max(32) });
export type GrammarVariantRequest = z.infer<typeof GrammarVariantRequestSchema>;

const hourSchema = () => int().min(0).max(23);
const minuteSchema = () => int().min(0).max(59);

/** The time of a clock item after the verdict: both phrasings and, for «Постав годинник», the learner's time. */
export const GrammarTimeDetailSchema = z.object({
  /** 'HH:MM' */
  digital: z.string(),
  h: hourSchema(),
  m: minuteSchema(),
  /** null: the time has no standard informal phrase (11:07) */
  informal: z.string().nullable(),
  official: z.string(),
  /** the variant the item asked */
  variant: ClockVariantSchema,
  /** set-clock: the time the learner typed (the ghost hands); null otherwise or when it did not parse */
  typed: z.object({ h: hourSchema(), m: minuteSchema() }).nullable(),
});

/** What a verdict shows beyond the expected answer: the time of a clock item, the row of a timetable, the decisive line. */
export const GrammarAnswerDetailSchema = z.object({
  time: GrammarTimeDetailSchema.nullable(),
  /** timetable: the row the answer is in */
  row: int().nullable(),
  /** dialogue: the line that decides the answer */
  decisive: int().nullable(),
  /** dialogue: the other times ('HH:MM'), the traps */
  distractors: z.array(z.string()),
});
export type GrammarAnswerDetail = z.infer<typeof GrammarAnswerDetailSchema>;

export const GrammarAnswerResultSchema = z.object({
  itemId: z.string(),
  /** retry: a soft reject (digits in a words exercise …): nothing was recorded, `why` says what to change, `expected` is '' */
  verdict: z.enum(['correct', 'wrong', 'retry']),
  /** true for «Не знаю» (verdict is then 'wrong') */
  revealed: z.boolean(),
  /** the expected form, exactly as in the table */
  expected: z.string(),
  /** «Чому» line */
  why: z.string(),
  /** the answer was correct only after ae/oe/ue/ss folding */
  transliterated: z.boolean(),
  /** GRAMMAR_COPY hint for another form of the paradigm or another verb, or for the prefix; null when there is none */
  otherFormHint: z.string().nullable(),
  /** «ihr möchtet — ви хотіли б» (formTranslationOf) for «Форми» and the table cells, after any verdict; null otherwise */
  formTranslation: z.string().nullable(),
  /** a right answer with a remark (a regional form); null otherwise */
  note: z.string().nullable(),
  /** the time / row / decisive line of a clock item; null for the other kinds and for a retry */
  detail: GrammarAnswerDetailSchema.nullable(),
  state: GrammarRoundStateSchema,
});
export type GrammarAnswerResult = z.infer<typeof GrammarAnswerResultSchema>;

export const GrammarStopResultSchema = z.object({
  /** false when there was no active round */
  stopped: z.boolean(),
  summary: GrammarRoundSummarySchema.nullable(),
  /** always status 'idle' */
  state: GrammarRoundStateSchema,
});
export type GrammarStopResult = z.infer<typeof GrammarStopResultSchema>;
