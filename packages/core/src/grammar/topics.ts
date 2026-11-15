// Topic registry: the content of every grammar module, the item lookup and the expected answers.
// A topic owns its paradigm (verbs with forms and «Чому» lines, pronoun labels) or, when it has none, its lexicon
// (words with «Чому» lines and pictures); every helper that reads a form takes the verbs of the topic it works on, so no
// topic is a special case.
import { pluralUk } from '../copy';
import { pronounLabel } from './copy';
import { HABEN_SEIN_CONTEXT, HABEN_SEIN_PRONOUN_LABELS, HABEN_SEIN_SENTENCES, HABEN_SEIN_VERBS } from './content/haben-sein';
import { HABEN_SEIN_WORDS } from './content/haben-sein-words';
import { MODAL_CONTEXT, MODAL_PRONOUN_LABELS, MODAL_SENTENCES, MODAL_VERBS } from './content/modal-verbs';
import { MODAL_WORDS } from './content/modal-words';
import { MODULE_WORD_SPLIT_LEGACY_UK } from './content/module-word-splits';
import { SEPARABLE_CONTEXT, SEPARABLE_PRONOUN_LABELS, SEPARABLE_SENTENCES, SEPARABLE_VERBS } from './content/separable-verbs';
import { SEPARABLE_WORDS } from './content/separable-words';
import { EMOTION_LEXICON, EMOTION_PICTURES, EMOTION_SENTENCES } from './content/emotions';
import { EMOTION_WORDS } from './content/emotions-words';
import { CLOCK_WORDS } from './content/clock-words';
import { IMPERATIVE_PRONOUN_LABELS } from './content/imperative';
import { IMPERATIVE_WORDS } from './content/imperative-words';
import { buildClockItems } from './clock/items';
import { CASE_LABELS, buildCaseItems, describeCaseForm } from './cases/items';
import { COMPARISON_WORDS } from './content/comparison';
import { CASE_WORDS } from './content/cases';
import { TWO_WAY_WORDS } from './content/two-way';
import { buildTwoWayItems, describeTwoWayForm } from './two-way/items';
import { PREP_WORDS } from './content/prepositions';
import {
  COMPARISON_LABELS, buildComparisonItems, buildPrepositionItems, describeComparisonForm, describePrepositionForm,
} from './drills';
import { describeClockForm } from './clock/patterns';
import { IMPERATIVE_VERB_ROWS, buildImperativeItems } from './imperative/items';
import { GRAMMAR_COPY } from './copy';
import type {
  GrammarContextRow, GrammarExerciseDef, GrammarExerciseKind, GrammarExpectation, GrammarItem, GrammarSentenceRow, GrammarTopic,
  GrammarVariantDef, GrammarVerbRow, LexiconRow, ModuleWord, ModuleWordGroup, ModuleWordSplit, PictureRow, WordSentenceRow,
} from './types';

/** The variants of «Години»: the everyday register first (the default), then the 24-hour one. */
export const CLOCK_VARIANTS: readonly GrammarVariantDef[] = [
  { id: 'informal', label: 'Розмовний', emoji: '💬', description: 'Viertel vor zwölf' },
  { id: 'official', label: 'Офіційний', emoji: '🕐', description: 'elf Uhr fünfundvierzig' },
];

/** The kinds of modules 1–4: their titles and descriptions are built here; every later kind is described by its topic. */
const CLASSIC_KINDS: ReadonlySet<GrammarExerciseKind> = new Set<GrammarExerciseKind>(['sentences', 'context', 'table', 'forms', 'pictures']);

export const formKeyOf = (verb: string, p: number): string => `${verb}:${p}`;

/** Splits a form key back into verb and pronoun index. */
export function parseFormKey(formKey: string): { verb: string; p: number } {
  const at = formKey.lastIndexOf(':');
  return { verb: formKey.slice(0, at), p: Number(formKey.slice(at + 1)) };
}

