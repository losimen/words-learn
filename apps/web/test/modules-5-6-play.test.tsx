// The remaining prompts of modules 5 and 6 on the web, each played through one answer: «Офіційно ↔ розмовно»,
// «Розклад» (the asked row lights up after the verdict), «Діалог з пасткою» (the decisive line lights up, the traps
// are listed), «Хто перед тобою?» and «Скажи як наказ». After every verdict the round waits: no timer moves it on,
// only Enter / «Далі» shows the next prompt.
import type { GrammarAnswerResult, GrammarPrompt, GrammarTopicDetail } from '@words/core';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../src/api/endpoints';
import { ExerciseScreen } from '../src/screens/ExerciseScreen';
import { S } from '../src/strings';
import { activeRound, grammarResult, topicDetail } from './helpers/fixtures';
import { renderApp } from './helpers/render';

vi.mock('../src/api/endpoints');
vi.mock('../src/env/telegram', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/env/telegram')>()),
  haptic: vi.fn(),
  hideTelegramKeyboard: vi.fn(),
}));
vi.mock('../src/env/viewport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/env/viewport')>()),
  useKeyboardOpen: vi.fn(() => false),
}));

const field = async (): Promise<HTMLInputElement> => (await screen.findByLabelText(S.train.inputLabel)) as HTMLInputElement;

const detailOf = (over: Partial<NonNullable<GrammarAnswerResult['detail']>> = {}): GrammarAnswerResult['detail'] => ({
  time: { digital: '20:40', h: 20, m: 40, informal: 'zwanzig vor neun', official: 'zwanzig Uhr vierzig', variant: 'informal', typed: null },
  row: null,
  decisive: null,
  distractors: [],
  ...over,
});

const module = (id: string, number: number, kinds: Array<GrammarTopicDetail['exercises'][number]['kind']>): GrammarTopicDetail =>
  topicDetail({
    id,
    number,
    title: id === 'clock' ? 'Години' : 'Імператив',
    subtitle: '',
    exercises: kinds.map((kind) => ({ kind, title: kind, description: '', emoji: null, total: 20, answered: 0, done: false, mistakes: 0 })),
    reference: null,
    weakExercise: kinds[0]!,
    weak: [],
  });

interface Case {
  name: string;
  topic: 'clock' | 'imperative';
  first: GrammarPrompt;
  second: GrammarPrompt;
  /** text visible while asking */
  asks: string;
  answer: string;
  result: Partial<GrammarAnswerResult>;
  /** a check of the screen after the verdict */
  after?: () => void;
}

