// Every string the bot ever sends. Telegram HTML parse mode; user-provided text is escaped HERE, so callers pass raw text.
// Wording shared with the web app comes from @words/core (copy.ts) and must not be rephrased.
import {
  ADD_ERROR_COPY,
  ADD_FORMAT_EXAMPLE,
  addFormatExample,
  addFormatExample2,
  ADD_REPORT_COPY,
  ANSWER_FORMS,
  CARD_FORMS,
  DAY_FORMS,
  FEEDBACK_COPY,
  CLOCK_TIMETABLES,
  GRAMMAR_ALWAYS_WHY,
  GRAMMAR_COPY,
  getGrammarItem,
  clockDescriptionUk,
  gapCount,
  helpSections,
  LOGIN_TOKEN_TTL_MS,
  MAX_SIDE_LENGTH,
  REPORT_ADDED_MAX,
  REPORT_DUPLICATES_MAX,
  REPORT_PROBLEMS_MAX,
  STAGE_COPY,
  countUk,
  directionMarker,
  levelChangeCopy,
  modeHint,
  modeLabel,
  queueLine,
  verdictCopy,
  getGrammarTopic,
  type AddCardsResult,
  type AnswerOutcome,
  type CardDto,
  type CardPage,
  type Direction,
  type GrammarAnswerResult,
  type GrammarExercise,
  type GrammarExerciseKind,
  type GrammarModuleCard,
  type GrammarPrompt,
  type GrammarRoundState,
  type GrammarRoundSummary,
  type GrammarTopicDetail,
  type ModuleWordDto,
  type ModuleWordGroup,
  type ModuleWordsAddResult,
  type Mode,
  type Question,
  type SessionCounters,
  type Stats,
  type TrainingCounts,
  type UserDto,
} from '@words/core';
import { escapeHtml as esc, formatDate, sparkline, truncate } from './format';

/** Registered with setMyCommands (scope: all_private_chats), in this order. */
export const COMMANDS = [
  { command: 'train', description: 'Тренування' },
  { command: 'record', description: 'Записувати слова' },
  { command: 'modules', description: 'Модулі граматики' },
  { command: 'words', description: 'Мої слова' },
  { command: 'find', description: 'Пошук слова' },
  { command: 'add', description: 'Як додати слова' },
  { command: 'mode', description: 'Режим тренування' },
  { command: 'stats', description: 'Статистика' },
  { command: 'app', description: 'Застосунок і вхід у браузері' },
  { command: 'undo', description: 'Скасувати останнє додавання' },
  { command: 'stop', description: 'Зупинити тренування' },
  { command: 'cancel', description: 'Скасувати поточну дію' },
  { command: 'logout', description: 'Вийти із застосунку на всіх пристроях' },
  { command: 'help', description: 'Довідка' },
] as const;

/** COMMANDS of a tenant: without grammar modules there is no /modules. */
export function commandsFor(grammar: boolean): ReadonlyArray<(typeof COMMANDS)[number]> {
  return grammar ? COMMANDS : COMMANDS.filter((c) => c.command !== 'modules');
}

export const BOT_SHORT_DESCRIPTION = 'Вчи слова: додавай картки й тренуйся, набираючи переклад.';
export const BOT_DESCRIPTION =
  'Надішли «слово --- переклад» — і картка готова.\n' +
  '/train — тренування: я показую слово, ти пишеш переклад.\n' +
  'Ті самі слова й прогрес — у вебзастосунку.';
export const MENU_BUTTON_TEXT = 'Слова';

/** BOT_DESCRIPTION of a foreign language: English cards are written with a plain dash, the way they are copied from a book. */
export function botDescription(foreignLang: string): string {
  if (foreignLang !== 'en') return BOT_DESCRIPTION;
  return (
    'Надішли «слово - переклад» — і картка готова. /record — записувати слова підряд, поки читаєш.\n' +
    '/train — тренування: я показую слово, ти пишеш переклад.\n' +
    'Ті самі слова й прогрес — у вебзастосунку.'
  );
}

/** The example of a record line: a spaced single hyphen works when the sides are Latin and Cyrillic. */
const RECORD_EXAMPLE = 'scowled - нахмурився';

/** Inline button labels. */
export const BTN = {
  train: '🎯 Тренувати',
  trainAgain: '🎯 Ще раз',
  words: '📚 Мої слова',
  openApp: '📱 Відкрити застосунок',
  openBrowser: '🌐 Відкрити в браузері',
  copyLink: '📋 Скопіювати посилання',
  idk: '🤷 Не знаю',
  stop: '⏹ Стоп',
  undo: '↩️ Скасувати',
  modules: '📐 Модулі',
  modulesBack: '‹ Модулі',
  topicBack: '‹ До теми',
  /** back from an exercise menu to its module */
  exerciseBack: '‹ Модуль',
  weak: '🔁 Слабкі',
  repeatWeak: '🔁 Повторити слабкі',
  again: '🎯 Ще раунд',
  nextTable: `🎯 ${GRAMMAR_COPY.nextTable}`,
  referenceSingular: '📖 Однина',
  referencePlural: '📖 Множина',
  /** the module's vocabulary: its button in the module menu, its count = the words of the module */
  moduleWords: (total: number): string => `📚 Слова модуля (${total})`,
  /** «➕ Додати всі (N)»: N = the words the user does not have yet */
  addAllWords: (available: number): string => `➕ Додати всі (${available})`,
  /** «➕ Дієслова (n)», «➕ Вирази (n)», «➕ Слова (n)»: N = the words of that group the user does not have yet */
  addGroupWords: (group: ModuleWordGroup, available: number): string => `➕ ${WORD_GROUP_BTN[group]} (${available})`,
  wordsBack: '‹ Модуль',
  prev: '‹',
  next: '›',
  search: '🔎 Пошук',
  allWords: '📚 Усі слова',
  editForeign: '✏️ Слово',
  editNative: '✏️ Переклад',
  remove: '🗑 Видалити',
  backToList: '‹ До списку',
  confirmDelete: 'Так, видалити',
  keep: 'Ні, залишити',
  cancel: 'Скасувати',
} as const;