/**
 * The content of one topic as its content files give it. Item ids are "<idPrefix>-s-000" (sentences), "-c-" (context),
 * "-t-<verb>-<p>" (table), "-f-<verb>-<p>" (forms), "-p-000" (pictures). A topic has either verbs (a paradigm: the
 * sentences and the context are about forms) or a lexicon (the sentences and the pictures are about words).
 */
interface TopicSource {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  idPrefix: string;
  /** the exercises of the topic, in menu order; items are built for these kinds only */
  exercises: readonly GrammarExerciseKind[];
  pronounLabels: readonly string[];
  verbs: readonly GrammarVerbRow[];
  /** paradigm topics: the sentences with a form to type */
  sentences?: readonly GrammarSentenceRow[];
  context?: readonly GrammarContextRow[];
  /** lexicon topics: the sentences with a word to type */
  wordSentences?: readonly WordSentenceRow[];
  pictures?: readonly PictureRow[];
  lexicon?: readonly LexiconRow[];
  words: readonly ModuleWord[];
  wordGroupLabels: Readonly<Record<ModuleWordGroup, string>>;
  /** the description of the «Форми» exercise, an example: «Швидко: du + müssen → musst» */
  formsDescription?: string;
  /**
   * the title and description of every kind beyond modules 1–4 (required for each such kind the topic lists); a topic
   * that builds its items may also name a kind of modules 1–4 itself, with the emoji of its bot button
   */
  exerciseDefs?: Partial<Record<GrammarExerciseKind, { title: string; description: string; emoji?: string }>>;
  /** the module's variants (режим), first = default */
  variants?: readonly GrammarVariantDef[];
  /** the API sends the 7-column reference table; default: a paradigm with 7 pronoun labels */
  reference?: boolean;
  /** the exercise of «Повторити слабкі»; default: 'forms' when listed, else 'sentences' */
  weakExercise?: GrammarExerciseKind;
  /** the items of the kinds beyond modules 1–4 (generated or built from the topic's own content) */
  build?: () => GrammarItem[];
  /** the weak-form label and example of (verb, p); default: the paradigm form or the lexicon word */
  describeForm?: (verb: string, p: number) => { label: string; form: string };
}

function exercisesOf(src: TopicSource, paradigm: boolean): GrammarExerciseDef[] {
  return src.exercises.map((kind): GrammarExerciseDef => {
    const def = src.exerciseDefs?.[kind];
    if (def !== undefined) return { kind, title: def.title, description: def.description, ...(def.emoji === undefined ? {} : { emoji: def.emoji }) };
    if (!CLASSIC_KINDS.has(kind)) throw new Error(`topic ${src.id} lists ${kind} without an exercise def`);
    switch (kind) {
      case 'sentences': {
        const n = (src.sentences ?? src.wordSentences ?? []).length;
        const what = paradigm ? 'Дієслово' : 'Слово';
        return { kind, title: 'Речення', description: `${what} в реченні, ${n} ${pluralUk(n, ['речення', 'речення', 'речень'])}` };
      }
      case 'context':
        return { kind, title: 'Контекст', description: 'Обери дієслово за змістом' };
      case 'table':
        return { kind, title: 'Таблиця', description: 'Заповни таблицю по одному дієслову' };
      case 'forms':
        if (src.formsDescription === undefined) throw new Error(`topic ${src.id} lists forms without a description`);
        return { kind, title: 'Форми', description: src.formsDescription };
      case 'pictures':
        return { kind, title: 'Картинки', description: 'Подивись на малюнок і напиши слово' };
      default:
        throw new Error(`unreachable kind ${kind}`);
    }
  });
}