const CASES: Case[] = [
  {
    name: 'register',
    topic: 'clock',
    first: { exercise: 'register', itemId: 'uz-r-2040-i', given: 'Es ist zwanzig Uhr vierzig.', givenVariant: 'official', dayPart: null, variant: 'informal', hint: '20:40', answerLang: 'de' },
    second: { exercise: 'register', itemId: 'uz-r-2045-i', given: 'Es ist zwanzig Uhr fünfundvierzig.', givenVariant: 'official', dayPart: null, variant: 'informal', hint: '20:45', answerLang: 'de' },
    asks: 'Es ist zwanzig Uhr vierzig.',
    answer: 'zwanzig vor neun',
    result: { expected: 'zwanzig vor neun', detail: detailOf() },
    after: () => expect(screen.getByText('zwanzig Uhr vierzig')).not.toBeNull(),
  },
  {
    name: 'timetable',
    topic: 'clock',
    first: {
      exercise: 'timetable', itemId: 'uz-t-00-0-i',
      doc: { kind: 'fahrplan', title: 'Abfahrt', columns: ['Zeit', 'Ziel'], rows: [['20:15', 'Köln'], ['20:40', 'Bonn']] },
      question: 'Wann fährt der Zug nach Bonn?', gap: 'Um ___.', variant: 'informal', answerLang: 'de',
    },
    second: {
      exercise: 'timetable', itemId: 'uz-t-00-1-i',
      doc: { kind: 'fahrplan', title: 'Abfahrt', columns: ['Zeit', 'Ziel'], rows: [['20:15', 'Köln'], ['20:40', 'Bonn']] },
      question: 'Wann fährt der Zug nach Köln?', gap: 'Um ___.', variant: 'informal', answerLang: 'de',
    },
    asks: 'Wann fährt der Zug nach Bonn?',
    answer: 'zwanzig vor neun',
    result: { expected: 'zwanzig vor neun', detail: detailOf({ row: 1 }) },
    after: () => {
      const rows = screen.getByRole('table').querySelectorAll('tbody tr');
      expect(rows[1]!.className).toMatch(/lit/);
      expect(rows[0]!.className).not.toMatch(/lit/);
    },
  },
  {
    name: 'dialogue',
    topic: 'clock',
    first: {
      exercise: 'dialogue', itemId: 'uz-d-000',
      lines: [{ who: '👩', de: 'Treffen wir uns um sieben?' }, { who: '👨', de: 'Lieber zwanzig vor neun.' }],
      question: 'Wann treffen sie sich?', variant: 'informal', answerLang: 'de',
    },
    second: {
      exercise: 'dialogue', itemId: 'uz-d-001',
      lines: [{ who: '👩', de: 'Um acht?' }, { who: '👨', de: 'Ja.' }],
      question: 'Wann?', variant: 'informal', answerLang: 'de',
    },
    asks: 'Wann treffen sie sich?',
    answer: 'sieben',
    result: { verdict: 'wrong', expected: 'zwanzig vor neun', detail: detailOf({ decisive: 1, distractors: ['19:00'] }) },
    after: () => {
      expect(screen.getByText('Lieber zwanzig vor neun.').closest('li')!.className).toMatch(/decisive/);
      expect(screen.getByText('Treffen wir uns um sieben?').closest('li')!.className).not.toMatch(/decisive/);
      expect(screen.getByText(new RegExp(S.modules.trapsTitle))).not.toBeNull();
    },
  },
  {
    name: 'scene',
    topic: 'imperative',
    first: {
      exercise: 'scene', itemId: 'im-s-000', addressee: 'boy', label: 'Хлопчик, 8 років', emoji: '👦', uk: 'Візьми воду!',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"></svg>', alt: 'Хлопчик і склянка — до кого звертаються?', hint: 'nehmen · du', answerLang: 'de',
    },
    second: {
      exercise: 'scene', itemId: 'im-s-001', addressee: 'doctor', label: 'Лікарка', emoji: '🧑‍⚕️', uk: 'Сідайте!',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"></svg>', alt: 'Лікарка і стілець — до кого звертаються?', hint: 'setzen · Sie', answerLang: 'de',
    },
    asks: 'Візьми воду!',
    answer: 'Nehmt das Wasser!',
    result: { verdict: 'wrong', expected: 'Nimm das Wasser!', otherFormHint: 'Це форма для ihr. Тут du: Nimm das Wasser!' },
    after: () => expect(screen.getByText('Це форма для ihr. Тут du: Nimm das Wasser!')).not.toBeNull(),
  },
  {
    name: 'transform',
    topic: 'imperative',
    first: { exercise: 'transform', itemId: 'im-t-000', statement: 'Du nimmst das Wasser.', particle: null, ask: null, uk: null, answerLang: 'de' },
    second: { exercise: 'transform', itemId: 'im-t-001', statement: 'Ihr räumt euer Zimmer auf.', particle: 'doch', ask: null, uk: null, answerLang: 'de' },
    asks: 'Du nimmst das Wasser.',
    answer: 'Nimm das Wasser!',
    result: { expected: 'Nimm das Wasser!' },
  },
];

describe('modules 5 and 6 on the web: one answer of every remaining prompt, then only Enter moves on', () => {
  beforeEach(() => {
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
  });

  it.each(CASES)('$name', async ({ topic, first, second, asks, answer, result, after }) => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(module(topic, topic === 'clock' ? 5 : 6, [first.exercise as never]));
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(first, { topic, exercise: first.exercise as never }));
    const next = activeRound(second, { topic, exercise: second.exercise as never });
    vi.mocked(api.answerModule).mockResolvedValue(grammarResult(first.itemId, next, result));
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic={topic} exercise={first.exercise} />, { path: `/modules/${topic}/${first.exercise}` });

    expect(await screen.findByText(asks)).not.toBeNull();
    await user.type(await field(), `${answer}{Enter}`);
    expect(vi.mocked(api.answerModule).mock.calls[0]![0]).toEqual({ itemId: first.itemId, answer });
    const stamp = result.verdict === 'wrong' ? S.modules.stampWrong : S.modules.stampCorrect;
    expect(await screen.findByText(stamp)).not.toBeNull();
    after?.();

    // no timer moves the round on
    vi.useFakeTimers();
    try {
      act(() => {
        vi.advanceTimersByTime(10_000);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(screen.getByText(stamp)).not.toBeNull();
    expect(screen.getByText(asks)).not.toBeNull();

    // a wrong verdict asks for the retype first; then «Далі» shows the next prompt
    if (result.verdict === 'wrong') await user.type(await field(), result.expected!);
    await user.click(screen.getByRole('button', { name: S.train.next }));
    expect(screen.queryByText(stamp)).toBeNull();
    expect(screen.queryByText(asks)).toBeNull();
  });
});
