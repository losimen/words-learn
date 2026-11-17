// callback_data of every inline button: ASCII, colon-separated, far below Telegram's 64-byte limit, never user text.
// One encode* function per kind of button and one parse() for the callback router.
import type { GrammarExerciseKind, Mode, ModuleWordGroup } from '@words/core';

export type CardSide = 'foreign' | 'native';

export type Parsed =
  | { kind: 'train' }
  | { kind: 'idk'; questionId: string }
  | { kind: 'accept'; questionId: string }
  | { kind: 'stop' }
  | { kind: 'record_stop' }
  | { kind: 'undo'; batchId: number }
  | { kind: 'list_open' }
  | { kind: 'list_page'; ctx: string; offset: number }
  | { kind: 'list_back' }
  | { kind: 'list_search' }
  | { kind: 'list_all' }
  | { kind: 'noop' }
  | { kind: 'card_view'; cardId: number }
  | { kind: 'card_edit'; side: CardSide; cardId: number }
  | { kind: 'card_delete'; cardId: number }
  | { kind: 'card_delete_confirmed'; cardId: number }
  | { kind: 'pending_back'; cardId: number }
  | { kind: 'pending_dismiss' }
  | { kind: 'mode'; mode: Mode }
  | { kind: 'grammar_list' }
  | { kind: 'grammar_topic'; topic: string }
  | { kind: 'grammar_exercise'; topic: string; exercise: GrammarExerciseKind }
  | { kind: 'grammar_start'; topic: string; exercise: GrammarExerciseKind }
  | { kind: 'grammar_mistakes'; topic: string; exercise: GrammarExerciseKind }
  | { kind: 'grammar_resume'; topic: string; exercise: GrammarExerciseKind }
  | { kind: 'grammar_weak'; topic: string; exercise: GrammarExerciseKind }
  | { kind: 'grammar_reference'; topic: string; plural: boolean }
  | { kind: 'grammar_idk'; itemId: string }
  | { kind: 'grammar_stop' }
  | { kind: 'grammar_words'; topic: string }
  | { kind: 'grammar_words_add'; topic: string }
  | { kind: 'grammar_words_add_group'; topic: string; group: ModuleWordGroup }
  | { kind: 'grammar_variant'; topic: string; variant: string };

const MODE_CODES = { random: 'r', foreign_to_native: 'f', native_to_foreign: 'n' } as const satisfies Record<Mode, string>;
const MODE_BY_CODE: Readonly<Record<string, Mode>> = { r: 'random', f: 'foreign_to_native', n: 'native_to_foreign' };

/** One letter per exercise kind (a Record: a new kind does not compile without its letter). */
const EXERCISE_CODES = {
  sentences: 's',
  context: 'c',
  table: 't',
  forms: 'f',
  pictures: 'p',
  'clock-face': 'k',
  'set-clock': 'z',
  register: 'r',
  timetable: 'b',
  dialogue: 'd',
  scene: 'h',
  transform: 'n',
  'three-forms': 'v',
  note: 'e',
  'word-order': 'o',
  contrast: 'q',
  place: 'l',
} as const satisfies Record<GrammarExerciseKind, string>;
const EXERCISE_BY_CODE: Readonly<Record<string, GrammarExerciseKind>> = Object.fromEntries(
  (Object.entries(EXERCISE_CODES) as [GrammarExerciseKind, string][]).map(([kind, code]) => [code, kind]),
);
/** The character class of the exercise letters in the regexes below. */
const KIND = `([${Object.values(EXERCISE_CODES).join('')}])`;

/** start / resume training */
export const encodeTrain = (): string => 't:go';
/** "don't know" for that question */
export const encodeIdk = (questionId: string): string => `t:i:${questionId}`;
/** «Мій переклад теж правильний» for the answer to that question */
export const encodeAccept = (questionId: string): string => `t:a:${questionId}`;
/** stop training */
export const encodeStop = (): string => 't:s';
/** stop the record mode (режим запису) */
export const encodeRecordStop = (): string => 'r:s';
/** undo that add batch */
export const encodeUndo = (batchId: number): string => `a:u:${batchId}`;
/** open the card list as a new message */
export const encodeListOpen = (): string => 'l:o';
/** show the page at `offset` of list view `ctx` */
export const encodeListPage = (ctx: string, offset: number): string => `l:p:${ctx}:${offset}`;
/** back to the current list view (from a card) */
export const encodeListBack = (): string => 'l:b';
/** start a search (pending input) */
export const encodeListSearch = (): string => 'l:f';
/** drop the search, show all cards */
export const encodeListAll = (): string => 'l:a';
/** no-op (the page indicator) */
export const encodeNoop = (): string => 'l:n';
/** show the card */
export const encodeCardView = (cardId: number): string => `c:v:${cardId}`;
/** edit the foreign / native side */
export const encodeCardEdit = (side: CardSide, cardId: number): string => `c:${side === 'foreign' ? 'f' : 'n'}:${cardId}`;
/** ask to confirm deletion */
export const encodeCardDelete = (cardId: number): string => `c:d:${cardId}`;
/** confirmed: delete */
export const encodeCardDeleteConfirmed = (cardId: number): string => `c:y:${cardId}`;
/** cancel the pending input whose prompt was edited in place; return to that card (or to the list when 0) */
export const encodePendingBack = (cardId: number): string => `p:x:${cardId}`;
/** cancel the pending input whose prompt is an own message; delete that message */
export const encodePendingDismiss = (): string => 'p:d';
/** set the mode */
export const encodeMode = (mode: Mode): string => `m:${MODE_CODES[mode]}`;

