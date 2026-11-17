// Every inline keyboard of the bot. Labels come from BTN (messages.ts), callback_data from callback-data.ts.
// The bot never sends a reply keyboard: it would replace the typing keyboard, and this is a typing trainer.
import {
  ACCEPT_COPY,
  GRAMMAR_COPY,
  MODE_ORDER,
  type CardPage, type GrammarExercise, type GrammarExerciseKind, type GrammarModuleCard, type GrammarTopicDetail, type Mode,
  type ModuleWordGroup, type UserDto,
} from '@words/core';
import { InlineKeyboard } from 'grammy';
import type { InlineKeyboardButton } from 'grammy/types';
import { WEB_BASE_PATH } from '../config';
import type { AppConfig } from '../config';
import {
  encodeAccept,
  encodeCardDelete,
  encodeCardDeleteConfirmed,
  encodeCardEdit,
  encodeCardView,
  encodeGrammarExercise,
  encodeGrammarIdk,
  encodeGrammarList,
  encodeGrammarMistakes,
  encodeGrammarResume,
  encodeGrammarReference,
  encodeGrammarStart,
  encodeGrammarStop,
  encodeGrammarTopic,
  encodeGrammarVariant,
  encodeGrammarWeak,
  encodeGrammarWords,
  encodeGrammarWordsAdd,
  encodeGrammarWordsAddGroup,
  encodeIdk,
  encodeListAll,
  encodeListBack,
  encodeListOpen,
  encodeListPage,
  encodeListSearch,
  encodeMode,
  encodeNoop,
  encodePendingBack,
  encodePendingDismiss,
  encodeRecordStop,
  encodeStop,
  encodeTrain,
  encodeUndo,
} from './callback-data';
import { BTN, GRAMMAR_EXERCISE_BTN, M, WORD_GROUP_ORDER } from './messages';

type PublicUrl = Pick<AppConfig, 'publicUrl' | 'publicUrlIsHttps'> & Partial<Pick<AppConfig, 'webBasePath'>>;

/** Number buttons of a list page per keyboard row. */
const NUMBERS_PER_ROW = 4;

const button = (label: string, data: string): InlineKeyboardButton => InlineKeyboard.text(label, data);
const rows = (...buttonRows: InlineKeyboardButton[][]): InlineKeyboard => InlineKeyboard.from(buttonRows);

/** URL of the Mini App: web_app buttons exist only in private chats and only with an HTTPS URL. */
const miniAppUrl = (config: PublicUrl): string => `${config.publicUrl}${config.webBasePath ?? WEB_BASE_PATH}`;

/** The Modules row only where the grammar modules exist (`grammar` absent = the German tenant). */
export function welcome(config: PublicUrl & Partial<Pick<AppConfig, 'grammar'>>): InlineKeyboard {
  const first = [button(BTN.train, encodeTrain()), button(BTN.words, encodeListOpen())];
  const lines = config.grammar === false ? [first] : [first, [button(BTN.modules, encodeGrammarList())]];
  return config.publicUrlIsHttps ? rows(...lines, [InlineKeyboard.webApp(BTN.openApp, miniAppUrl(config))]) : rows(...lines);
}

/** `acceptId`: the question answered just before, whose wrong / almost answer the user may still overrule. */
export function training(questionId: string, acceptId: string | null = null): InlineKeyboard {
  const main = [button(BTN.idk, encodeIdk(questionId)), button(BTN.stop, encodeStop())];
  return acceptId === null ? rows(main) : rows([button(ACCEPT_COPY.button, encodeAccept(acceptId))], main);
}

export function afterStop(): InlineKeyboard {
  return rows([button(BTN.trainAgain, encodeTrain())]);
}

/** Under the "session paused" notice. */
export function resume(): InlineKeyboard {
  return rows([button(BTN.train, encodeTrain())]);
}

/** `batchId` null = nothing was added, so there is nothing to undo. */
export function addReport(batchId: number | null, sessionActive: boolean): InlineKeyboard | undefined {
  const row: InlineKeyboardButton[] = [];
  if (batchId !== null) row.push(button(BTN.undo, encodeUndo(batchId)));
  if (!sessionActive) row.push(button(BTN.train, encodeTrain()));
  return row.length === 0 ? undefined : rows(row);
}

/** Under the record prompt and under every record reply without a report: the Stop button only. */
export function recording(): InlineKeyboard {
  return rows([button(BTN.stop, encodeRecordStop())]);
}

