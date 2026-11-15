// DTO builders for the web tests: complete, valid objects with overridable fields.
import type {
  AddCardsResult,
  AnswerOutcome,
  AnswerResult,
  CardDto,
  CardPage,
  DayStat,
  GrammarAnswerResult,
  GrammarModuleCard,
  GrammarPrompt,
  GrammarRoundState,
  GrammarRoundSummary,
  GrammarTopicDetail,
  LastAdd,
  MeResponse,
  ModuleWordDto,
  Question,
  SessionCounters,
  Stats,
  TrainingCounts,
  TrainingState,
  UserDto,
  WeakFormDto,
} from '@words/core';

export const user: UserDto = { id: 7, firstName: 'Test', username: 'tester', foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' };

export const me: MeResponse = { user, settings: { mode: 'random' } };

export const counts = (over: Partial<TrainingCounts> = {}): TrainingCounts => ({ total: 12, due: 3, fresh: 5, ...over });

export const session = (over: Partial<SessionCounters> = {}): SessionCounters => ({
  answered: 0,
  correct: 0,
  almost: 0,
  wrong: 0,
  startedAt: 1_700_000_000_000,
  ...over,
});

/** A question that shows German and expects Ukrainian. */
export const question = (over: Partial<Question> = {}): Question => ({
  id: 'q000000001',
  cardId: 41,
  direction: 'foreign_to_native',
  prompt: 'der Hund',
  promptLang: 'de',
  answerLang: 'uk',
  tier: 'new',
  practiceStarted: false,
  askedAt: 1_700_000_000_000,
  ...over,
});

/** A question that shows Ukrainian and expects German (the helper keys appear). */
export const reverseQuestion = (over: Partial<Question> = {}): Question =>
  question({ id: 'q000000002', cardId: 42, direction: 'native_to_foreign', prompt: 'кішка', promptLang: 'uk', answerLang: 'de', ...over });

export const idle = (over: Partial<TrainingCounts> = {}): TrainingState => ({ status: 'idle', counts: counts(over) });

export const asking = (q: Question = question(), counters: Partial<SessionCounters> = {}): TrainingState => ({
  status: 'asking',
  question: q,
  session: session(counters),
  counts: counts(),
});

/** The outcome of answering `q`; a correct answer unless overridden. */
export const outcome = (q: Question, over: Partial<AnswerOutcome> = {}): AnswerOutcome => ({
  questionId: q.id,
  cardId: q.cardId,
  direction: q.direction,
  prompt: q.prompt,
  expected: q.direction === 'foreign_to_native' ? 'собака' : 'die Katze',
  answerLang: q.answerLang,
  answer: q.direction === 'foreign_to_native' ? 'собака' : 'die Katze',
  verdict: 'correct',
  revealed: false,
  reason: null,
  transliterated: false,
  articleMismatch: false,
  umlautMissing: false,
  dictionaryForm: null,
  confusedWith: null,
  alsoAccepted: [],
  boxBefore: 0,
  boxAfter: 1,
  accepted: false,
  ...over,
});

export const answerResult = (answered: Question, next: TrainingState, over: Partial<AnswerOutcome> = {}, replayed = false): AnswerResult => ({
  outcome: outcome(answered, over),
  state: next,
  replayed,
});

export const card = (over: Partial<CardDto> = {}): CardDto => ({
  id: 41,
  foreign: 'der Hund',
  native: 'собака',
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  progress: { foreign_to_native: null, native_to_foreign: null },
  stage: 'new',
  ...over,
});

/** One page of the word list; `total` is the number of items unless overridden. */
export const cardPage = (items: CardDto[], over: Partial<CardPage> = {}): CardPage => ({
  items,
  total: items.length,
  offset: 0,
  limit: 30,
  query: '',
  ...over,
});

/** The result of an add; nothing added, nothing wrong, unless overridden. */
export const addResult = (over: Partial<AddCardsResult> = {}): AddCardsResult => ({
  added: [],
  duplicates: [],
  errors: [],
  batchId: null,
  undoableUntil: null,
  ...over,
});

/** The latest add batch, made a minute ago and undoable for another fourteen. */
export const lastAdd = (over: Partial<LastAdd> = {}): LastAdd => ({
  batchId: 9,
  count: 3,
  createdAt: Date.now() - 60_000,
  undoableUntil: Date.now() + 14 * 60_000,
  ...over,
});

export const dayStat = (day: string, over: Partial<DayStat> = {}): DayStat => ({ day, answers: 0, correct: 0, almost: 0, wrong: 0, ...over });

/** A week that ends on Wednesday 2026-10-14 (the first entry is a Thursday). */
export const WEEK_DAYS = ['2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11', '2026-10-12', '2026-10-13', '2026-10-14'] as const;

/** Statistics of a user who has been learning for a while. */
export const stats = (over: Partial<Stats> = {}): Stats => ({
  totalCards: 120,
  stages: { new: 60, learning: 41, learned: 19 },
  due: 12,
  fresh: 20,
  today: dayStat('2026-10-14', { answers: 12, correct: 9, almost: 2, wrong: 1 }),
  week: [
    dayStat('2026-10-08', { answers: 4, correct: 4 }),
    dayStat('2026-10-09'),
    dayStat('2026-10-10', { answers: 24, correct: 20, almost: 1, wrong: 3 }),
    dayStat('2026-10-11', { answers: 6, correct: 5, wrong: 1 }),
    dayStat('2026-10-12'),
    dayStat('2026-10-13', { answers: 3, correct: 3 }),
    dayStat('2026-10-14', { answers: 12, correct: 9, almost: 2, wrong: 1 }),
  ],
  streakDays: 2,
  allTime: { answers: 340, correct: 279, almost: 21, wrong: 40 },
  accuracy: 82,
  ...over,
});

/** Statistics of a user who has not answered anything yet (and owns no cards). */
export const emptyStats = (): Stats =>
  stats({
    totalCards: 0,
    stages: { new: 0, learning: 0, learned: 0 },
    due: 0,
    fresh: 0,
    today: dayStat('2026-10-14'),
    week: WEEK_DAYS.map((day) => dayStat(day)),
    streakDays: 0,
    allTime: { answers: 0, correct: 0, almost: 0, wrong: 0 },
    accuracy: null,
  });

// ───────────── learning modules ─────────────

/** A weak form of module 1: «dürfen · ihr», three attempts, two of them wrong. */
export const weakForm = (over: Partial<WeakFormDto> = {}): WeakFormDto => ({
  formKey: 'dürfen:4',
  verb: 'dürfen',
  p: 4,
  pronoun: 'ihr',
  label: 'dürfen · ihr',
  form: 'dürft',
  attempts: 3,
  wrong: 2,
  lastWrong: true,
  ...over,
});

/** The module card of the list: Модуль 1 · Модальні дієслова, 3 з 10, one weak form. */
export const moduleCard = (over: Partial<GrammarModuleCard> = {}): GrammarModuleCard => ({
  id: 'modal-verbs',
  number: 1,
  title: 'Модальні дієслова',
  subtitle: 'Können · wollen · müssen · sollen · dürfen · mögen · möchten',
  progress: { answered: 3, total: 10 },
  weak: [weakForm()],
  words: { total: 42, added: 0, learned: 0 },
  variant: null,
  ...over,
});

/** The module card of haben und sein (module 2): no weak forms, 34 words, none added yet. */
export const habenSeinCard = (over: Partial<GrammarModuleCard> = {}): GrammarModuleCard => ({
  id: 'haben-sein',
  number: 2,
  title: 'haben і sein',
  subtitle: 'Haben · sein',
  progress: { answered: 0, total: 98 },
  weak: [],
  words: { total: 34, added: 0, learned: 0 },
  variant: null,
  ...over,
});

/** One word of a module: «können — могти» in the verbs group, available unless told otherwise. */
export const moduleWord = (over: Partial<ModuleWordDto> = {}): ModuleWordDto => ({
  id: 'mv-w-000',
  de: 'können',
  uk: 'могти',
  group: 'verbs',
  note: null,
  status: 'available',
  ...over,
});

const MODAL_ROWS = [
  { verb: 'können', uk: 'могти', forms: ['kann', 'kannst', 'kann', 'können', 'könnt', 'können', 'können'] },
  { verb: 'wollen', uk: 'хотіти', forms: ['will', 'willst', 'will', 'wollen', 'wollt', 'wollen', 'wollen'] },
  { verb: 'müssen', uk: 'мусити', forms: ['muss', 'musst', 'muss', 'müssen', 'müsst', 'müssen', 'müssen'] },
  { verb: 'sollen', uk: 'мати (повинен)', forms: ['soll', 'sollst', 'soll', 'sollen', 'sollt', 'sollen', 'sollen'] },
  { verb: 'dürfen', uk: 'мати дозвіл', forms: ['darf', 'darfst', 'darf', 'dürfen', 'dürft', 'dürfen', 'dürfen'] },
  { verb: 'mögen', uk: 'любити', forms: ['mag', 'magst', 'mag', 'mögen', 'mögt', 'mögen', 'mögen'] },
  { verb: 'möchten', uk: 'хотів би', forms: ['möchte', 'möchtest', 'möchte', 'möchten', 'möchtet', 'möchten', 'möchten'] },
];

/** The topic page: four exercises, the reference table, one weak form. */
export const topicDetail = (over: Partial<GrammarTopicDetail> = {}): GrammarTopicDetail => ({
  id: 'modal-verbs',
  number: 1,
  title: 'Модальні дієслова',
  subtitle: 'Können · wollen · müssen · sollen · dürfen · mögen · möchten',
  exercises: [
    { kind: 'sentences', title: 'Речення', description: 'Дієслово в реченні, 196 речень', emoji: null, total: 196, answered: 3, done: false, mistakes: 0 },
    { kind: 'context', title: 'Контекст', description: 'Обери дієслово за змістом', emoji: null, total: 125, answered: 0, done: false, mistakes: 0 },
    { kind: 'table', title: 'Таблиця', description: 'Заповни таблицю по одному дієслову', emoji: null, total: 49, answered: 0, done: false, mistakes: 0 },
    { kind: 'forms', title: 'Форми', description: 'Швидко: du + müssen → musst', emoji: null, total: 343, answered: 0, done: false, mistakes: 0 },
  ],
  reference: { pronouns: ['ich', 'du', 'er/sie/es', 'wir', 'ihr', 'sie', 'Sie'], verbs: MODAL_ROWS },
  weakExercise: 'forms',
  weak: [weakForm()],
  words: { total: 42, added: 0, learned: 0 },
  wordGroupLabels: { verbs: 'Модальні дієслова', phrases: 'Вирази', words: 'Слова' },
  variants: [],
  variant: null,
  ...over,
});

/** A sentence prompt of the sentences exercise: the German with its gap, the infinitive in brackets, the Ukrainian. */
export const sentencePrompt = (itemId: string, over: Partial<Extract<GrammarPrompt, { exercise: 'sentences' }>> = {}): GrammarPrompt => ({
  exercise: 'sentences',
  itemId,
  de: 'Ich ___ heute nicht kommen.',
  infinitive: 'können',
  uk: 'Я сьогодні не можу прийти.',
  hint: null,
  answerLang: 'de',
  ...over,
});

/** A context prompt: the Ukrainian sentence is the prompt, the German frame is under the field. */
export const contextPrompt = (itemId: string): GrammarPrompt => ({
  exercise: 'context',
  itemId,
  uk: 'Тут не можна паркуватися.',
  de: 'Man ___ hier nicht parken.',
  answerLang: 'de',
});

/** A round in progress with its current prompt; two items, one answered, unless told otherwise. */
export const activeRound = (
  current: GrammarPrompt,
  over: Partial<Extract<GrammarRoundState, { status: 'active' }>> = {},
): GrammarRoundState => ({
  status: 'active',
  topic: 'modal-verbs',
  exercise: current.exercise,
  mode: 'continue',
  variant: null,
  progress: { total: 2, answered: 0, correct: 0, wrong: 0 },
  current,
  ...over,
});

/** The summary of a finished round: one right of two. */
export const grammarSummary = (over: Partial<GrammarRoundSummary> = {}): GrammarRoundSummary => ({
  topic: 'modal-verbs',
  exercise: 'sentences',
  total: 2,
  answered: 2,
  correct: 1,
  wrong: 1,
  weak: [],
  ...over,
});

/** The verdict of an answer to `itemId`; right and «Чому» from the module 1 content unless told otherwise. */
export const grammarResult = (itemId: string, state: GrammarRoundState, over: Partial<GrammarAnswerResult> = {}): GrammarAnswerResult => ({
  itemId,
  verdict: 'correct',
  revealed: false,
  expected: 'kann',
  why: 'können — вміння або можливість.',
  transliterated: false,
  otherFormHint: null,
  formTranslation: null,
  note: null,
  detail: null,
  state,
  ...over,
});