function itemsOf(src: TopicSource): GrammarItem[] {
  const paradigm = src.verbs.length > 0;
  const listed = new Set<GrammarExerciseKind>(src.exercises);
  // A content array of an exercise the topic does not list would be an unreachable exercise: fail loudly.
  // (the table and the forms are built only when listed, so a paradigm without them is fine)
  const provided: ReadonlyArray<[GrammarExerciseKind, readonly unknown[] | undefined]> = [['context', src.context], ['pictures', src.pictures]];
  for (const [kind, content] of provided) {
    if (content !== undefined && content.length > 0 && !listed.has(kind)) throw new Error(`topic ${src.id} has ${kind} items but does not list them`);
  }
  // (a topic that builds its items may list the context: its items come from the build, not from a paradigm)
  const builtContext = src.build !== undefined && src.context === undefined;
  if (!paradigm && (listed.has('table') || listed.has('forms') || (listed.has('context') && !builtContext) || src.sentences !== undefined)) {
    throw new Error(`topic ${src.id} lists paradigm exercises without verbs`);
  }
  if (paradigm && src.wordSentences !== undefined) throw new Error(`topic ${src.id} has word sentences and verbs`);

  const rowOf = (inf: string): GrammarVerbRow => {
    const row = src.verbs.find((v) => v.inf === inf);
    if (!row) throw new Error(`unknown verb ${inf} in ${src.id}`);
    return row;
  };
  const lexiconOf = (word: string): LexiconRow => {
    const row = (src.lexicon ?? []).find((l) => l.word === word);
    if (!row) throw new Error(`unknown word ${word} in ${src.id}`);
    return row;
  };
  const serial = (i: number): string => String(i).padStart(3, '0');
  const items: GrammarItem[] = [];

  if (paradigm) {
    (src.sentences ?? []).forEach((s, i) => {
      items.push({
        id: `${src.idPrefix}-s-${serial(i)}`, exercise: 'sentences', verb: s.verb, p: s.p, formKey: formKeyOf(s.verb, s.p),
        why: rowOf(s.verb).why, answer: formOf(src.verbs, s.verb, s.p), alternatives: [], de: s.de, uk: s.uk, hint: s.hint ?? null,
      });
    });
    (src.context ?? []).forEach((c, i) => {
      items.push({
        id: `${src.idPrefix}-c-${serial(i)}`, exercise: 'context', verb: c.verb, p: c.p, formKey: formKeyOf(c.verb, c.p),
        why: c.why, answer: formOf(src.verbs, c.verb, c.p), alternatives: c.accept.map((v) => formOf(src.verbs, v, c.p)),
        uk: c.uk, de: c.de, accept: c.accept,
      });
    });
    if (listed.has('table')) src.verbs.forEach((v, vi) => {
      for (let p = 0; p < 7; p++) {
        items.push({
          id: `${src.idPrefix}-t-${vi}-${p}`, exercise: 'table', verb: v.inf, p, formKey: formKeyOf(v.inf, p), why: v.why,
          answer: formOf(src.verbs, v.inf, p), alternatives: [],
        });
      }
    });
    if (listed.has('forms')) src.verbs.forEach((v, vi) => {
      for (let p = 0; p < 7; p++) {
        items.push({
          id: `${src.idPrefix}-f-${vi}-${p}`, exercise: 'forms', verb: v.inf, p, formKey: formKeyOf(v.inf, p), why: v.why,
          answer: formOf(src.verbs, v.inf, p), alternatives: [],
        });
      }
    });
  } else {
    (src.wordSentences ?? []).forEach((s, i) => {
      if (s.answer !== s.word) throw new Error(`sentence ${i} of ${src.id} takes ${s.answer}, not its word ${s.word}`);
      items.push({
        id: `${src.idPrefix}-s-${serial(i)}`, exercise: 'sentences', verb: s.word, p: 0, formKey: formKeyOf(s.word, 0),
        why: lexiconOf(s.word).why, answer: s.answer, alternatives: [], de: s.de, uk: s.uk, hint: null,
      });
    });
    (src.pictures ?? []).forEach((pic, i) => {
      items.push({
        id: `${src.idPrefix}-p-${serial(i)}`, exercise: 'pictures', verb: pic.word, p: 0, formKey: formKeyOf(pic.word, 0),
        why: lexiconOf(pic.word).why, answer: pic.word, alternatives: [...pic.alternatives], uk: pic.uk, alt: pic.alt,
        emoji: pic.emoji, svg: pic.svg,
      });
    });
  }

  for (const item of src.build?.() ?? []) {
    if (!listed.has(item.exercise)) throw new Error(`topic ${src.id} builds ${item.exercise} items but does not list them`);
    if (!item.id.startsWith(`${src.idPrefix}-`)) throw new Error(`item ${item.id} of ${src.id} lacks the prefix ${src.idPrefix}`);
    items.push(item);
  }

  for (const kind of src.exercises) {
    if (!items.some((item) => item.exercise === kind)) throw new Error(`topic ${src.id} lists ${kind} without items`);
  }
  return items;
}