/** Under the report of a record message that had lines not added: its undo button (when something was added), then Stop. */
export function recordReport(batchId: number | null): InlineKeyboard {
  return rows(...(batchId === null ? [] : [[button(BTN.undo, encodeUndo(batchId))]]), [button(BTN.stop, encodeRecordStop())]);
}

/** A non-empty page of list view `ctx`: one number button per card, the pager, the search row. */
export function list(page: CardPage, ctx: string, pageSize: number): InlineKeyboard {
  const numbers = page.items.map((item, index) => button(String(index + 1), encodeCardView(item.id)));
  const buttonRows: InlineKeyboardButton[][] = [];
  for (let i = 0; i < numbers.length; i += NUMBERS_PER_ROW) buttonRows.push(numbers.slice(i, i + NUMBERS_PER_ROW));

  if (page.total > pageSize) {
    const current = Math.floor(page.offset / pageSize) + 1;
    const pages = Math.ceil(page.total / pageSize);
    const first = page.offset <= 0;
    const last = page.offset + pageSize >= page.total;
    buttonRows.push([
      button(BTN.prev, first ? encodeNoop() : encodeListPage(ctx, Math.max(0, page.offset - pageSize))),
      button(`${current}/${pages}`, encodeNoop()),
      button(BTN.next, last ? encodeNoop() : encodeListPage(ctx, page.offset + pageSize)),
    ]);
  }

  const search = [button(BTN.search, encodeListSearch())];
  if (page.query !== '') search.push(button(BTN.allWords, encodeListAll()));
  buttonRows.push(search);
  return rows(...buttonRows);
}

export function emptyList(hasQuery: boolean): InlineKeyboard | undefined {
  return hasQuery ? rows([button(BTN.allWords, encodeListAll()), button(BTN.search, encodeListSearch())]) : undefined;
}

export function card(cardId: number): InlineKeyboard {
  return rows(
    [button(BTN.editForeign, encodeCardEdit('foreign', cardId)), button(BTN.editNative, encodeCardEdit('native', cardId))],
    [button(BTN.remove, encodeCardDelete(cardId))],
    [button(BTN.backToList, encodeListBack())],
  );
}

export function confirmDelete(cardId: number): InlineKeyboard {
  return rows([button(BTN.confirmDelete, encodeCardDeleteConfirmed(cardId)), button(BTN.keep, encodeCardView(cardId))]);
}

export function afterDelete(): InlineKeyboard {
  return rows([button(BTN.backToList, encodeListBack())]);
}

/**
 * The cancel button of a pending-input prompt. `target` 'p:d': the prompt is an own message (cancelling deletes it);
 * a card id or 0: the prompt was edited in place (cancelling returns to that card, or to the list when 0).
 */
export function pending(target: 'p:d' | number): InlineKeyboard {
  return rows([button(BTN.cancel, target === 'p:d' ? encodePendingDismiss() : encodePendingBack(target))]);
}

/** The grammar modules: one button per topic. */
export function grammarTopics(topics: readonly GrammarModuleCard[]): InlineKeyboard {
  return rows(...topics.map((t) => [button(`${GRAMMAR_COPY.moduleLabel(t.number)} · ${t.title}`, encodeGrammarTopic(t.id))]));
}

/** The menu of a topic: the exercises two per row, the module's words, weak forms, the reference table, back to the list. */
export function grammarTopic(topic: GrammarTopicDetail): InlineKeyboard {
  // a topic that names an exercise itself gives its emoji: «🛠 Виправ помилку», not the kind's «➡️ Скажи як наказ»
  const labelOf = (e: (typeof topic.exercises)[number]): string => (e.emoji === null ? GRAMMAR_EXERCISE_BTN[e.kind] : `${e.emoji} ${e.title}`);
  const exercises = topic.exercises.map((e) => button(labelOf(e), encodeGrammarExercise(topic.id, e.kind)));
  const exerciseRows: InlineKeyboardButton[][] = [];
  for (let i = 0; i < exercises.length; i += 2) exerciseRows.push(exercises.slice(i, i + 2));
  // the variant (режим) of the module, the current one ticked; the same setting as the web's
  const variants = topic.variants.map((v) => button(`${v.emoji} ${v.label}${v.id === topic.variant ? ' ✓' : ''}`, encodeGrammarVariant(topic.id, v.id)));
  return rows(
    ...exerciseRows,
    ...(variants.length > 0 ? [variants] : []),
    [button(BTN.moduleWords(topic.words.total), encodeGrammarWords(topic.id))],
    [button(BTN.weak, encodeGrammarWeak(topic.id, topic.weakExercise))],
    ...(topic.reference === null
      ? []
      : [[button(BTN.referenceSingular, encodeGrammarReference(topic.id, false)), button(BTN.referencePlural, encodeGrammarReference(topic.id, true))]]),
    [button(BTN.modulesBack, encodeGrammarList())],
  );
}

