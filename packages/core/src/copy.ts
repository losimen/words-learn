// Ukrainian copy shared by the bot and the web app, so both say the same thing in the same words.
// Plain text only (no HTML): the bot escapes and decorates it, the web renders it as text.
import { MAX_BOX, MAX_BULK_LINES, MAX_CARDS_PER_USER, MAX_SIDE_LENGTH } from './constants';
import { PLURAL_COPY } from './nouns';
import type { AlmostReason, Direction, Mode, ParseErrorCode, Stage, Verdict } from './types';

export const APP_NAME = 'Слова';

// ── plurals ──
export type PluralForms = readonly [one: string, few: string, many: string];

/** Ukrainian plural form for `n`: 1 картка, 2 картки, 5 карток, 11 карток, 21 картка. */
export function pluralUk(n: number, forms: PluralForms): string {
  const abs = Math.abs(n);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

/** `${n} ${pluralUk(n, forms)}`, e.g. "3 картки". */
export function countUk(n: number, forms: PluralForms): string {
  return `${n} ${pluralUk(n, forms)}`;
}

export const CARD_FORMS: PluralForms = ['картка', 'картки', 'карток'];
export const ANSWER_FORMS: PluralForms = ['відповідь', 'відповіді', 'відповідей'];
export const DAY_FORMS: PluralForms = ['день', 'дні', 'днів'];
export const LINE_FORMS: PluralForms = ['рядок', 'рядки', 'рядків'];
export const REVIEW_FORMS: PluralForms = ['повторення', 'повторення', 'повторень'];
export const NEW_QUESTION_FORMS: PluralForms = ['нове запитання', 'нові запитання', 'нових запитань'];

// ── languages, directions, modes ──
interface LangCopy {
  /** nominative, lower case: "німецька" */
  name: string;
  /** instrumental, lower case: "німецькою" */
  instrumental: string;
  flag: string;
}
const LANGS: Readonly<Record<string, LangCopy>> = {
  de: { name: 'німецька', instrumental: 'німецькою', flag: '🇩🇪' },
  en: { name: 'англійська', instrumental: 'англійською', flag: '🇬🇧' },
  uk: { name: 'українська', instrumental: 'українською', flag: '🇺🇦' },
};

export function langName(code: string): string {
  return LANGS[code]?.name ?? code.toUpperCase();
}
export function langInstrumental(code: string): string {
  return LANGS[code]?.instrumental ?? code.toUpperCase();
}
export function langFlag(code: string): string {
  return LANGS[code]?.flag ?? code.toUpperCase();
}

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Compact marker shown above a prompt: "🇩🇪 → 🇺🇦". */
export function directionMarker(direction: Direction, foreignLang: string, nativeLang: string): string {
  return direction === 'foreign_to_native'
    ? `${langFlag(foreignLang)} → ${langFlag(nativeLang)}`
    : `${langFlag(nativeLang)} → ${langFlag(foreignLang)}`;
}

/** "Німецька → українська". */
export function directionLabel(direction: Direction, foreignLang: string, nativeLang: string): string {
  return direction === 'foreign_to_native'
    ? `${capitalize(langName(foreignLang))} → ${langName(nativeLang)}`
    : `${capitalize(langName(nativeLang))} → ${langName(foreignLang)}`;
}

/** "Випадково" | "Німецька → українська" | "Українська → німецька". */
export function modeLabel(mode: Mode, foreignLang: string, nativeLang: string): string {
  return mode === 'random' ? 'Випадково' : directionLabel(mode, foreignLang, nativeLang);
}

/** One-line explanation of a mode. */
export function modeHint(mode: Mode, foreignLang: string, nativeLang: string): string {
  if (mode === 'random') return 'Обидва напрямки впереміш.';
  return mode === 'foreign_to_native'
    ? `Бачиш слово ${langInstrumental(foreignLang)} — пишеш ${langInstrumental(nativeLang)}.`
    : `Бачиш слово ${langInstrumental(nativeLang)} — пишеш ${langInstrumental(foreignLang)}.`;
}

export const MODE_ORDER: readonly Mode[] = ['random', 'foreign_to_native', 'native_to_foreign'];

// ── the queue ──
/**
 * What waits in the trainer right now. `due` and `fresh` count QUESTIONS, i.e. (card, direction) items of the current
 * mode — in the "random" mode every card is two questions — so the unit is named and never mistaken for cards.
 */
export function queueLine(c: { due: number; fresh: number }): string {
  const parts: string[] = [];
  if (c.due > 0) parts.push(countUk(c.due, REVIEW_FORMS));
  if (c.fresh > 0) parts.push(countUk(c.fresh, NEW_QUESTION_FORMS));
  return parts.length === 0 ? 'На зараз нічого не чекає — можна практикуватись.' : `На зараз: ${parts.join(' і ')}.`;
}

// ── stages ──
export const STAGE_COPY: Readonly<Record<Stage, { emoji: string; one: string; group: string }>> = {
  new: { emoji: '⚪️', one: 'нова', group: 'нові' },
  learning: { emoji: '🟡', one: 'вчу', group: 'вчу' },
  learned: { emoji: '🟢', one: 'вивчена', group: 'вивчені' },
};

// ── verdicts ──
export interface VerdictCopyInput {
  verdict: Verdict;
  revealed: boolean;
  reason: AlmostReason | null;
  /** the entry the card asks for, needed (and used) only for reason 'verb_form' */
  dictionaryForm?: string | null;
  transliterated: boolean;
  articleMismatch: boolean;
  umlautMissing: boolean;
  /** the user overruled the verdict: the answer is an alternative translation */
  accepted?: boolean;
}
export interface VerdictCopy {
  emoji: string;
  title: string;
  /** second sentence explaining the verdict; null when there is nothing to add */
  note: string | null;
}

const ALMOST_NOTES: Readonly<Record<Exclude<AlmostReason, 'verb_form'>, string>> = {
  typo: 'Є одруківка.',
  spacing: 'Перевір пробіли й дефіси.',
  article_missing: 'Не вистачає артикля — спитаю ще раз.',
  article_extra: 'На картці немає артикля — допиши його в картку, і я перевірятиму й артикль.',
  plural_missing: PLURAL_COPY.note,
};
/** Names the entry the card asks for (the whole accepted text), so that the learner types exactly that. */
const verbFormNote = (entry: string | null | undefined): string =>
  entry ? `Це форма дієслова. Напиши початкову форму: ${entry}.` : 'Це форма дієслова. Напиши початкову форму.';
const UMLAUT_NOTE = 'Тут потрібна літера з умлаутом або ß. Немає їх на клавіатурі — пиши ae, oe, ue, ss.';

/** The wording of a verdict; identical in the bot and on the web. */
export function verdictCopy(o: VerdictCopyInput): VerdictCopy {
  if (o.accepted === true) return { emoji: '✅', title: 'Зараховано', note: ACCEPT_COPY.note };
  if (o.revealed) return { emoji: '💡', title: 'Ось відповідь', note: null };
  if (o.verdict === 'correct') {
    return { emoji: '✅', title: 'Правильно!', note: o.transliterated ? 'Зверни увагу на написання з ä, ö, ü, ß.' : null };
  }
  if (o.verdict === 'almost') {
    const note = o.umlautMissing ? UMLAUT_NOTE : o.reason === 'verb_form' ? verbFormNote(o.dictionaryForm) : o.reason ? ALMOST_NOTES[o.reason] : null;
    return { emoji: '🟡', title: 'Майже!', note };
  }
  return { emoji: '❌', title: 'Неправильно', note: o.articleMismatch ? 'Інший артикль.' : o.umlautMissing ? UMLAUT_NOTE : null };
}

/** "Рівень 1 → 2 з 5" when an answer moved the item to another level, otherwise null. Shown under the verdict. */
export function levelChangeCopy(boxBefore: number, boxAfter: number): string | null {
  return boxBefore === boxAfter ? null : `Рівень ${boxBefore} → ${boxAfter} з ${MAX_BOX}`;
}

/**
 * Whether «Мій переклад теж правильний» may overrule this verdict: a typed answer that was not right. A missing or a
 * different article cannot be overruled: the alternative card would accept the word without its gender from then on.
 */
export function canOverrule(o: Pick<VerdictCopyInput, 'verdict' | 'reason' | 'articleMismatch'> & { answer: string | null }): boolean {
  return o.answer !== null && o.verdict !== 'correct' && o.reason !== 'article_missing' && o.reason !== 'plural_missing' && !o.articleMismatch;
}

/** «Мій переклад теж правильний»: the user overrules a wrong / almost verdict (TrainingService.accept). */
export const ACCEPT_COPY = {
  button: '✍️ Мій переклад теж правильний',
  /** under the overruled verdict */
  note: 'Твою відповідь додано як альтернативний переклад.',
  /** precedes «prompt — answer», the pair just added (web feedback panel) */
  addedLabel: 'Додано переклад:',
  /** toast / callback answer; `pair` = «foreign — native» of the card with the alternative translation */
  done: (pair: string): string => `Зараховано. Альтернативний переклад: ${pair}`,
  /** the answer can no longer be overruled (another one was given since, or the session ended) */
  unavailable: 'Цю відповідь уже не можна зарахувати.',
} as const;

export const FEEDBACK_COPY = {
  /** precedes the canonical answer */
  expectedLabel: 'Правильно:',
  yourAnswerLabel: 'Твоя відповідь:',
  alsoAcceptedLabel: 'Також підходить:',
  /** precedes "foreign — native" of the user's other card whose text the answer was (AnswerOutcome.confusedWith) */
  confusedLabel: 'Це інше слово з твоїх карток:',
  practiceNote: 'Усе на зараз повторено — далі вільна практика.',
  /** the question on screen is no longer the current one (its card was deleted, or the trainer moved on) */
  questionChanged: 'Запитання оновилось — ось актуальне.',
  /** the session ended by itself after TRAINING_IDLE_MS without an answer */
  sessionPaused: 'Тренування стало на паузу, поки тебе не було.',
} as const;

// ── add / parse errors ──
export const ADD_ERROR_COPY: Readonly<Record<ParseErrorCode | 'card_limit', string>> = {
  no_separator: 'немає роздільника ---',
  multiple_separators: 'зайвий роздільник ---',
  empty_side: 'одна з частин порожня',
  too_long: `задовгий текст (максимум ${MAX_SIDE_LENGTH} символів)`,
  too_many_lines: `забагато рядків (максимум ${MAX_BULK_LINES} за раз)`,
  plural_missing: PLURAL_COPY.missing,
  card_limit: `досягнуто ліміту в ${MAX_CARDS_PER_USER} карток`,
};

/** The line format, shown wherever the user is told how to add a card. */
export const ADD_FORMAT_EXAMPLE = 'der Hund, die Hunde --- собака';

/** ADD_FORMAT_EXAMPLE of a foreign language: the English tenant writes cards the way a reader copies words from a book. */
export function addFormatExample(foreignLang: string): string {
  return foreignLang === 'en' ? 'scowled - нахмурився' : ADD_FORMAT_EXAMPLE;
}

/** A second example line for the how-to of adding words. */
export function addFormatExample2(foreignLang: string): string {
  return foreignLang === 'en' ? 'How are you? - Як справи?' : 'Wie geht’s? --- Як справи?';
}

/** The add report says the same on both surfaces; the lists are capped by the REPORT_*_MAX constants. */
export const ADD_REPORT_COPY = {
  added: (n: number): string => `Додано: ${n}`,
  nothingAdded: 'Нічого нового не додано.',
  duplicates: (n: number): string => `Уже є: ${n}`,
  problems: (n: number): string => `Не розібрано: ${n}`,
  /** after a capped list */
  more: (n: number): string => `…і ще ${n}`,
  /** precedes the quoted raw line of a problem */
  lineLabel: (line: number): string => `рядок ${line}`,
  /** shown under the report when some line has the problem 'no_separator' */
  separatorTip: 'Якщо телефон замінює --- на тире, постав чотири дефіси: слово ---- переклад.',
} as const;

// ── help / how-to ──
export interface HelpSection {
  title: string;
  body: string;
}

export const HELP_SECTIONS: readonly HelpSection[] = [
  {
    title: 'Як додати слова',
    body:
      'Напиши рядок у форматі «слово --- переклад», наприклад: der Hund, die Hunde --- собака. ' +
      'Іменник пиши з артиклем і множиною через кому; немає множини — допиши (Sg.), лише множина — (Pl.). ' +
      'Можна кілька рядків одразу — кожен стане окремою карткою. ' +
      'Порядок мов не важливий: німецьку й українську розпізнаю сам. ' +
      'Замість трьох дефісів підійде й тире. ' +
      'Якщо телефон сам замінює --- на тире і картка не додається, постав чотири дефіси: ----.',
  },
  {
    title: 'Тренування',
    body:
      'Бачиш слово — пишеш переклад. Великі й малі літери, розділові знаки та зайві пробіли не враховуються, ' +
      'а от порядок слів у реченні — так. Не знаєш — тисни «Не знаю», і я покажу відповідь.',
  },
  {
    title: 'Німецькі літери',
    body: 'Немає ä, ö, ü, ß на клавіатурі? Пиши ae, oe, ue, ss — зарахую як правильну відповідь і нагадаю, як пишеться насправді.',
  },
  {
    title: 'Артиклі',
    body:
      'der, die, das — частина слова: рід вчимо разом із ним, тому в відповіді німецькою пиши артикль. ' +
      'Інший артикль — помилка. Пропущений артикль — «майже»: картка втрачає рівень, і я одразу спитаю її ще раз. ' +
      'Обидва випадки не можна зарахувати як свій переклад.',
  },
  {
    title: 'Оцінки',
    body:
      '✅ Правильно — картка піднімається на рівень. ' +
      '🟡 Майже (одруківка, форма дієслова) — рівень не росте; нова чи забута картка стає на перший. ' +
      'Пропущений артикль — теж «майже», але картка втрачає рівень і повертається одразу. ' +
      '❌ Неправильно — картка повертається на початок і невдовзі з’явиться знову.',
  },
  {
    title: 'Повторення',
    body:
      'У кожної картки п’ять рівнів: повторення через 1, 3, 7, 14 і 30 днів. ' +
      'Спершу показую те, що пора повторити, потім нові слова. ' +
      'Коли все повторено, можна тренуватися далі: рівні від цього не ростуть, а помилка опустить картку на два рівні — і я одразу перепитаю.',
  },
  {
    title: 'Режими',
    body:
      'Випадково — обидва напрямки впереміш, прогрес у кожного напрямку свій, тож кожна картка — це два запитання. ' +
      'Або лише один напрямок: з німецької чи з української. ' +
      'Рід перевіряю лише з української: там артикль треба написати самому.',
  },
  {
    title: 'Синоніми',
    body:
      'Слово має кілька перекладів? Додай кілька карток з тим самим словом — зарахую будь-який із перекладів. ' +
      'Кілька перекладів через кому на одній картці доведеться вводити повністю. ' +
      'Уточнення в дужках, як-от «замок (на дверях)», можна не вводити.',
  },
];

/** HELP_SECTIONS of the English tenant: no articles, plurals or umlauts, and no grammar modules. */
export const HELP_SECTIONS_EN: readonly HelpSection[] = [
  {
    title: 'Як додати слова',
    body:
      'Напиши рядок у форматі «слово - переклад», наприклад: scowled - нахмурився. ' +
      'Можна кілька рядків одразу — кожен стане окремою карткою. ' +
      'Порядок мов не важливий: англійську й українську розпізнаю сам. ' +
      'Підійде дефіс із пробілами, тире або три дефіси (---). ' +
      'Виписуєш слова з книжки? Увімкни /record — і просто надсилай їх одне за одним.',
  },
  ...HELP_SECTIONS.filter((s) => s.title === 'Тренування'),
  {
    title: 'Оцінки',
    body:
      '✅ Правильно — картка піднімається на рівень. ' +
      '🟡 Майже (одруківка, форма дієслова) — рівень не росте; нова чи забута картка стає на перший. ' +
      '❌ Неправильно — картка повертається на початок і невдовзі з’явиться знову.',
  },
  ...HELP_SECTIONS.filter((s) => s.title === 'Повторення'),
  {
    title: 'Режими',
    body:
      'Випадково — обидва напрямки впереміш, прогрес у кожного напрямку свій, тож кожна картка — це два запитання. ' +
      'Або лише один напрямок: з англійської чи з української.',
  },
  ...HELP_SECTIONS.filter((s) => s.title === 'Синоніми'),
];

/** The help of a foreign language. */
export function helpSections(foreignLang: string): readonly HelpSection[] {
  return foreignLang === 'en' ? HELP_SECTIONS_EN : HELP_SECTIONS;
}