/** Buttons of the grammar exercises, by kind (the callback codes are in callback-data.ts). */
export const GRAMMAR_EXERCISE_BTN = {
  sentences: '🗣 Речення',
  context: '🔀 Контекст',
  table: '🔢 Таблиця',
  forms: '⚡ Форми',
  pictures: '🖼 Картинки',
  'clock-face': '🕰 Годинник',
  'set-clock': '⏱ Постав годинник',
  register: '🔁 Офіційно ↔ розмовно',
  timetable: '🚉 Розклад',
  dialogue: '💬 Діалог',
  scene: '👀 Хто перед тобою?',
  transform: '➡️ Скажи як наказ',
  'three-forms': '3️⃣ Три форми',
  note: '📝 Записка',
  'word-order': '🧩 Збери наказ',
  contrast: '⚖️ Пара',
  place: '🖼 Картинка',
} as const satisfies Record<GrammarExerciseKind, string>;

/** «Режим: 💬 розмовний» of a module with variants; null without. */
function variantLineOf(topic: GrammarTopicDetail): string | null {
  const current = topic.variants.find((v) => v.id === topic.variant);
  return current === undefined ? null : GRAMMAR_COPY.variantLine(current.emoji, current.label);
}

/** The cells of a table as a monospace block: the columns padded to their widest cell (like gReference). */
function preTable(rows: readonly (readonly string[])[]): string {
  const widths = rows[0]!.map((_, c) => Math.max(...rows.map((r) => [...(r[c] ?? '')].length)));
  const line = (cells: readonly string[]): string => cells.map((cell, c) => cell.padEnd(widths[c] ?? 0)).join('  ').trimEnd();
  return `<pre>${rows.map((r) => esc(line(r))).join('\n')}</pre>`;
}

/**
 * The lines a verdict adds for a clock item: the time in both registers (the asked one in bold), the decisive line of a
 * dialogue with its traps, the row of a timetable. '' for the other kinds.
 */
function verdictDetail(result: GrammarAnswerResult): string {
  const d = result.detail;
  if (d === null || d.time === null) return '';
  const t = d.time;
  const mark = (text: string | null, variant: 'informal' | 'official'): string =>
    text === null ? '—' : t.variant === variant ? `<b>${esc(text)}</b>` : esc(text);
  const lines = [`🕐 ${esc(t.digital)} · ${mark(t.informal, 'informal')} · ${mark(t.official, 'official')}`];
  // the item answered (the state already shows the next one): its decisive line, its row
  const item = getGrammarItem(result.itemId);
  if (item?.exercise === 'dialogue' && d.decisive !== null) {
    const line = item.lines[d.decisive];
    if (line !== undefined) lines.push(`${line.who} <b>${esc(line.de)}</b>`);
  }
  if (item?.exercise === 'timetable' && d.row !== null) {
    const row = CLOCK_TIMETABLES[item.doc]?.rows[d.row];
    if (row !== undefined) lines.push(esc(row.join(' · ')));
  }
  if (d.distractors.length > 0) lines.push(esc(GRAMMAR_COPY.trapsLine(d.distractors)));
  return `\n${lines.join('\n')}`;
}

/** The tag of a part of the day: «🌆 abends». */
const dayPartTag = (part: keyof typeof GRAMMAR_COPY.dayPartLabel): string => `${GRAMMAR_COPY.dayPartLabel[part].emoji} ${part}`;

/** The button names of the word groups (the headings of the words message are GRAMMAR_COPY.wordGroupLabel). */
export const WORD_GROUP_BTN = { verbs: 'Дієслова', phrases: 'Вирази', words: 'Слова' } as const satisfies Record<ModuleWordGroup, string>;
/** The order of the word groups in the words message and under it. */
export const WORD_GROUP_ORDER: readonly ModuleWordGroup[] = ['verbs', 'phrases', 'words'];

/** The mark of a module word in the list: not in the user's words, a card, a learned card. */
const WORD_STATUS_MARK = { available: '▫️', added: '✅', learned: '🟢' } as const;

/** Presentation limits (code points). The caps of the add report are shared with the web: REPORT_*_MAX in @words/core. */
export const LIST_SIDE_MAX = 32;
export const REPORT_SIDE_MAX = 40;
export const ANSWER_ECHO_MAX = 300;
/** A text message of at least this many characters was probably cut by the Telegram client (its limit is 4096). */
export const SPLIT_SUSPECT_LENGTH = 4000;

const pair = (foreign: string, native: string, max: number): string =>
  `<b>${esc(truncate(foreign, max))}</b> — ${esc(truncate(native, max))}`;

const alsoAccepted = (o: AnswerOutcome): string =>
  o.alsoAccepted.length === 0 ? '' : `\n${FEEDBACK_COPY.alsoAcceptedLabel} ${o.alsoAccepted.map((t) => esc(t)).join('; ')}`;

/** Lines that may follow any verdict: the card the answer was confused with, other accepted translations, the level change. */
function verdictTail(o: AnswerOutcome): string {
  const level = levelChangeCopy(o.boxBefore, o.boxAfter);
  return (
    (o.confusedWith ? `\n${FEEDBACK_COPY.confusedLabel} ${pair(o.confusedWith.foreign, o.confusedWith.native, REPORT_SIDE_MAX)}` : '') +
    alsoAccepted(o) +
    (level ? `\n<i>${level}</i>` : '')
  );
}