/** grammar: the list of modules as a new message */
export const encodeGrammarList = (): string => 'g:o';
/** grammar: the menu of a topic (edits the pressed message) */
export const encodeGrammarTopic = (topic: string): string => `g:t:${topic}`;
/** grammar: the menu of an exercise (edits the pressed message): continue, mistakes, resume */
export const encodeGrammarExercise = (topic: string, exercise: GrammarExerciseKind): string => `g:e:${topic}:${EXERCISE_CODES[exercise]}`;
/** grammar: start a round of an exercise that continues it (the items not answered yet; all seen: again) */
export const encodeGrammarStart = (topic: string, exercise: GrammarExerciseKind): string => `g:x:${topic}:${EXERCISE_CODES[exercise]}`;
/** grammar: a round of the items of an exercise answered wrong */
export const encodeGrammarMistakes = (topic: string, exercise: GrammarExerciseKind): string => `g:m:${topic}:${EXERCISE_CODES[exercise]}`;
/** grammar: show the open round of an exercise again (its prompt at the bottom of the chat) */
export const encodeGrammarResume = (topic: string, exercise: GrammarExerciseKind): string => `g:p:${topic}:${EXERCISE_CODES[exercise]}`;
/** grammar: a round of the weak forms, in the given exercise */
export const encodeGrammarWeak = (topic: string, exercise: GrammarExerciseKind): string => `g:w:${topic}:${EXERCISE_CODES[exercise]}`;
/** grammar: the reference table, singular (ich, du, er/sie/es) or plural (wir, ihr, sie/Sie) */
export const encodeGrammarReference = (topic: string, plural: boolean): string => `g:r:${topic}:${plural ? 'p' : 's'}`;
/** grammar: "don't know" for that item */
export const encodeGrammarIdk = (itemId: string): string => `g:i:${itemId}`;
/** grammar: stop the round */
export const encodeGrammarStop = (): string => 'g:s';
/** grammar: the vocabulary of a module, as a new message */
export const encodeGrammarWords = (topic: string): string => `g:v:${topic}`;
/** grammar: add every available word of the module to the user's words */
export const encodeGrammarWordsAdd = (topic: string): string => `g:va:${topic}`;
/** grammar: the variant (режим) of a module, e.g. «g:vm:clock:official» */
export const encodeGrammarVariant = (topic: string, variant: string): string => `g:vm:${topic}:${variant}`;
/** grammar: add every available word of one group (verbs, phrases, words) of the module */
export const encodeGrammarWordsAddGroup = (topic: string, group: ModuleWordGroup): string =>
  `g:vg:${topic}:${WORD_GROUP_CODES[group]}`;

/** One letter per word group: verbs, phrases, words. */
const WORD_GROUP_CODES = { verbs: 'v', phrases: 'p', words: 'w' } as const satisfies Record<ModuleWordGroup, string>;
const WORD_GROUP_BY_CODE: Readonly<Record<string, ModuleWordGroup>> = { v: 'verbs', p: 'phrases', w: 'words' };

/** The buttons without a parameter. A Map, so that data such as "toString" finds nothing. */
const FIXED: ReadonlyMap<string, Parsed> = new Map<string, Parsed>([
  ['t:go', { kind: 'train' }],
  ['t:s', { kind: 'stop' }],
  ['r:s', { kind: 'record_stop' }],
  ['l:o', { kind: 'list_open' }],
  ['l:b', { kind: 'list_back' }],
  ['l:f', { kind: 'list_search' }],
  ['l:a', { kind: 'list_all' }],
  ['l:n', { kind: 'noop' }],
  ['p:d', { kind: 'pending_dismiss' }],
  ['g:o', { kind: 'grammar_list' }],
  ['g:s', { kind: 'grammar_stop' }],
]);