function topicOf(src: TopicSource): GrammarTopic {
  const paradigm = src.verbs.length > 0;
  const weakExercise = src.weakExercise ?? (src.exercises.includes('forms') ? 'forms' : 'sentences');
  if (!src.exercises.includes(weakExercise)) throw new Error(`topic ${src.id}: the weak exercise ${weakExercise} is not listed`);
  const custom = src.describeForm;
  const describeForm = (verb: string, p: number): { pronoun: string; label: string; form: string } => {
    if (custom !== undefined) return { pronoun: '', ...custom(verb, p) };
    if (!paradigm) return { pronoun: '', label: verb, form: verb };
    const pronoun = pronounLabel(p, src.pronounLabels);
    return { pronoun, label: GRAMMAR_COPY.formLabel(verb, pronoun), form: formOf(src.verbs, verb, p) };
  };
  return {
    id: src.id,
    variants: src.variants ?? [],
    describeForm,
    reference: src.reference ?? (paradigm && src.pronounLabels.length === 7),
    number: src.number,
    title: src.title,
    subtitle: src.subtitle,
    exercises: exercisesOf(src, paradigm),
    paradigm,
    weakExercise,
    verbs: src.verbs,
    pronounLabels: src.pronounLabels,
    items: itemsOf(src),
    words: src.words,
    wordGroupLabels: src.wordGroupLabels,
  };
}

