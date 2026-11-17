// Every Ukrainian string of the web UI. Components never contain literal UI text.
// Wording shared with the bot (verdicts, mode names, stage names, help, add errors) comes from @words/core.
import {
  ANSWER_FORMS,
  APP_NAME,
  CARD_FORMS,
  DAY_FORMS,
  MAX_BULK_TEXT_LENGTH,
  MAX_SIDE_LENGTH,
  countUk,
  langInstrumental,
  type SideErrorCode,
} from '@words/core';
import { TENANT } from './lib/tenant';

export const S = {
  appName: APP_NAME,

  common: {
    loading: 'Завантаження…',
    retry: 'Спробувати ще раз',
    cancel: 'Скасувати',
    close: 'Закрити',
    save: 'Зберегти',
    remove: 'Видалити',
    done: 'Готово',
    more: 'Показати ще',
    /** asked before a sheet with unsaved input is closed */
    discardTitle: 'Закрити без збереження?',
    discardBody: 'Введений текст не збережеться.',
    discard: 'Закрити',
    keepEditing: 'Залишитись',
  },

  errors: {
    network: 'Немає зв’язку. Перевір інтернет і спробуй ще раз.',
    generic: 'Щось пішло не так. Спробуй ще раз.',
    sessionExpired: 'Сесія завершилась. Увійди ще раз.',
    sessionExpiredTelegram: 'Сесія завершилась. Закрий і відкрий застосунок ще раз.',
    loadFailed: 'Не вдалося завантажити дані.',
    rateLimited: 'Забагато запитів. Спробуй за хвилину.',
  },

  tabs: {
    train: 'Навчання',
    words: 'Слова',
    stats: 'Статистика',
    settings: 'Налаштування',
  },

  landing: {
    tagline:
      TENANT === 'en'
        ? 'Картки для англійських слів: бачиш слово — пишеш переклад.'
        : 'Картки для німецьких слів: бачиш слово — пишеш переклад.',
    howTitle: 'Як увійти',
    steps: ['Відкрий бота в Telegram.', 'Надішли йому команду /app.', 'Перейди за посиланням — і ти в застосунку.'],
    openBot: 'Відкрити бота в Telegram',
    botUnavailable: 'Бот зараз недоступний. Спробуй трохи пізніше.',
    linkInvalid: 'Посилання вже недійсне. Попроси в бота нове: /app',
    signingIn: 'Входимо…',
    devLogin: 'Увійти як тестовий користувач',
    /** toast after a login through a link, so that a switched account never goes unnoticed */
    signedIn: (firstName: string): string => `Вхід виконано: ${firstName || 'користувач'}`,
  },

  sound: {
    on: 'Звук увімк.',
    off: 'Звук вимк.',
    turnOn: 'Увімкнути звук',
    turnOff: 'Вимкнути звук',
  },

  train: {
    idleTitle: 'Потренуємось?',
    idleTotal: (total: number): string => `Усього: ${countUk(total, CARD_FORMS)}`,
    start: 'Почати',
    noCardsTitle: 'Поки що немає слів',
    noCardsBody: 'Додай кілька слів — і можна тренуватися.',
    addWords: 'Додати слова',
    inputLabel: 'Твій переклад',
    inputPlaceholder: (answerLang: string): string => `Напиши ${langInstrumental(answerLang)}…`,
    /** the placeholder of a time in digits («Постав годинник») */
    timePlaceholder: '14:35',
    check: 'Перевірити',
    idk: 'Не знаю',
    stop: 'Завершити',
    next: 'Далі',
    umlautKeysLabel: 'Німецькі літери',
    insertLetter: (letter: string): string => `Вставити ${letter}`,
    hideKeyboard: 'Сховати клавіатуру',
    expandPrompt: 'Показати повністю',
    summaryTitle: 'Тренування завершено',
    summaryEmpty: 'Цього разу без відповідей.',
    summaryLine: (answered: number): string => countUk(answered, ANSWER_FORMS),
    again: 'Почати знову',
    toStats: 'До статистики',
  },

  words: {
    title: 'Слова',
    count: (total: number): string => countUk(total, CARD_FORMS),
    searchPlaceholder: 'Пошук',
    searchClear: 'Очистити пошук',
    legendLabel: 'Позначки:',
    add: 'Додати',
    shown: (shown: number, total: number): string => `Показано ${shown} з ${total}`,
    emptyTitle: 'Тут поки порожньо',
    emptyBody: 'Додай перше слово — у форматі «слово --- переклад» або через форму.',
    emptyAction: 'Додати перше слово',
    nothingFound: (query: string): string => `За запитом «${query}» нічого не знайдено.`,
    undoBanner: (count: number): string => `Щойно додано: ${countUk(count, CARD_FORMS)}`,
    undo: 'Скасувати',
    undone: (removed: number): string => `Скасовано додавання: ${countUk(removed, CARD_FORMS)}`,
    undoUnavailable: 'Скасувати вже не можна.',
  },

  add: {
    title: 'Нові слова',
    tabOne: 'Одне слово',
    tabBulk: 'Списком',
    foreignLabel: (foreignLang: string): string => `Слово (${langInstrumental(foreignLang)})`,
    nativeLabel: (nativeLang: string): string => `Переклад (${langInstrumental(nativeLang)})`,
    submitOne: 'Додати',
    addedOne: (foreign: string, native: string): string => `Додано: ${foreign} — ${native}`,
    duplicateOne: 'Така картка вже є.',
    bulkLabel: 'Один рядок — одна картка',
    bulkPlaceholder:
      TENANT === 'en'
        ? 'scowled - нахмурився\nhurriedly - квапливо\nto give up - здаватися'
        : 'der Hund, die Hunde --- собака\ndie Katze, die Katzen --- кішка\nlaufen --- бігти',
    bulkHint: 'Формат: слово --- переклад. Порядок мов не важливий, замість --- підійде й тире.',
    bulkTooLong: `Забагато тексту за раз — розбий список на частини (максимум ${MAX_BULK_TEXT_LENGTH} символів).`,
    submitBulk: 'Додати все',
    resultErrorsHint: 'Ці рядки залишились у полі — виправ і додай ще раз.',
    undoBatch: 'Скасувати додавання',
  },

  card: {
    title: 'Картка',
    foreignLabel: 'Слово',
    nativeLabel: 'Переклад',
    level: (box: number): string => `рівень ${box}/5`,
    notSeen: 'ще не було',
    added: (date: string): string => `Додано ${date}`,
    saved: 'Збережено.',
    deleteTitle: 'Видалити цю картку?',
    deleteBody: 'Прогрес теж зникне.',
    deleted: 'Картку видалено.',
    gone: 'Цієї картки вже немає.',
    duplicate: 'Така картка вже є.',
    fieldError: {
      empty_side: 'Поле не може бути порожнім.',
      too_long: `Задовго: максимум ${MAX_SIDE_LENGTH} символів.`,
      multiple_separators: 'Без «---»: тут лише одна частина картки.',
      plural_missing: 'Іменник пишемо з множиною: der Hund, die Hunde. Немає множини — (Sg.), лише множина — (Pl.).',
    } satisfies Record<SideErrorCode, string>,
  },

  stats: {
    title: 'Статистика',
    today: 'Сьогодні',
    todayAnswers: (n: number): string => countUk(n, ANSWER_FORMS),
    streak: 'Серія',
    streakValue: (days: number): string => (days === 0 ? 'ще не почалась' : `${countUk(days, DAY_FORMS)} поспіль`),
    week: '7 днів',
    cards: 'Карток',
    queue: 'Черга',
    allTime: 'За весь час',
    allTimeValue: (answers: number): string => countUk(answers, ANSWER_FORMS),
    accuracy: (percent: number): string => `точність ${percent}%`,
    mode: (label: string): string => `Режим: ${label}`,
    weekdays: ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
  },

  modules: {

    showHint: 'Показати переклад',
    /** the second step of the sentence hint: the infinitive in brackets */
    showVerb: 'Показати дієслово',
    /** caption under the blurred sentence hint: it can be tapped */
    hintTap: 'Підказка · торкнись',
    /** caps label of the words block on the learning hub */
    wordsTitle: 'Слова',
    /** caps label of the modules block on the learning hub; also the title of the modules list */
    title: 'Модулі',
    loadFailed: 'Модулі поки не завантажились. Онови сторінку.',
    back: '‹ Навчання',
    referenceTitle: 'Таблиця дієслів',
    singular: 'Однина',
    plural: 'Множина',
    exercisesTitle: 'Вправи',
    weakTitle: 'Слабкі місця',
    repeatWeak: 'Повторити слабкі',
    stampCorrect: 'Правильно',
    stampWrong: 'Неправильно',
    stampRevealed: 'Показано',
    expected: 'Правильно:',
    transliterated: 'Зверни увагу на написання з ä, ö, ü, ß.',
    whyLabel: 'Чому',
    tableCheck: 'Перевірити всі',
    tableHint: 'Заповни всі форми й перевір разом.',
    tableReference: 'Таблиця',
    tableCell: (pronoun: string): string => `Форма для ${pronoun}`,
    cellDone: 'готово',
    summaryWeak: 'Слабкі у цьому раунді',
    again: 'Ще раунд',
    toModule: 'До модуля',
    roundFailed: 'Раунд не запустився. Спробуй ще раз.',
    /** the bulk add of the module words: «Додати всі в мої слова (12)» */
    addAll: (available: number): string => `Додати всі в мої слова (${available})`,
    wordsShow: 'Показати слова',
    wordsHide: 'Сховати слова',
    wordsLoadFailed: 'Слова поки не завантажились. Спробуй ще раз.',
    /** the module card on the hub: «Слова: 12 з 42» */
    wordsCardLine: (added: number, total: number): string => `Слова: ${added} з ${total}`,
    /** the «+» of one module word, its accessible name */
    wordAdd: (word: string): string => `Додати ${word} в мої слова`,
    /** the mark of a word that is already in the user's words (its label for screen readers) */
    wordAddedMark: 'Вже в моїх словах',
    /** the mark of a learned word (its label for screen readers) */
    wordLearnedMark: 'Вивчено',
    /** the variant (режим) switch of a module page; also its accessible name */
    variantTitle: 'Режим',
    /** the time in digits after a verdict of «Години» */
    digitalTime: 'Цифрами',
    informal: 'Розмовно',
    official: 'Офіційно',
    /** the speaker that is the learner in a dialogue */
    you: 'Ти',
    trapsTitle: 'Пастки',
    tilesHint: 'Торкнись слова, щоб вставити',
    /** the accessible name of the dial; never the time itself */
    clockLabel: 'Годинник',
    /** the accessible name of a dial that shows the right time after a verdict */
    clockAnswerLabel: 'Годинник із правильним часом',
    /** the persons of the imperative card */
    personDu: 'du — одна людина',
    personIhr: 'ihr — кілька людей',
    personSie: 'Sie — ввічливо',
  },

  settings: {
    title: 'Налаштування',
    modeTitle: 'Режим тренування',
    modeNote: 'Режим спільний для бота й застосунку.',
    modeChanged: 'Режим змінено.',
    helpTitle: 'Як це працює',
    helpKeysTip: 'На екрані тренування є кнопки ä ö ü ß — вони вставляють літеру там, де стоїть курсор.',
    botTitle: 'Telegram-бот',
    botBody: 'Додавай слова й тренуйся просто в чаті — усе спільне із застосунком.',
    openBot: (username: string): string => `Відкрити @${username}`,
    accountTitle: 'Акаунт',
    account: (firstName: string, username: string | null): string =>
      `${firstName || 'Користувач'}${username ? ` (@${username})` : ''}`,
    logout: 'Вийти',
    logoutAll: 'Вийти на всіх пристроях',
    logoutAllHint: 'Завершує всі входи в застосунок і скасовує невикористані посилання для входу.',
    logoutAllDone: 'Усі входи скасовано.',
  },
} as const;