const ID = '(0|[1-9]\\d{0,15})';
const QUESTION = /^t:i:([a-z0-9]{1,32})$/;
const ACCEPT = /^t:a:([a-z0-9]{1,32})$/;
const UNDO = new RegExp(`^a:u:${ID}$`);
const LIST_PAGE = new RegExp(`^l:p:([0-9a-f]{6}):${ID}$`);
const CARD = new RegExp(`^c:([vfndy]):${ID}$`);
const PENDING_BACK = new RegExp(`^p:x:${ID}$`);
const MODE = /^m:([rfn])$/;
/** topic ids are lower-case words with hyphens, e.g. modal-verbs */
const TOPIC = '([a-z][a-z-]{0,31})';
const GRAMMAR_TOPIC = new RegExp(`^g:t:${TOPIC}$`);
const GRAMMAR_EXERCISE = new RegExp(`^g:e:${TOPIC}:${KIND}$`);
const GRAMMAR_START = new RegExp(`^g:x:${TOPIC}:${KIND}$`);
const GRAMMAR_MISTAKES = new RegExp(`^g:m:${TOPIC}:${KIND}$`);
const GRAMMAR_RESUME = new RegExp(`^g:p:${TOPIC}:${KIND}$`);
const GRAMMAR_WEAK = new RegExp(`^g:w:${TOPIC}:${KIND}$`);
const GRAMMAR_REFERENCE = new RegExp(`^g:r:${TOPIC}:([sp])$`);
const GRAMMAR_IDK = /^g:i:([a-z0-9-]{1,32})$/;
const GRAMMAR_WORDS = new RegExp(`^g:v:${TOPIC}$`);
const GRAMMAR_WORDS_ADD = new RegExp(`^g:va:${TOPIC}$`);
const GRAMMAR_WORDS_ADD_GROUP = new RegExp(`^g:vg:${TOPIC}:([vpw])$`);
const GRAMMAR_VARIANT = new RegExp(`^g:vm:${TOPIC}:([a-z]{1,16})$`);

/** A decimal id that is a safe integer; `min` 1 for real ids, 0 where "none" is allowed. */
function toId(digits: string | undefined, min: number): number | null {
  const id = Number(digits);
  return Number.isSafeInteger(id) && id >= min ? id : null;
}

/** Decodes callback_data; null for anything this bot did not produce (an old button, a forged press). */
export function parse(data: string): Parsed | null {
  const fixed = FIXED.get(data);
  if (fixed) return fixed;

  let m = QUESTION.exec(data);
  if (m) return { kind: 'idk', questionId: m[1]! };

  m = ACCEPT.exec(data);
  if (m) return { kind: 'accept', questionId: m[1]! };

  m = UNDO.exec(data);
  if (m) {
    const batchId = toId(m[1], 1);
    return batchId === null ? null : { kind: 'undo', batchId };
  }

  m = LIST_PAGE.exec(data);
  if (m) {
    const offset = toId(m[2], 0);
    return offset === null ? null : { kind: 'list_page', ctx: m[1]!, offset };
  }

  m = CARD.exec(data);
  if (m) {
    const cardId = toId(m[2], 1);
    if (cardId === null) return null;
    switch (m[1]) {
      case 'v':
        return { kind: 'card_view', cardId };
      case 'f':
        return { kind: 'card_edit', side: 'foreign', cardId };
      case 'n':
        return { kind: 'card_edit', side: 'native', cardId };
      case 'd':
        return { kind: 'card_delete', cardId };
      default:
        return { kind: 'card_delete_confirmed', cardId };
    }
  }

  m = PENDING_BACK.exec(data);
  if (m) {
    const cardId = toId(m[1], 0);
    return cardId === null ? null : { kind: 'pending_back', cardId };
  }

  m = MODE.exec(data);
  if (m) {
    const mode = MODE_BY_CODE[m[1]!];
    return mode ? { kind: 'mode', mode } : null;
  }

  m = GRAMMAR_TOPIC.exec(data);
  if (m) return { kind: 'grammar_topic', topic: m[1]! };

  m = GRAMMAR_EXERCISE.exec(data);
  if (m) return { kind: 'grammar_exercise', topic: m[1]!, exercise: EXERCISE_BY_CODE[m[2]!]! };

  m = GRAMMAR_START.exec(data);
  if (m) return { kind: 'grammar_start', topic: m[1]!, exercise: EXERCISE_BY_CODE[m[2]!]! };

  m = GRAMMAR_MISTAKES.exec(data);
  if (m) return { kind: 'grammar_mistakes', topic: m[1]!, exercise: EXERCISE_BY_CODE[m[2]!]! };

  m = GRAMMAR_RESUME.exec(data);
  if (m) return { kind: 'grammar_resume', topic: m[1]!, exercise: EXERCISE_BY_CODE[m[2]!]! };

  m = GRAMMAR_WEAK.exec(data);
  if (m) return { kind: 'grammar_weak', topic: m[1]!, exercise: EXERCISE_BY_CODE[m[2]!]! };

  m = GRAMMAR_REFERENCE.exec(data);
  if (m) return { kind: 'grammar_reference', topic: m[1]!, plural: m[2] === 'p' };

  m = GRAMMAR_IDK.exec(data);
  if (m) return { kind: 'grammar_idk', itemId: m[1]! };

  m = GRAMMAR_VARIANT.exec(data);
  if (m) return { kind: 'grammar_variant', topic: m[1]!, variant: m[2]! };

  m = GRAMMAR_WORDS_ADD_GROUP.exec(data);
  if (m) return { kind: 'grammar_words_add_group', topic: m[1]!, group: WORD_GROUP_BY_CODE[m[2]!]! };

  m = GRAMMAR_WORDS_ADD.exec(data);
  if (m) return { kind: 'grammar_words_add', topic: m[1]! };

  m = GRAMMAR_WORDS.exec(data);
  if (m) return { kind: 'grammar_words', topic: m[1]! };

  return null;
}