const MODULES: readonly TopicSource[] = [
  {
    id: 'modal-verbs',
    number: 1,
    title: 'Модальні дієслова',
    subtitle: 'Können · wollen · müssen · …',
    idPrefix: 'mv',
    exercises: ['sentences', 'context', 'table', 'forms'],
    pronounLabels: MODAL_PRONOUN_LABELS,
    verbs: MODAL_VERBS,
    sentences: MODAL_SENTENCES,
    context: MODAL_CONTEXT,
    words: MODAL_WORDS,
    wordGroupLabels: { verbs: 'Модальні дієслова', phrases: 'Вирази', words: 'Слова' },
    formsDescription: 'Швидко: du + müssen → musst',
  },
  {
    id: 'haben-sein',
    number: 2,
    title: 'haben і sein',
    subtitle: 'Haben · sein',
    idPrefix: 'hs',
    exercises: ['sentences', 'context', 'table', 'forms'],
    pronounLabels: HABEN_SEIN_PRONOUN_LABELS,
    verbs: HABEN_SEIN_VERBS,
    sentences: HABEN_SEIN_SENTENCES,
    context: HABEN_SEIN_CONTEXT,
    words: HABEN_SEIN_WORDS,
    wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Слова' },
    formsDescription: 'Швидко: du + haben → hast',
  },
  {
    id: 'separable-verbs',
    number: 3,
    title: 'Відокремлювані дієслова',
    subtitle: 'Aufstehen · anrufen · abfahren · …',
    idPrefix: 'tv',
    exercises: ['sentences', 'context', 'table', 'forms'],
    pronounLabels: SEPARABLE_PRONOUN_LABELS,
    verbs: SEPARABLE_VERBS,
    sentences: SEPARABLE_SENTENCES,
    context: SEPARABLE_CONTEXT,
    words: SEPARABLE_WORDS,
    wordGroupLabels: { verbs: 'Відокремлювані дієслова', phrases: 'Вирази', words: 'Слова' },
    formsDescription: 'Швидко: du + aufstehen → stehst auf',
  },
  {
    id: 'emotions',
    number: 4,
    title: 'Емоції та стани',
    subtitle: 'müde · glücklich · Hunger haben · …',
    idPrefix: 'em',
    exercises: ['sentences', 'pictures'],
    pronounLabels: [],
    verbs: [],
    wordSentences: EMOTION_SENTENCES,
    pictures: EMOTION_PICTURES,
    lexicon: EMOTION_LEXICON,
    words: EMOTION_WORDS,
    wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Прикметники' },
  },
  {
    id: 'clock',
    number: 5,
    title: 'Години',
    subtitle: 'Wie spät ist es? · halb · Viertel · Uhr',
    idPrefix: 'uz',
    exercises: ['clock-face', 'set-clock', 'register', 'timetable', 'dialogue'],
    pronounLabels: [],
    verbs: [],
    variants: CLOCK_VARIANTS,
    weakExercise: 'clock-face',
    reference: false,
    build: buildClockItems,
    describeForm: describeClockForm,
    words: CLOCK_WORDS,
    wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Слова' },
    exerciseDefs: {
      'clock-face': { title: 'Годинник', description: 'Подивись на стрілки й напиши час словами' },
      'set-clock': { title: 'Постав годинник', description: 'Прочитай час і напиши його цифрами' },
      register: { title: 'Офіційно ↔ розмовно', description: 'Перетвори час в інший формат' },
      timetable: { title: 'Розклад', description: 'Знайди час у розкладі й напиши словами' },
      dialogue: { title: 'Діалог з пасткою', description: 'Який час остаточний? Не попадись на пастку' },
    },
  },
  {
    id: 'imperative',
    number: 6,
    title: 'Імператив',
    subtitle: 'Nimm! · Nehmt! · Nehmen Sie!',
    idPrefix: 'im',
    exercises: ['scene', 'transform', 'three-forms', 'note', 'word-order'],
    pronounLabels: IMPERATIVE_PRONOUN_LABELS,
    verbs: IMPERATIVE_VERB_ROWS,
    reference: false,
    weakExercise: 'three-forms',
    build: buildImperativeItems,
    words: IMPERATIVE_WORDS,
    wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Слова' },
    exerciseDefs: {
      scene: { title: 'Хто перед тобою?', description: 'Подивись, до кого звертаються, і скажи наказ' },
      transform: { title: 'Скажи як наказ', description: 'Du nimmst … → Nimm …!' },
      'three-forms': { title: 'Три форми', description: 'du · ihr · Sie: Sieh mal! Seht mal! Sehen Sie mal!' },
      note: { title: 'Записка', description: 'Допиши наказ у записці — кому вона?' },
      'word-order': { title: 'Збери наказ', description: 'Розстав слова в правильному порядку' },
    },
  },
  {
    id: 'prepositions',
    number: 7,
    title: 'Прийменники',
    subtitle: 'mit · für · zum · beim · …',
    idPrefix: 'pr',
    exercises: ['sentences', 'context', 'transform'],
    pronounLabels: [],
    verbs: [],
    reference: false,
    build: buildPrepositionItems,
    describeForm: describePrepositionForm,
    words: PREP_WORDS,
    wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Прийменники' },
    exerciseDefs: {
      sentences: { title: 'Артикль', description: 'mit ___ Bus → dem: Akkusativ чи Dativ?', emoji: '🔤' },
      context: { title: 'Прийменник', description: 'aus чи von, bei чи zu? Обери за змістом', emoji: '🧭' },
      transform: { title: 'Виправ помилку', description: 'mit den Bruder → mit dem Bruder', emoji: '🛠' },
    },
  },
  {
    id: 'comparison',
    number: 8,
    title: 'Порівняння',
    subtitle: 'alt · älter · am ältesten',
    idPrefix: 'cp',
    exercises: ['three-forms', 'sentences', 'context', 'transform'],
    pronounLabels: COMPARISON_LABELS,
    verbs: [],
    reference: false,
    weakExercise: 'three-forms',
    build: buildComparisonItems,
    describeForm: describeComparisonForm,
    words: COMPARISON_WORDS,
    wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Прикметники' },
    exerciseDefs: {
      'three-forms': { title: 'Форми', description: 'alt → älter → am ältesten', emoji: '📈' },
      sentences: { title: 'Порівняй', description: 'Er ist ___ (groß) als ich → größer', emoji: '⚖️' },
      context: { title: 'Переклади', description: 'Українське речення підкаже прикметник', emoji: '🔀' },
      transform: { title: 'Виправ помилку', description: 'mehr groß → größer', emoji: '🛠' },
    },
  },
  {
    id: 'cases',
    number: 9,
    title: 'Відмінки',
    subtitle: 'der · den · dem · einen · meinem',
    idPrefix: 'cs',
    exercises: ['three-forms', 'contrast', 'sentences', 'context', 'transform'],
    pronounLabels: CASE_LABELS,
    verbs: [],
    reference: false,
    weakExercise: 'three-forms',
    build: buildCaseItems,
    describeForm: describeCaseForm,
    words: CASE_WORDS,
    wordGroupLabels: { verbs: 'Дієслова з Dativ', phrases: 'Питання', words: 'Слова' },
    exerciseDefs: {
      'three-forms': { title: 'Таблиця', description: 'Akkusativ · der Tisch → den, einen, keinen, meinen', emoji: '📋' },
      contrast: { title: 'Три відмінки', description: 'Той самий іменник: Wer? Wen? Wem?', emoji: '🔺' },
      sentences: { title: 'Артикль', description: 'Ich helfe ___ Frau → der: який відмінок?', emoji: '🔤' },
      context: { title: 'Кому що?', description: 'Два пропуски: Ich gebe dem Kind einen Ball', emoji: '🎁' },
      transform: { title: 'Виправ помилку', description: 'Ich helfe den Mann → dem Mann', emoji: '🛠' },
    },
  },
  {
    id: 'two-way',
    number: 10,
    title: 'Wo чи Wohin?',
    subtitle: 'auf den Tisch · auf dem Tisch',
    idPrefix: 'wp',
    exercises: ['place', 'contrast', 'context', 'word-order', 'transform', 'sentences'],
    pronounLabels: [],
    verbs: [],
    reference: false,
    weakExercise: 'sentences',
    build: buildTwoWayItems,
    describeForm: describeTwoWayForm,
    words: TWO_WAY_WORDS,
    wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Прийменники' },
    exerciseDefs: {
      place: { title: 'Картинка', description: 'Малюнок дає прийменник, дієслово дає відмінок', emoji: '🖼' },
      contrast: { title: 'Пара', description: 'lege auf den Tisch — liegt auf dem Tisch', emoji: '⚖️' },
      context: { title: 'liegen чи legen?', description: 'stehen, stellen, sitzen, setzen, hängen, stecken', emoji: '🛋' },
      'word-order': { title: 'Збери речення', description: 'Обережно: є зайві слова', emoji: '🧩' },
      transform: { title: 'Виправ помилку', description: 'Das Bild hängt auf der Wand → an der Wand', emoji: '🛠' },
      sentences: { title: 'Мікс', description: 'mit, für, auf: усі прийменники разом', emoji: '🔀' },
    },
  },
];

