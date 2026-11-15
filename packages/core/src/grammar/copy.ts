// Ukrainian copy of the grammar module, shared by the bot and the web (plain text, like ../copy.ts).
import { ANSWER_FORMS, countUk, pluralUk } from '../copy';
import type { ClockVariant, DayPart, OtherForm } from './types';

/** Ukrainian plural of «слово» for the module words. */
const WORD_FORMS: readonly [string, string, string] = ['слово', 'слова', 'слів'];

export const GRAMMAR_COPY = {
  /** caps label of the module list */
  sectionTitle: 'Граматика',
  moduleLabel: (n: number): string => `Модуль ${n}`,
  roundDone: 'Раунд завершено',
  /** «18 з 20 з першого разу» */
  roundLine: (correct: number, total: number): string => `${correct} з ${total} з першого разу`,
  /** «7 з 20» */
  progressLine: (answered: number, total: number): string => `${answered} з ${total}`,
  /** the exercise line of the module page, with the distinct items answered: «42 з 49 пройдено» */
  doneLine: (answered: number, total: number): string => `${answered} з ${total} пройдено`,
  /** the state of an exercise whose every item has been answered once */
  exerciseDone: 'Пройдено ✓',
  /** the exercise menu: the round of the items not answered yet (or, when all are, a new round of all) */
  continueExercise: 'Зробити вправу',
  againExercise: 'Пройти ще раз',
  /** the summary of a table round: the next verb's table (the «Ще раунд» of the other exercises) */
  nextTable: 'Наступна таблиця',
  /** the exercise menu, while a round of the exercise is open: «Продовжити (5 з 20)» */
  resumeRound: (answered: number, total: number): string => `Продовжити (${answered} з ${total})`,
  /** the exercise menu: a round of the items answered wrong; hidden when n is 0 */
  mistakesRound: (n: number): string => `Повторити помилки (${n})`,
  /** a «mistakes» round that has nothing to ask */
  noMistakes: 'Помилок у цій вправі немає.',
  /** round with no answers */
  emptyRound: 'Цього разу без відповідей.',
  /** the round ended by itself after GRAMMAR_ROUND_IDLE_MS */
  roundIdle: 'Раунд завершився — почни новий.',
  noWeak: 'Слабких місць поки немає.',
  why: 'Чому',
  /** the retype prompt after a wrong answer or «Не знаю» */
  retypeLabel: (form: string): string => `Напиши ще раз: ${form}`,
  /** the retype hint under the field */
  retypeHint: 'Друкуй форму, щоб запам’ятати.',
  /** a weak form in a list: «Слабке: dürfen (ihr)»; without a pronoun (a lexicon word): «Слабке: glücklich» */
  weakLine: (verb: string, pronoun: string): string => (pronoun === '' ? `Слабке: ${verb}` : `Слабке: ${verb} (${pronoun})`),
  /** weak form label: «dürfen · ihr»; without a pronoun: «glücklich» */
  formLabel: (verb: string, pronoun: string): string => (pronoun === '' ? verb : `${verb} · ${pronoun}`),
  /** the hint under a sentence with two gaps (a separable verb): both parts go in, separated by a space */
  twoGapsHint: 'Два пропуски — впиши обидві частини через пробіл',
  /** the caption under a picture («Картинки») */
  picturesAsk: 'Як це німецькою?',
  wrongCount: (n: number): string => countUk(n, ['помилка', 'помилки', 'помилок']),
  /** the line of the stats message: «Модулі: 412 відповідей, точність 83%» */
  statsLine: (answers: number, accuracy: number): string => `Модулі: ${countUk(answers, ANSWER_FORMS)}, точність ${accuracy}%`,
  /** the caption of the module words: «Слова модуля» */
  wordsTitle: 'Слова модуля',
  /** «12 з 42 додано · 3 вивчено»; `added` includes the learned ones */
  wordsLine: (added: number, total: number, learned: number): string => `${added} з ${total} додано · ${learned} вивчено`,
  /** «Додано 5 слів у твої слова» */
  wordsAdded: (n: number): string => `Додано ${n} ${pluralUk(n, WORD_FORMS)} у твої слова`,
  /** nothing new to add: every word of the module is already in the user's words */
  wordsAllAdded: 'Усі слова модуля вже є у твоїх словах.',

  // ── «Години» and «Імператив» ──
  /** the soft reject of digits in a words exercise: nothing is recorded, the field stays */
  writeInWords: 'Напиши словами — цифри тут не рахуються.',
  /** the soft reject of words in «Постав годинник» */
  writeInDigits: 'Напиши час цифрами, наприклад 14:35.',
  clockAsk: 'Wie spät ist es?',
  setClockAsk: 'Напиши час цифрами',
  /** «Офіційно ↔ розмовно»: the register to answer in */
  registerAsk: (target: ClockVariant): string => (target === 'informal' ? 'Скажи розмовно:' : 'Скажи офіційно:'),
  /** the variant line of a module menu: «Режим: 💬 розмовний» */
  variantLine: (emoji: string, label: string): string => `Режим: ${emoji} ${label.toLowerCase()}`,
  /** the toast after a switch: «Режим: офіційний» */
  variantChanged: (label: string): string => `Режим: ${label.toLowerCase()}`,
  /** the distractor times of a dialogue: «Пастки: 19:00, 20:15» */
  trapsLine: (times: readonly string[]): string => `Пастки: ${times.join(', ')}`,
  sceneAsk: 'Скажи:',
  transformAsk: 'Перетвори на наказ:',
  wordOrderAsk: 'Збери речення:',
  noteAsk: 'Допиши записку',
  /** the tag of a part of the day: emoji and Ukrainian name */
  dayPartLabel: {
    nachts: { emoji: '🌙', uk: 'ніч' },
    morgens: { emoji: '🌅', uk: 'ранок' },
    vormittags: { emoji: '☀️', uk: 'до обіду' },
    mittags: { emoji: '🍽', uk: 'обід' },
    nachmittags: { emoji: '🌇', uk: 'після обіду' },
    abends: { emoji: '🌆', uk: 'вечір' },
  } as const satisfies Record<DayPart, { emoji: string; uk: string }>,
} as const;

/** The pronoun label in copy; `labels` = the topic's pronounLabels. */
export function pronounLabel(p: number, labels: readonly string[]): string {
  return labels[p] ?? String(p);
}

/**
 * The hint shown on a wrong answer that is another form of the same paradigm or of another verb:
 * «Це форма для ich / er / sie / es. Для du — musst.» or «Це форма дієслова können. Для du — musst.»
 */
export function grammarOtherFormHint(otherForm: OtherForm, p: number, form: string, labels: readonly string[]): string {
  if (otherForm.kind === 'prefix') return `Префікс ${otherForm.prefix} іде в кінець речення: ${form}.`;
  const asked = `Для ${pronounLabel(p, labels)} — ${form}.`;
  if (otherForm.kind === 'person') {
    return `Це форма для ${otherForm.p.map((q) => pronounLabel(q, labels)).join(' / ')}. ${asked}`;
  }
  return `Це форма дієслова ${otherForm.verb}. ${asked}`;
}
