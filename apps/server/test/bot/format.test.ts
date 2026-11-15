// bot/format.ts and the rendered examples of bot/messages.ts (spec 9.7).
import type { AddCardsResult, AnswerOutcome, CardDto, CardPage, Question, Stats, UserDto } from '@words/core';
import { describe, expect, it } from 'vitest';
import { escapeHtml, formatDate, sparkline, truncate } from '../../src/bot/format';
import { COMMANDS, M } from '../../src/bot/messages';

const user: UserDto = { id: 7, firstName: 'Тест', username: 'tester', foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' };

const card = (id: number, foreign: string, native: string, stage: CardDto['stage'] = 'new'): CardDto => ({
  id,
  foreign,
  native,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  progress: { foreign_to_native: null, native_to_foreign: null },
  stage,
});

const outcome = (patch: Partial<AnswerOutcome>): AnswerOutcome => ({
  questionId: 'q000000001',
  cardId: 1,
  direction: 'native_to_foreign',
  prompt: 'собака',
  expected: 'der Hund',
  answerLang: 'de',
  answer: 'Hund',
  verdict: 'almost',
  revealed: false,
  reason: 'article_missing',
  transliterated: false,
  articleMismatch: false,
  umlautMissing: false,
  dictionaryForm: null,
  confusedWith: null,
  alsoAccepted: [],
  boxBefore: 0,
  boxAfter: 1,
  accepted: false,
  ...patch,
});

const nextQuestion: Question = {
  id: 'q000000002',
  cardId: 2,
  direction: 'native_to_foreign',
  prompt: 'кішка',
  promptLang: 'uk',
  answerLang: 'de',
  tier: 'new',
  practiceStarted: false,
  askedAt: 1_700_000_000_000,
};

describe('format helpers', () => {
  it('escapeHtml escapes the three characters of Telegram HTML', () => {
    expect(escapeHtml('<a&b>')).toBe('&lt;a&amp;b&gt;');
  });

  it('truncate cuts to max code points with an ellipsis', () => {
    expect(truncate('abcdef', 4)).toBe('abc…');
    expect(truncate('abc', 4)).toBe('abc');
    expect(truncate('abcd', 4)).toBe('abcd');
    // code points, not UTF-16 units
    expect(truncate('😀😀😀😀😀', 4)).toBe('😀😀😀…');
  });

  it('sparkline draws one bar per value', () => {
    expect(sparkline([0, 0, 0, 0, 0, 0, 0])).toBe('▁▁▁▁▁▁▁');
    expect(sparkline([0, 3, 12, 7, 1, 0, 12])).toBe('▁▃█▆▂▁█');
    expect(sparkline([5, 5, 5, 5, 5, 5, 5])).toBe('███████');
  });

  it('formatDate renders the day of the instant in the given zone', () => {
    expect(formatDate(1_700_000_000_000, 'Europe/Kyiv')).toBe('15.11.2023');
    expect(formatDate(1_700_000_000_000, 'America/Los_Angeles')).toBe('14.11.2023');
  });
});

describe('message builders render exactly the examples of the spec', () => {
  it('add report with added, duplicate and problem lines', () => {
    const report: AddCardsResult = {
      added: [card(1, 'der Hund', 'собака'), card(2, 'die Katze <b>', 'кішка & кіт')],
      duplicates: [{ line: 3, raw: 'der Hund --- собака', existing: card(1, 'der Hund', 'собака') }],
      errors: [
        { line: 4, raw: 'Hund собака', error: 'no_separator' },
        { line: 5, raw: 'a --- b --- c', error: 'multiple_separators' },
      ],
      batchId: 1,
      undoableUntil: 1_700_000_900_000,
    };
    expect(M.addReport(report, false)).toBe(
      [
        '➕ Додано: 2',
        '• <b>der Hund</b> — собака',
        '• <b>die Katze &lt;b&gt;</b> — кішка &amp; кіт',
        '♻️ Уже є: 1',
        '• «der Hund --- собака»',
        '⚠️ Не розібрано: 2',
        '• рядок 4: «Hund собака» — немає роздільника ---',
        '• рядок 5: «a --- b --- c» — зайвий роздільник ---',
        '<i>Якщо телефон замінює --- на тире, постав чотири дефіси: слово ---- переклад.</i>',
      ].join('\n'),
    );
  });

  it('almost verdict followed by the next prompt', () => {
    expect(M.answerReply(outcome({}), nextQuestion, user)).toBe(
      ['🟡 <b>Майже!</b> Не вистачає артикля — спитаю ще раз.', 'Правильно: <b>der Hund</b>', 'Твоя відповідь: Hund', '<i>Рівень 0 → 1 з 5</i>', '', '🇺🇦 → 🇩🇪', '<b>кішка</b>'].join(
        '\n',
      ),
    );
  });

  it('revealed answer', () => {
    const revealed = outcome({ answer: null, verdict: 'wrong', revealed: true, reason: null, boxBefore: 3, boxAfter: 0 });
    expect(M.answerReply(revealed, nextQuestion, user)).toBe(
      ['💡 <b>Ось відповідь:</b> собака — <b>der Hund</b>', '<i>Рівень 3 → 0 з 5</i>', '', '🇺🇦 → 🇩🇪', '<b>кішка</b>'].join('\n'),
    );
  });

  it('wrong answer that is another card of the user', () => {
    const confused = outcome({
      prompt: 'любити',
      expected: 'lieben',
      answer: 'leben',
      verdict: 'wrong',
      reason: null,
      confusedWith: { foreign: 'leben', native: 'жити' },
      boxBefore: 2,
      boxAfter: 0,
    });
    expect(M.answerReply(confused, nextQuestion, user)).toBe(
      [
        '❌ <b>Неправильно.</b>',
        'Правильно: <b>lieben</b>',
        'Це інше слово з твоїх карток: <b>leben</b> — жити',
        '<i>Рівень 2 → 0 з 5</i>',
        '',
        '🇺🇦 → 🇩🇪',
        '<b>кішка</b>',
      ].join('\n'),
    );
  });

  it('list page with truncated sides and the page footer', () => {
    const page: CardPage = {
      items: [
        card(3, 'Ich habe einen sehr kleinen Hund zu Hause', 'У мене є дуже маленький собака вдома', 'learning'),
        card(2, 'die Katze', 'кішка', 'learned'),
        card(1, 'der Hund', 'собака', 'new'),
      ],
      total: 19,
      offset: 16,
      limit: 8,
      query: '',
    };
    expect(M.list(page, 8)).toBe(
      [
        '📚 <b>Мої слова</b> · 19',
        '',
        '1. 🟡 Ich habe einen sehr kleinen Hun… — У мене є дуже маленький собака …',
        '2. 🟢 die Katze — кішка',
        '3. ⚪️ der Hund — собака',
        '',
        'Сторінка 3 з 3',
      ].join('\n'),
    );
  });

  it('statistics', () => {
    const week = [0, 3, 12, 7, 0, 1, 21].map((answers, i) => ({ day: `2023-11-${String(9 + i).padStart(2, '0')}`, answers, correct: 0, almost: 0, wrong: 0 }));
    const stats: Stats = {
      totalCards: 42,
      stages: { new: 10, learning: 25, learned: 7 },
      due: 12,
      fresh: 20,
      today: { day: '2023-11-15', answers: 21, correct: 15, almost: 2, wrong: 4 },
      week,
      streakDays: 2,
      allTime: { answers: 340, correct: 255, almost: 40, wrong: 45 },
      accuracy: 75,
    };
    expect(M.stats(stats, 'random', user)).toBe(
      [
        '📊 <b>Статистика</b>',
        '',
        '<b>Сьогодні:</b> 21 відповідь · ✅ 15 · 🟡 2 · ❌ 4',
        '<b>Серія:</b> 2 дні поспіль 🔥',
        '<b>7 днів:</b> ▁▂▅▄▁▂█ · 44',
        '',
        '<b>Карток:</b> 42',
        '⚪️ нові 10 · 🟡 вчу 25 · 🟢 вивчені 7',
        'На зараз: 12 повторень і 20 нових запитань.',
        '',
        '<b>За весь час:</b> 340 відповідей, точність 75%',
        '<i>Режим: Випадково</i>',
      ].join('\n'),
    );
  });

  it('the command list is what Telegram accepts: lower-case names, short descriptions, no duplicates', () => {
    const names = COMMANDS.map((c) => c.command);
    expect(new Set(names).size).toBe(names.length);
    for (const c of COMMANDS) {
      expect(c.command).toMatch(/^[a-z0-9_]{1,32}$/);
      expect(c.description.length).toBeGreaterThan(0);
      expect(c.description.length).toBeLessThanOrEqual(256);
    }
  });
});