export const GRAMMAR_TOPICS: readonly GrammarTopic[] = MODULES.map(topicOf);

// Item ids are the keys of the stored answers: one id, one item, across every topic.
{
  const ids = new Set<string>();
  for (const item of GRAMMAR_TOPICS.flatMap((t) => t.items)) {
    if (ids.has(item.id)) throw new Error(`duplicate grammar item id ${item.id}`);
    ids.add(item.id);
  }
}

const ITEMS_BY_ID: ReadonlyMap<string, GrammarItem> = new Map(GRAMMAR_TOPICS.flatMap((t) => t.items.map((i) => [i.id, i] as const)));

/**
 * The split module words, from the legacy texts: the first meaning is the word with the old id, the rest are the words
 * whose ids extend it ("mv-w-000-1" for "mv-w-000"). Throws when a legacy id is not a word of any topic.
 */
export const MODULE_WORD_SPLITS: readonly ModuleWordSplit[] = Object.entries(MODULE_WORD_SPLIT_LEGACY_UK).map(([id, legacyUk]) => {
  const words = GRAMMAR_TOPICS.flatMap((t) => t.words);
  const first = words.find((w) => w.id === id);
  if (!first) throw new Error(`split word ${id} is not a module word`);
  return { legacyUk, first, rest: words.filter((w) => w.id.startsWith(`${id}-`)) };
});