function verdictText(o: AnswerOutcome): string {
  const v = verdictCopy(o);
  if (o.revealed) return `${v.emoji} <b>${v.title}:</b> ${esc(o.prompt)} — <b>${esc(o.expected)}</b>${verdictTail(o)}`;
  if (o.verdict === 'correct') {
    return `${v.emoji} <b>${v.title}</b> ${esc(o.prompt)} — <b>${esc(o.expected)}</b>${v.note ? `\n<i>${v.note}</i>` : ''}${verdictTail(o)}`;
  }
  if (o.verdict === 'almost') {
    return (
      `${v.emoji} <b>${v.title}</b>${v.note ? ` ${v.note}` : ''}\n` +
      `${FEEDBACK_COPY.expectedLabel} <b>${esc(o.expected)}</b>\n` +
      `${FEEDBACK_COPY.yourAnswerLabel} ${esc(truncate(o.answer ?? '', ANSWER_ECHO_MAX))}${verdictTail(o)}`
    );
  }
  return `${v.emoji} <b>${v.title}.</b>${v.note ? ` ${v.note}` : ''}\n${FEEDBACK_COPY.expectedLabel} <b>${esc(o.expected)}</b>${verdictTail(o)}`;
}

function promptHead(direction: Direction, prompt: string, user: UserDto): string {
  return `${directionMarker(direction, user.foreignLang, user.nativeLang)}\n<b>${esc(prompt)}</b>`;
}

function cardViewText(card: CardDto, user: UserDto): string {
  const level = (direction: Direction): string => {
    const p = card.progress[direction];
    return `${directionMarker(direction, user.foreignLang, user.nativeLang)}: ${p ? `рівень ${p.box}/5` : 'ще не було'}`;
  };
  return (
    `🗂 <b>${esc(card.foreign)}</b>\n${esc(card.native)}\n\n` +
    `${level('foreign_to_native')} · ${level('native_to_foreign')}\n` +
    `Додано ${formatDate(card.createdAt, user.timezone)}`
  );
}