/**
 * The menu of one exercise, under the topic: «Продовжити» while a round of it is open, the continue round («Зробити
 * вправу», or «Пройти ще раз» when every item was answered), «Повторити помилки (N)» while N > 0, back to the topic.
 */
export function grammarExercise(
  topic: GrammarTopicDetail,
  exercise: GrammarExercise,
  active: { answered: number; total: number } | null,
): InlineKeyboard {
  const kind: GrammarExerciseKind = exercise.kind;
  return rows(
    ...(active === null ? [] : [[button(GRAMMAR_COPY.resumeRound(active.answered, active.total), encodeGrammarResume(topic.id, kind))]]),
    [button(exercise.done ? GRAMMAR_COPY.againExercise : GRAMMAR_COPY.continueExercise, encodeGrammarStart(topic.id, kind))],
    ...(exercise.mistakes > 0 ? [[button(GRAMMAR_COPY.mistakesRound(exercise.mistakes), encodeGrammarMistakes(topic.id, kind))]] : []),
    [button(BTN.exerciseBack, encodeGrammarTopic(topic.id))],
  );
}

/** Under a grammar prompt: "don't know" for that item, and stop. */
export function grammarPrompt(itemId: string): InlineKeyboard {
  return rows([button(BTN.idk, encodeGrammarIdk(itemId)), button(BTN.stop, encodeGrammarStop())]);
}

/**
 * Under the summary of a round: the same exercise again («Наступна таблиця» after a table round: the next verb's table),
 * the weak forms when there are any, back to the list.
 */
export function grammarSummary(topicId: string, exercise: GrammarExerciseKind, weak: boolean): InlineKeyboard {
  return rows(
    [button(exercise === 'table' ? BTN.nextTable : BTN.again, encodeGrammarStart(topicId, exercise))],
    ...(weak ? [[button(BTN.repeatWeak, encodeGrammarWeak(topicId, exercise))]] : []),
    [button(BTN.modulesBack, encodeGrammarList())],
  );
}

/**
 * Under the module's words: «➕ Додати всі (N)» while some word is not the user's yet, one «➕ <group> (n)» per group
 * that still has available words, and back to the topic menu. `available` = the words the user does not have, per group.
 */
export function grammarWords(topicId: string, available: Readonly<Record<ModuleWordGroup, number>>): InlineKeyboard {
  const total = WORD_GROUP_ORDER.reduce((sum, group) => sum + available[group], 0);
  const groupButtons = WORD_GROUP_ORDER.filter((group) => available[group] > 0).map((group) =>
    button(BTN.addGroupWords(group, available[group]), encodeGrammarWordsAddGroup(topicId, group)),
  );
  return rows(
    ...(total > 0 ? [[button(BTN.addAllWords(total), encodeGrammarWordsAdd(topicId))]] : []),
    ...(groupButtons.length > 0 ? [groupButtons] : []),
    [button(BTN.wordsBack, encodeGrammarTopic(topicId))],
  );
}

/** Under the reference table: back to the topic. */
export function grammarReference(topicId: string): InlineKeyboard {
  return rows([button(BTN.topicBack, encodeGrammarTopic(topicId))]);
}

/** One row per mode, the current one marked. */
export function mode(current: Mode, user: UserDto): InlineKeyboard {
  return rows(...MODE_ORDER.map((option) => [button(M.modeButton(option, current, user), encodeMode(option))]));
}

export function stats(sessionActive: boolean): InlineKeyboard | undefined {
  return sessionActive ? undefined : rows([button(BTN.train, encodeTrain())]);
}

/**
 * Under the /app message. The copy button stands above the URL button on purpose: on a phone the URL button opens
 * Telegram's in-app browser and spends the one-time token there. Without a public HTTPS URL only the copy button
 * remains: web_app buttons require HTTPS and Telegram rejects URL buttons that point at localhost.
 */
export function app(loginUrl: string, config: PublicUrl): InlineKeyboard {
  const copy = [InlineKeyboard.copyText(BTN.copyLink, loginUrl)];
  if (!config.publicUrlIsHttps) return rows(copy);
  return rows([InlineKeyboard.webApp(BTN.openApp, miniAppUrl(config))], copy, [InlineKeyboard.url(BTN.openBrowser, loginUrl)]);
}