export function getGrammarTopic(id: string): GrammarTopic | null {
  return GRAMMAR_TOPICS.find((t) => t.id === id) ?? null;
}

/** The item with this id, or null for an unknown id. */
export function getGrammarItem(id: string): GrammarItem | null {
  return ITEMS_BY_ID.get(id) ?? null;
}

/**
 * The items of one exercise of a topic, in content order. With a `variant` (non-null), only the items of that variant
 * and the items of every variant (item.variant undefined).
 */
export function listGrammarItems(topic: GrammarTopic, exercise: GrammarExerciseKind, variant?: string | null): GrammarItem[] {
  return topic.items.filter((i) => i.exercise === exercise && (variant == null || i.variant === undefined || i.variant === variant));
}

/** Every item of a topic that a variant shows (null: all of them). */
export function itemsOfVariant(topic: GrammarTopic, variant: string | null): GrammarItem[] {
  return topic.items.filter((i) => variant === null || i.variant === undefined || i.variant === variant);
}

/** The form for (verb, p) in a conjugation table. Throws for a verb that is not in `verbs` or a pronoun index out of 0..6. */
export function formOf(verbs: readonly GrammarVerbRow[], verb: string, p: number): string {
  const form = verbs.find((v) => v.inf === verb)?.forms[p];
  if (form === undefined) throw new Error(`no form for ${verb} / ${p}`);
  return form;
}

/** The text a learner sees for (verb, p): the form of a paradigm topic, the word itself for a lexicon topic. */
export function formOfTopic(topic: GrammarTopic, verb: string, p: number): string {
  return topic.paradigm ? formOf(topic.verbs, verb, p) : verb;
}

/** The expected answer of a grammar item and the other accepted answers (both fixed by the content). */
export function expectedAnswers(item: GrammarItem): { form: string; acceptedForms: string[] } {
  return { form: item.answer, acceptedForms: [...item.alternatives] };
}

/**
 * The line shown after an answer of «Форми» or of a table cell: the German pronoun and form, then the Ukrainian
 * translation of the same: «ihr möchtet — ви хотіли б», «er / sie / es hat — він / вона має». Null for the other exercises.
 */
export function formTranslationOf(topic: GrammarTopic, item: GrammarItem): string | null {
  if (item.exercise !== 'forms' && item.exercise !== 'table') return null;
  const uk = topic.verbs.find((v) => v.inf === item.verb)?.formUk[item.p];
  if (uk === undefined) throw new Error(`no form translation for ${item.verb} / ${item.p} in ${topic.id}`);
  return `${pronounLabel(item.p, topic.pronounLabels)} ${formOf(topic.verbs, item.verb, item.p)} — ${uk}`;
}

/** The expectation of an item, in the shape checkForm takes: the expected answer first, then the accepted ones. */
export function expectationOf(item: GrammarItem): GrammarExpectation {
  return {
    verb: item.verb,
    p: item.p,
    accept: item.exercise === 'context' ? item.accept : [],
    answers: [item.answer, ...item.alternatives],
  };
}