export const M = {
  // ───────── onboarding & help ─────────
  start: (firstName: string, foreignLang = 'de'): string =>
    `👋 Привіт${firstName.trim() ? `, ${esc(firstName.trim())}` : ''}! Я допоможу вчити ${foreignLang === 'en' ? 'англійські ' : ''}слова.\n\n` +
    `<b>Додати слово</b> — просто надішли рядок:\n<code>${esc(addFormatExample(foreignLang))}</code>\nМожна кілька рядків одразу.\n\n` +
    `<b>Тренуватися</b> — /train: я показую слово, ти пишеш переклад.\n\n` +
    `<b>Записувати</b> — /record: надсилай слова підряд, поки читаєш книжку.\n\n` +
    `Усі слова й прогрес спільні з вебзастосунком — /app.\nДовідка — /help.`,

  help: (foreignLang = 'de'): string =>
    `<b>Як це працює</b>\n\n` +
    helpSections(foreignLang).map((s) => `<b>${esc(s.title)}</b>\n${esc(s.body)}`).join('\n\n') +
    `\n\n<b>Команди</b>\n` +
    `/train — тренування\n` +
    `/record — режим запису: надсилаєш слова підряд, кожен рядок — картка\n` +
    (foreignLang === 'de' ? `/modules — модулі граматики\n` : '') +
    `/words — мої слова: перегляд, редагування, видалення\n` +
    `/find — пошук слова\n` +
    `/mode — режим тренування\n` +
    `/stats — статистика\n` +
    `/app — застосунок і вхід у браузері\n` +
    `/undo — скасувати останнє додавання\n` +
    `/stop — зупинити тренування або запис\n` +
    `/cancel — скасувати поточну дію\n` +
    `/logout — вийти із застосунку на всіх пристроях`,

  addHowTo: (foreignLang = 'de'): string =>
    `➕ <b>Як додати слова</b>\n\n` +
    `Надішли рядок у форматі:\n<code>слово ${foreignLang === 'en' ? '-' : '---'} переклад</code>\n\n` +
    `Наприклад:\n<code>${esc(addFormatExample(foreignLang))}</code>\n<code>${esc(addFormatExample2(foreignLang))}</code>\n\n` +
    (foreignLang === 'en'
      ? `Кілька рядків в одному повідомленні — кілька карток. Порядок мов не важливий; підійде дефіс із пробілами, тире або ---.\n` +
        `Виписуєш слова з книжки — /record, і просто надсилай їх одне за одним.\n`
      : `Кілька рядків в одному повідомленні — кілька карток. Порядок мов не важливий, а замість --- підійде й тире.\n`) +
    `Якщо телефон замінює --- на тире й картка не додається — постав чотири дефіси: <code>слово ---- переклад</code>\n` +
    `Довгі списки зручніше вставляти в застосунку: /app`,

  // ───────── generic ─────────
  hint:
    `Не зовсім зрозумів 🤔\n\n` +
    `Додати слово: <code>слово --- переклад</code>\n` +
    `Тренуватися: /train\n` +
    `Усе, що вмію: /help`,
  /** A text with a spaced dash that is neither a recognisable card line nor safely an answer (9.3 rule 5). */
  dashAmbiguous:
    `Схоже, телефон замінив <code>---</code> на тире, і я не певен, картка це чи відповідь.\n\n` +
    `Щоб додати картку, постав чотири дефіси:\n<code>слово ---- переклад</code>\n` +
    `Якщо це була відповідь — надішли її без тире.`,
  unknownCommand: 'Такої команди не знаю. Список команд — /help',
  nonText: 'Я розумію лише текст 🙂 Надішли слово у форматі <code>слово --- переклад</code> або відповідь на картку.',
  /** a non-text message while a pending input is active */
  pendingNeedsText: 'Чекаю на текст. Щоб скасувати — /cancel',
  /** a text that arrived after the pending step had expired */
  pendingExpired: 'Час на введення вийшов, тому я нічого не змінив. Якщо це була відповідь на картку — надішли її ще раз.',
  editedCardLine: 'Я не бачу змін у відредагованих повідомленнях. Картку можна виправити через /words або скасувати додавання: /undo',
  editedAnswer: 'Ту відповідь уже зараховано — редагування її не змінює.',
  editedOther: 'Я не бачу змін у відредагованих повідомленнях.',
  groupOnly: (botUsername: string): string => `Я працюю лише в особистих повідомленнях. Напиши мені: @${esc(botUsername)}`,
  /** callback alert, plain text */
  groupOnlyShort: 'Я працюю лише в особистих повідомленнях.',
  /** callback toast, plain text */
  staleButton: 'Ця кнопка вже не діє.',
  error: 'Щось пішло не так 😕 Спробуй ще раз.',
  cancelled: 'Скасовано.',
  nothingToCancel: (sessionActive: boolean): string =>
    `Нема чого скасовувати 🙂${sessionActive ? ' Зупинити тренування — /stop' : ''}`,

  // ───────── record mode ─────────
  recordStart:
    `✍️ <b>Режим запису</b>\n` +
    `Надсилай слова, по одному чи кілька рядків:\n<code>${esc(RECORD_EXAMPLE)}</code>\n` +
    `Кожен рядок — картка. Зупинити — кнопка нижче або /stop.`,
  recordSaved: '✅ Записав!',
  recordSavedCount: (added: number): string => `✅ Записав: ${added}`,
  /** a message in record mode that has no card line in it */
  recordHint: `Не бачу «слово - переклад». Приклад: <code>${esc(RECORD_EXAMPLE)}</code>`,
  recordStopped: (recorded: number): string => `⏹ Запис зупинено. Записано: ${recorded}`,
  /** callback toast: the Stop button of a record that is not on */
  recordAlreadyStopped: 'Запис уже зупинено',

  // ───────── adding ─────────
  /** `split`: the message was long enough to have been cut by the Telegram client (SPLIT_SUSPECT_LENGTH). */
  addReport: (r: AddCardsResult, split: boolean): string => {
    const total = r.added.length + r.duplicates.length + r.errors.length;
    const lines: string[] = [];
    const [added, dup, err] = [r.added[0], r.duplicates[0], r.errors[0]];
    if (total === 1 && added) {
      lines.push(`➕ Додав: ${pair(added.foreign, added.native, MAX_SIDE_LENGTH)}`);
    } else if (total === 1 && dup) {
      lines.push(`♻️ Така картка вже є: ${pair(dup.existing.foreign, dup.existing.native, MAX_SIDE_LENGTH)}`);
    } else if (total === 1 && err) {
      lines.push(`⚠️ Не вийшло додати: ${ADD_ERROR_COPY[err.error]}.`);
      if (err.error === 'empty_side' || err.error === 'multiple_separators') lines.push(`Формат: <code>слово --- переклад</code>`);
      if (err.error === 'plural_missing') lines.push(`Приклад: <code>der Hund, die Hunde --- собака</code>`);
    } else {
      if (r.added.length > 0) {
        lines.push(`➕ ${ADD_REPORT_COPY.added(r.added.length)}`);
        for (const c of r.added.slice(0, REPORT_ADDED_MAX)) lines.push(`• ${pair(c.foreign, c.native, REPORT_SIDE_MAX)}`);
        if (r.added.length > REPORT_ADDED_MAX) lines.push(ADD_REPORT_COPY.more(r.added.length - REPORT_ADDED_MAX));
      } else {
        lines.push(ADD_REPORT_COPY.nothingAdded);
      }
      if (r.duplicates.length > 0) {
        lines.push(`♻️ ${ADD_REPORT_COPY.duplicates(r.duplicates.length)}`);
        for (const d of r.duplicates.slice(0, REPORT_DUPLICATES_MAX)) lines.push(`• «${esc(truncate(d.raw, REPORT_SIDE_MAX))}»`);
        if (r.duplicates.length > REPORT_DUPLICATES_MAX) lines.push(ADD_REPORT_COPY.more(r.duplicates.length - REPORT_DUPLICATES_MAX));
      }
      if (r.errors.length > 0) {
        lines.push(`⚠️ ${ADD_REPORT_COPY.problems(r.errors.length)}`);
        for (const x of r.errors.slice(0, REPORT_PROBLEMS_MAX)) {
          lines.push(`• ${ADD_REPORT_COPY.lineLabel(x.line)}: «${esc(truncate(x.raw, REPORT_SIDE_MAX))}» — ${ADD_ERROR_COPY[x.error]}`);
        }
        if (r.errors.length > REPORT_PROBLEMS_MAX) lines.push(ADD_REPORT_COPY.more(r.errors.length - REPORT_PROBLEMS_MAX));
        if (r.errors.some((x) => x.error === 'no_separator')) lines.push(`<i>${ADD_REPORT_COPY.separatorTip}</i>`);
      }
    }
    if (split) lines.push(`<i>Telegram ділить довгі повідомлення на частини — перевір останню картку цього списку й першу наступного.</i>`);
    return lines.join('\n');
  },
  undoDone: (removed: number): string => `↩️ Скасував додавання (${countUk(removed, CARD_FORMS)}).`,
  undoNothing: 'Нема чого скасовувати: останнє додавання було давно або його вже скасовано.',
  /** callback alert, plain text */
  undoUnavailable: 'Скасувати вже не можна.',

  // ───────── training ─────────
  trainIntro: (c: TrainingCounts): string => `🎯 Пиши переклад повідомленням.\n${queueLine(c)}`,
  trainNoCards: `Поки що немає жодної картки. Надішли, наприклад:\n<code>${esc(ADD_FORMAT_EXAMPLE)}</code>`,
  trainNoCardsFor: (foreignLang: string): string =>
    `Поки що немає жодної картки. Надішли, наприклад:\n<code>${esc(addFormatExample(foreignLang))}</code>`,
  prompt: (q: Question, user: UserDto): string =>
    `${q.practiceStarted ? `✨ <i>${FEEDBACK_COPY.practiceNote}</i>\n\n` : ''}${promptHead(q.direction, q.prompt, user)}`,
  /** Reply to a typed answer AND to "don't know": the verdict with the canonical answer, an empty line, the next prompt. */
  answerReply: (o: AnswerOutcome, next: Question | null, user: UserDto): string =>
    `${verdictText(o)}\n\n${next ? M.prompt(next, user) : M.trainNoCardsFor(user.foreignLang)}`,
  /** Precedes a prompt that replaces a question the user can no longer answer. */
  questionChanged: FEEDBACK_COPY.questionChanged,
  sessionPaused: `${FEEDBACK_COPY.sessionPaused} Продовжити — /train`,
  stopSummary: (s: SessionCounters | null): string =>
    !s || s.answered === 0
      ? '⏹ Тренування зупинено.'
      : `⏹ Тренування зупинено.\n${countUk(s.answered, ANSWER_FORMS)}: ✅ ${s.correct} · 🟡 ${s.almost} · ❌ ${s.wrong}`,
  notTraining: 'Зараз тренування не йде. Почати — /train',

  // ───────── list, search, card ─────────
  list: (page: CardPage, pageSize: number, foreignLang = 'de'): string => {
    if (page.total === 0) {
      return page.query === ''
        ? `📚 Тут поки порожньо.\nНадішли слово у форматі:\n<code>${esc(addFormatExample(foreignLang))}</code>`
        : `🔎 «${esc(page.query)}» — нічого не знайшов.`;
    }
    const head = page.query === '' ? `📚 <b>Мої слова</b> · ${page.total}` : `🔎 «${esc(page.query)}» · знайдено: ${page.total}`;
    const rows = page.items.map(
      (c, i) => `${i + 1}. ${STAGE_COPY[c.stage].emoji} ${esc(truncate(c.foreign, LIST_SIDE_MAX))} — ${esc(truncate(c.native, LIST_SIDE_MAX))}`,
    );
    const pages = Math.ceil(page.total / pageSize);
    const foot = pages > 1 ? `\n\nСторінка ${Math.floor(page.offset / pageSize) + 1} з ${pages}` : '';
    return `${head}\n\n${rows.join('\n')}${foot}`;
  },
  /** callback toast, plain text */
  listStale: 'Цей список застарів. Відкрий /words ще раз.',
  searchPrompt: '🔎 Що шукаємо? Надішли слово або його частину.\n\nЩоб скасувати — /cancel',
  cardView: cardViewText,
  /** callback toast / message, plain text */
  cardGone: 'Цієї картки вже немає.',
  editPrompt: (side: 'foreign' | 'native', card: CardDto): string =>
    `✏️ Надішли новий текст для ${side === 'foreign' ? 'слова' : 'перекладу'}.\n` +
    `Зараз: <b>${esc(side === 'foreign' ? card.foreign : card.native)}</b>\n\nЩоб скасувати — /cancel`,
  /** `previous` = the text of the edited side before the change (null when it did not change): lets the user undo a slip. */
  editSaved: (previous: string | null, card: CardDto, user: UserDto): string =>
    `✅ Збережено.${previous === null ? '' : ` Було: <s>${esc(previous)}</s>`}\n\n${cardViewText(card, user)}`,
  editEmpty: 'Текст порожній. Надішли слово чи речення — або /cancel',
  editTooLong: `Задовго: максимум ${MAX_SIDE_LENGTH} символів. Надішли коротший текст — або /cancel`,
  editHasSeparator: 'Тут потрібна лише одна частина картки, без «---». Надішли ще раз — або /cancel',
  editPluralMissing: 'Іменник пишемо з множиною: <code>der Hund, die Hunde</code>. Немає множини — допиши (Sg.), лише множина — (Pl.). Надішли ще раз — або /cancel',
  editDuplicate: 'Така картка вже є. Надішли інший текст — або /cancel',
  deleteConfirm: (card: CardDto): string =>
    `🗑 Видалити цю картку?\n\n${pair(card.foreign, card.native, MAX_SIDE_LENGTH)}\n\nПрогрес теж зникне.`,
  deleted: (card: CardDto): string => `🗑 Видалено: ${pair(card.foreign, card.native, MAX_SIDE_LENGTH)}`,

  // ───────── mode ─────────
  mode: (current: Mode, user: UserDto): string =>
    `⚙️ <b>Режим тренування</b>\n\n` +
    `Зараз: <b>${modeLabel(current, user.foreignLang, user.nativeLang)}</b>\n` +
    `${modeHint(current, user.foreignLang, user.nativeLang)}\n\n` +
    `Режим спільний для бота й застосунку.`,
  modeButton: (mode: Mode, current: Mode, user: UserDto): string =>
    `${mode === current ? '●' : '○'} ${modeLabel(mode, user.foreignLang, user.nativeLang)}`,
  /** callback toast, plain text */
  modeChanged: (mode: Mode, user: UserDto): string => `Режим: ${modeLabel(mode, user.foreignLang, user.nativeLang)}`,

  // ───────── stats ─────────
  stats: (s: Stats, mode: Mode, user: UserDto): string => {
    const weekTotal = s.week.reduce((sum, d) => sum + d.answers, 0);
    const lines = [
      `📊 <b>Статистика</b>`,
      ``,
      `<b>Сьогодні:</b> ${countUk(s.today.answers, ANSWER_FORMS)} · ✅ ${s.today.correct} · 🟡 ${s.today.almost} · ❌ ${s.today.wrong}`,
      `<b>Серія:</b> ${s.streakDays === 0 ? 'ще не почалась' : `${countUk(s.streakDays, DAY_FORMS)} поспіль 🔥`}`,
      `<b>7 днів:</b> ${sparkline(s.week.map((d) => d.answers))} · ${weekTotal}`,
      ``,
      `<b>Карток:</b> ${s.totalCards}`,
      `${STAGE_COPY.new.emoji} ${STAGE_COPY.new.group} ${s.stages.new} · ${STAGE_COPY.learning.emoji} ${STAGE_COPY.learning.group} ${s.stages.learning} · ${STAGE_COPY.learned.emoji} ${STAGE_COPY.learned.group} ${s.stages.learned}`,
      queueLine(s),
      ``,
      `<b>За весь час:</b> ${countUk(s.allTime.answers, ANSWER_FORMS)}${s.accuracy === null ? '' : `, точність ${s.accuracy}%`}`,
      ...(s.grammar ? [GRAMMAR_COPY.statsLine(s.grammar.answers, s.grammar.accuracy)] : []),
      `<i>Режим: ${modeLabel(mode, user.foreignLang, user.nativeLang)}</i>`,
    ];
    return lines.join('\n');
  },

  // ───────── grammar modules ─────────
  /** the module list: one block per topic, the progress and the first weak form */
  gList: (topics: readonly GrammarModuleCard[]): string =>
    `📐 <b>${esc(GRAMMAR_COPY.sectionTitle)}</b>\n\n` +
    topics
      .map((t) =>
        [
          `<b>${esc(GRAMMAR_COPY.moduleLabel(t.number))} · ${esc(t.title)}</b>`,
          `<i>${esc(t.subtitle)}</i>`,
          GRAMMAR_COPY.progressLine(t.progress.answered, t.progress.total),
          ...t.weak.slice(0, 1).map((w) => esc(GRAMMAR_COPY.weakLine(w.verb, w.pronoun))),
        ].join('\n'),
      )
      .join('\n\n'),
  /** the menu of a topic: progress, one line about the exercises, the weak forms */
  gTopic: (topic: GrammarTopicDetail): string => {
    const answered = topic.exercises.reduce((sum, e) => sum + e.answered, 0);
    const total = topic.exercises.reduce((sum, e) => sum + e.total, 0);
    return [
      `<b>${esc(GRAMMAR_COPY.moduleLabel(topic.number))} · ${esc(topic.title)}</b>`,
      `<i>${esc(topic.subtitle)}</i>`,
      '',
      GRAMMAR_COPY.doneLine(answered, total),
      topic.exercises.map((e) => e.title).join(' · '),
      ...(variantLineOf(topic) === null ? [] : [esc(variantLineOf(topic)!)]),
      ...(topic.reference === null ? [] : ['Довідка — одним блоком.']),
      ...(topic.weak.length > 0
        ? ['', ...topic.weak.slice(0, 3).map((w) => esc(GRAMMAR_COPY.weakLine(w.verb, w.pronoun)))]
        : []),
    ].join('\n');
  },
  /** the reference table in a <pre> block: one row per verb, the singular or the plural forms */
  gReference: (topic: GrammarTopicDetail, plural: boolean): string => {
    // The reference is shown for a topic with a paradigm only (the handler checks it).
    if (topic.reference === null) throw new Error(`topic ${topic.id} has no reference table`);
    const { reference } = topic;
    const columns = plural ? [3, 4, 5, 6] : [0, 1, 2];
    const headers = columns.map((p) => reference.pronouns[p]!.replace(' / ', '/'));
    const rows = reference.verbs.map((v) => [v.verb, ...columns.map((p) => v.forms[p]!)]);
    const all = [['', ...headers], ...rows];
    const widths = all[0]!.map((_, c) => Math.max(...all.map((r) => [...(r[c] ?? '')].length)));
    const line = (cells: string[]): string => cells.map((cell, c) => cell.padEnd(widths[c]!)).join(' ').trimEnd();
    const table = all.map((r) => esc(line(r)));
    return (
      `<b>${esc(topic.title)} · ${plural ? 'Множина' : 'Однина'}</b>\n<pre>${table.join('\n')}</pre>`
    );
  },
  /** the vocabulary of a module: the counts, then every group with its words and their status */
  gWords: (topic: GrammarTopicDetail, words: readonly ModuleWordDto[]): string => {
    const groups = WORD_GROUP_ORDER.flatMap((group) => {
      const inGroup = words.filter((w) => w.group === group);
      if (inGroup.length === 0) return [];
      return [
        '',
        `<b>${esc(topic.wordGroupLabels[group])}</b>`,
        ...inGroup.map((w) => `${WORD_STATUS_MARK[w.status]} <b>${esc(w.de)}</b> — ${esc(w.uk)}`),
      ];
    });
    return [
      `<b>${esc(GRAMMAR_COPY.moduleLabel(topic.number))} · ${esc(GRAMMAR_COPY.wordsTitle)}</b>`,
      `${esc(GRAMMAR_COPY.wordsLine(topic.words.added, topic.words.total, topic.words.learned))}`,
      ...groups,
    ].join('\n');
  },
  /** the result of «Додати всі»; `batch` undo is offered by the keyboard of the message */
  gWordsAdded: (r: ModuleWordsAddResult): string => {
    if (r.added === 0) return GRAMMAR_COPY.wordsAllAdded;
    const head = `➕ ${esc(GRAMMAR_COPY.wordsAdded(r.added))}. Тренуй їх у 🎯`;
    return r.alreadyHad > 0 ? `${head}\n<i>Уже були у твоїх словах: ${r.alreadyHad}</i>` : head;
  },
  gNotRunning: 'Зараз раунд не йде. Почати — /modules',
  gIdle: `${GRAMMAR_COPY.roundIdle}\nСписок модулів — /modules`,
  /** the prompt of the current item; the header is the progress of the round and the exercise */
  gPrompt: (state: Extract<GrammarRoundState, { status: 'active' }>, exerciseTitle: string, opts: { photo?: boolean } = {}): string => {
    const q: GrammarPrompt = state.current;
    const spoiler = (text: string): string => `Підказка: <tg-spoiler>${esc(text)}</tg-spoiler>`;
    const modeOf = (variant: string): string => (variant === 'official' ? '🕐 офіційний' : '💬 розмовний');
    // A sentence with two gaps (a separable verb) says so: both parts go in.
    const twoGaps = (de: string): string[] => (gapCount(de) === 2 ? [`<i>${esc(GRAMMAR_COPY.twoGapsHint)}</i>`] : []);
    let lines: string[];
    switch (q.exercise) {
      case 'sentences':
        lines = [
          `<b>${esc(q.de)}</b>`,
          `<tg-spoiler>${esc(q.uk)}${q.hint ? ` · ${esc(q.hint)}` : ''}</tg-spoiler>`,
          ...twoGaps(q.de),
          // no infinitive in a topic without a paradigm: the word is the answer itself
          ...(q.infinitive === null ? [] : [`Дієслово: <tg-spoiler>${esc(q.infinitive)}</tg-spoiler>`]),
        ];
        break;
      case 'context':
        lines = [`<b>${esc(q.uk)}</b>`, esc(q.de), ...twoGaps(q.de)];
        break;
      case 'forms':
        lines = [`<b>${esc(q.pronoun)} · ${esc(q.verb)}</b>`];
        break;
      case 'pictures':
        // no image in the chat (text messages only): the emoji and the description; the translation is behind a spoiler
        lines = [`${q.emoji} <b>${esc(q.alt)}</b>`, `<tg-spoiler>${esc(q.uk)}</tg-spoiler>`, esc(GRAMMAR_COPY.picturesAsk)];
        break;
      case 'table':
        lines = [`<b>${esc(q.verb)} · ${esc(q.pronoun)}</b>`, esc(q.uk)];
        break;
      case 'clock-face':
        // a photo of the dial carries this as its caption; without one the hands are described in words
        lines = [
          ...(opts.photo === true ? [] : [`🕰 ${esc(clockDescriptionUk(q.h, q.m))}`]),
          `${GRAMMAR_COPY.dayPartLabel[q.dayPart].emoji} <i>${esc(q.dayPart)}</i> · <b>${esc(GRAMMAR_COPY.clockAsk)}</b>`,
          `Режим: ${modeOf(q.variant)}`,
          spoiler(q.hint),
        ];
        break;
      case 'set-clock':
        lines = [`🕰 <b>${esc(q.de)}</b>${q.dayPart === null ? '' : ` (${esc(dayPartTag(q.dayPart))})`}`, `${esc(GRAMMAR_COPY.setClockAsk)}: <i>14:35</i>`];
        break;
      case 'register':
        lines = [
          `🔁 ${q.givenVariant === 'official' ? 'Офіційно' : 'Розмовно'}: <b>${esc(q.given)}</b>`,
          ...(q.dayPart === null ? [] : [esc(dayPartTag(q.dayPart))]),
          esc(GRAMMAR_COPY.registerAsk(q.variant)),
          spoiler(q.hint),
        ];
        break;
      case 'timetable':
        lines = [`<b>${esc(q.doc.title)}</b>`, preTable([q.doc.columns, ...q.doc.rows]), `❓ ${esc(q.question)}`, `<b>${esc(q.gap)}</b>`];
        break;
      case 'dialogue':
        lines = [...q.lines.map((l) => `${l.who} ${esc(l.de)}`), '', `❓ <b>${esc(q.question)}</b>`];
        break;
      case 'scene':
        lines = [`${q.emoji} <b>${esc(q.label)}</b>`, `${esc(GRAMMAR_COPY.sceneAsk)} <b>${esc(q.uk)}</b>`, spoiler(q.hint)];
        break;
      case 'transform':
        lines = [
          esc(q.ask ?? GRAMMAR_COPY.transformAsk),
          `<b><code>${esc(q.statement)}</code></b>${q.particle === null ? '' : ` (+ ${esc(q.particle)})`}`,
          ...(q.uk === null ? [] : [`<tg-spoiler>${esc(q.uk)}</tg-spoiler>`]),
        ];
        break;
      case 'three-forms':
        lines = [
          `<b>${esc(q.cue)}</b> (${esc(q.uk)})`,
          ...q.cells.map((cell) =>
            cell.itemId === q.itemId
              ? `▶ ${esc(cell.pronoun)} → ___`
              : cell.done
                ? `${esc(cell.pronoun)} → ✅ ${esc(cell.answer ?? '')}`
                : `   ${esc(cell.pronoun)} → `,
          ),
        ];
        break;
      case 'note': {
        const body = q.parts
          .map((part) => {
            if (part.kind === 'text') return esc(part.text);
            const inf = part.infinitive === null ? '' : ` (${esc(part.infinitive)})`;
            if (part.state === 'done') return `<b>${esc(part.text ?? '')}</b>`;
            return part.state === 'current' ? `▶ ___${inf}` : `___${inf}`;
          })
          .join('');
        lines = [`📝 ${esc(GRAMMAR_COPY.noteAsk)}`, `<blockquote>${esc(q.greeting)}\n${body}\n${esc(q.signature)}</blockquote>`];
        break;
      }
      case 'word-order':
        lines = [esc(GRAMMAR_COPY.wordOrderAsk), q.tiles.map((t) => `<code>${esc(t)}</code>`).join(' '), `<i>${esc(q.uk)}</i>`];
        break;
      case 'contrast':
        lines = [
          `<b>${esc(q.cue)}</b>`,
          ...q.lines.map((line) =>
            line.state === 'done'
              ? `✅ ${esc(line.de.replace('___', line.answer ?? ''))} <i>${esc(line.label ?? '')}</i>`
              : line.state === 'current'
                ? `▶ <b>${esc(line.de)}</b>`
                : `   ${esc(line.de)}`,
          ),
          spoiler(q.uk),
        ];
        break;
      case 'place':
        // the drawing is a photo with this text as its caption (handlers/grammar.ts)
        lines = [`<b>${esc(q.de)}</b>`, esc(q.noun), spoiler(q.uk)];
        break;
    }
    // a time in digits has no umlauts to fold
    const footer = q.exercise === 'set-clock' ? '' : '\n\n<i>ü можна писати як ue</i>';
    return `<b>${esc(GRAMMAR_COPY.progressLine(state.progress.answered, state.progress.total))}</b> · ${esc(exerciseTitle)}\n\n${lines.join('\n')}${footer}`;
  },
  /**
   * The menu of one exercise (edits the topic's message): the progress of the exercise, or «Пройдено ✓» when every item
   * was answered once. The buttons are GRAMMAR_COPY's, as on the web.
   */
  gExercise: (topic: GrammarTopicDetail, exercise: GrammarExercise): string =>
    [
      `<b>${esc(GRAMMAR_COPY.moduleLabel(topic.number))} · ${esc(topic.title)}</b>`,
      `<b>${esc(exercise.title)}</b>`,
      '',
      esc(exercise.done ? GRAMMAR_COPY.exerciseDone : GRAMMAR_COPY.doneLine(exercise.answered, exercise.total)),
    ].join('\n'),
  /**
   * The verdict of one answer; «Чому» is shown after a wrong answer and, for the context exercise, after every answer.
   * The form translation («ihr möchtet — ви хотіли б») follows the verdict line whenever the item has one.
   */
  gVerdict: (result: GrammarAnswerResult, showWhy: boolean): string => {
    const why = `\n<i>${GRAMMAR_COPY.why}:</i> ${esc(result.why)}`;
    const hint = result.otherFormHint === null ? '' : `\n${esc(result.otherFormHint)}`;
    const translation = result.formTranslation === null ? '' : `\n<i>${esc(result.formTranslation)}</i>`;
    const note = result.note === null || result.verdict !== 'correct' ? '' : `\n💬 ${esc(result.note)}`;
    const detail = verdictDetail(result);
    if (result.revealed) return `🤷 <b>Правильно: ${esc(result.expected)}</b>${translation}${detail}${why}${hint}`;
    if (result.verdict === 'correct') return `✅ <b>Правильно</b>${translation}${note}${detail}${showWhy ? why : ''}`;
    return `❌ <b>Неправильно.</b> Правильно: <b>${esc(result.expected)}</b>${translation}${detail}${why}${hint}`;
  },
  /** «Чому» after a verdict: always after a wrong one, and after every answer of GRAMMAR_ALWAYS_WHY kinds. */
  gShowWhy: (result: GrammarAnswerResult, exercise: GrammarExerciseKind | null): boolean =>
    result.verdict === 'wrong' || (exercise !== null && GRAMMAR_ALWAYS_WHY.has(exercise)),
  /** the end of a round (or of a stopped one): the counters and the weak forms of the round */
  gSummary: (s: GrammarRoundSummary, stopped: boolean): string => {
    const head = stopped ? `⏹ ${esc(GRAMMAR_COPY.roundDone)}.` : `<b>${esc(GRAMMAR_COPY.roundDone)}</b>`;
    if (s.answered === 0) return `${head}\n${GRAMMAR_COPY.emptyRound}`;
    const lines = [head, `<b>${esc(GRAMMAR_COPY.roundLine(s.correct, s.total))}</b>`, `✅ ${s.correct} · ❌ ${s.wrong}`];
    if (s.weak.length > 0) lines.push(`Слабкі у цьому раунді: ${s.weak.map((w) => esc(w.label)).join(', ')}`);
    return lines.join('\n');
  },
  /** the title of an exercise of a topic, as the content defines it */
  gExerciseTitle: (topicId: string, kind: GrammarPrompt['exercise']): string =>
    getGrammarTopic(topicId)?.exercises.find((e) => e.kind === kind)?.title ?? kind,

  // ───────── app & login ─────────
  app: (loginUrl: string, publicHttps: boolean): string =>
    `📱 <b>Застосунок «Слова»</b>\nТі самі слова й прогрес — у зручному вікні.\n\n` +
    `Щоб увійти в браузері на комп’ютері чи в іншому браузері, скопіюй одноразове посилання ` +
    `(діє ${Math.round(LOGIN_TOKEN_TTL_MS / 60_000)} хвилин) і встав його в адресний рядок:\n` +
    `<code>${esc(loginUrl)}</code>\n\n` +
    (publicHttps
      ? `<i>Кнопка «${BTN.openBrowser}» на телефоні відкриває вбудований браузер Telegram — вхід залишиться в ньому.</i>`
      : `<i>Локальний режим: посилання відкриється лише на цьому комп’ютері.</i>`),
  loggedOutEverywhere: (sessions: number): string =>
    `🔒 Усі входи в застосунок скасовано${sessions > 0 ? ` (${sessions})` : ''}, невикористані посилання більше не діють.\nУвійти знову — /app`,
} as const;
