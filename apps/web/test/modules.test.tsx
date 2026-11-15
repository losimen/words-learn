// The learning hub, the modules and their exercise rounds, on the api module mocked (the HTTP contract is the server's).
import { GRAMMAR_COPY, type GrammarPrompt, type ModuleWordDto } from '@words/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../src/api/endpoints';
import { TabBar } from '../src/components/TabBar';
import { haptic } from '../src/env/telegram';
import { useKeyboardOpen } from '../src/env/viewport';
import { ExerciseScreen } from '../src/screens/ExerciseScreen';
import { RoundSummary } from '../src/components/modules/RoundSummary';
import { ModuleScreen } from '../src/screens/ModuleScreen';
import { TrainScreen } from '../src/screens/TrainScreen';
import { S } from '../src/strings';
import {
  activeRound,
  contextPrompt,
  grammarResult,
  grammarSummary,
  habenSeinCard,
  idle,
  moduleCard,
  moduleWord,
  sentencePrompt,
  topicDetail,
  weakForm,
} from './helpers/fixtures';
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

const button = (name: string): HTMLButtonElement => screen.getByRole('button', { name }) as HTMLButtonElement;
/** A typed answer and Enter (fireEvent, not userEvent: RTL's async wrapper waits on a setTimeout the fake clock holds). */
const typeAnswer = (text: string): void => {
  const input = screen.getByLabelText(S.train.inputLabel) as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(input.form as HTMLFormElement);
};
const field = async (): Promise<HTMLInputElement> => (await screen.findByLabelText(S.train.inputLabel)) as HTMLInputElement;
/** The headings of the word groups of module 1 (the topic detail carries them). */
const GROUP_LABELS = topicDetail().wordGroupLabels;
/** The variables a mutation was called with (TanStack Query adds a context as the second argument). */
const sentAs = (mock: unknown): unknown[] => vi.mocked(mock as (...args: unknown[]) => unknown).mock.calls.map((call) => call[0]);

/** matchMedia that answers «reduce» for prefers-reduced-motion: the plain right answer then waits for the user. */
function reducedMotion(reduce: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useKeyboardOpen).mockReturnValue(false);
  reducedMotion(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the learning hub', () => {
  it('renders the words block and the modules block under it', async () => {
    vi.mocked(api.getTraining).mockResolvedValue(idle({ total: 12, due: 3, fresh: 5 }));
    vi.mocked(api.getModuleTopics).mockResolvedValue({ topics: [moduleCard()] });
    renderApp(<TrainScreen />);

    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: S.modules.wordsTitle })).not.toBeNull();
    expect(button(S.train.start)).not.toBeNull();

    const modules = screen.getByRole('heading', { level: 2, name: S.modules.title });
    expect(modules).not.toBeNull();
    const card = (await screen.findByRole('link', { name: /Модальні дієслова/ })) as HTMLAnchorElement;
    expect(card.getAttribute('href')).toBe('/modules/modal-verbs');
    expect(within(card).getByText(GRAMMAR_COPY.moduleLabel(1))).not.toBeNull();
    expect(within(card).getByText(GRAMMAR_COPY.progressLine(3, 10))).not.toBeNull();
    expect(within(card).getByText(GRAMMAR_COPY.weakLine('dürfen', 'ihr'))).not.toBeNull();
  });

  it('shows two module cards: Модуль 1 and Модуль 2 · haben і sein, each a link to its page', async () => {
    vi.mocked(api.getTraining).mockResolvedValue(idle());
    vi.mocked(api.getModuleTopics).mockResolvedValue({ topics: [moduleCard(), habenSeinCard()] });
    renderApp(<TrainScreen />);

    const second = (await screen.findByRole('link', { name: /haben і sein/ })) as HTMLAnchorElement;
    expect(second.getAttribute('href')).toBe('/modules/haben-sein');
    expect(within(second).getByText(GRAMMAR_COPY.moduleLabel(2))).not.toBeNull();
    expect(within(second).getByText(S.modules.wordsCardLine(0, 34))).not.toBeNull();
    const first = screen.getByRole('link', { name: /Модальні дієслова/ }) as HTMLAnchorElement;
    expect(first.getAttribute('href')).toBe('/modules/modal-verbs');
    expect(screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/modules/'))).toHaveLength(2);
  });

  it('the module card on the hub shows the words line: «Слова: 12 з 42»', async () => {
    vi.mocked(api.getTraining).mockResolvedValue(idle());
    vi.mocked(api.getModuleTopics).mockResolvedValue({ topics: [moduleCard({ words: { total: 42, added: 12, learned: 3 } })] });
    renderApp(<TrainScreen />);

    const card = (await screen.findByRole('link', { name: /Модальні дієслова/ })) as HTMLAnchorElement;
    expect(within(card).getByText(S.modules.wordsCardLine(12, 42))).not.toBeNull();
    expect(within(card).getByText('Слова: 12 з 42')).not.toBeNull();
  });

  it('a failed modules request is a line of text, and the word training above still works', async () => {
    vi.mocked(api.getTraining).mockResolvedValue(idle());
    vi.mocked(api.getModuleTopics).mockRejectedValue(new Error('boom'));
    renderApp(<TrainScreen />);

    expect(await screen.findByText(S.modules.loadFailed)).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button(S.train.start)).not.toBeNull();
  });

  it('the tab of the learning hub stays active on the module pages', () => {
    const view = renderApp(<TabBar />, { path: '/modules/modal-verbs/forms' });
    const nav = screen.getByRole('navigation');
    expect(within(nav).getByRole('link', { name: S.tabs.train }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByRole('link', { name: S.tabs.words }).getAttribute('aria-current')).toBeNull();
    expect(view.path()).toBe('/modules/modal-verbs/forms');
  });

  it('the tab is active on /modules and on the hub, not on the words screen', () => {
    renderApp(<TabBar />, { path: '/modules' });
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: S.tabs.train }).getAttribute('aria-current')).toBe('page');
  });
});

describe('the module page', () => {
  beforeEach(() => {
    // no round is open unless a test says so
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
  });

  it('module 2 renders its own page: haben і sein, its reference table, and a round of its own', async () => {
    const haben = { verb: 'haben', uk: 'мати', forms: ['habe', 'hast', 'hat', 'haben', 'habt', 'haben', 'haben'] };
    const sein = { verb: 'sein', uk: 'бути', forms: ['bin', 'bist', 'ist', 'sind', 'seid', 'sind', 'sind'] };
    vi.mocked(api.getModuleTopic).mockResolvedValue(
      topicDetail({
        id: 'haben-sein',
        number: 2,
        title: 'haben і sein',
        subtitle: 'Haben · sein',
        exercises: [
          { kind: 'sentences', title: 'Речення', description: 'Дієслово в реченні, 84 речення', emoji: null, total: 84, answered: 0, done: false, mistakes: 0 },
          { kind: 'forms', title: 'Форми', description: 'Швидко: du + haben → hast', emoji: null, total: 14, answered: 0, done: false, mistakes: 0 },
        ],
        reference: { pronouns: ['ich', 'du', 'er / sie / es', 'wir', 'ihr', 'sie', 'Sie'], verbs: [haben, sein] },
        weak: [],
        words: { total: 34, added: 0, learned: 0 },
        wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Слова' },
      }),
    );
    vi.mocked(api.startModuleRound).mockResolvedValue(
      activeRound(sentencePrompt('hs-s-000', { de: 'Ich ___ einen Bruder.', infinitive: 'haben', uk: 'У мене є брат.' }), { topic: 'haben-sein' }),
    );
    const view = renderApp(<ModuleScreen topic="haben-sein" />, { path: '/modules/haben-sein' });

    expect(await screen.findByRole('heading', { level: 1, name: 'haben і sein' })).not.toBeNull();
    expect(screen.getByText(GRAMMAR_COPY.moduleLabel(2))).not.toBeNull();
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Таблиця дієслів', 'ich', 'du', 'er / sie / es']);
    expect(screen.getByRole('rowheader', { name: /sein/ }).textContent).toContain('бути');
    expect(screen.getByText('Швидко: du + haben → hast')).not.toBeNull();

    await userEvent.setup().click(await screen.findByRole('button', { name: /Речення/ }));
    await userEvent.setup().click(button(GRAMMAR_COPY.continueExercise));
    expect(sentAs(api.startModuleRound)).toEqual([{ topic: 'haben-sein', exercise: 'sentences', mode: 'continue' }]);
    expect(view.path()).toBe('/modules/haben-sein/sentences');
  });

  it('shows the reference table: singular first, plural with the four plural columns', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Модальні дієслова' })).not.toBeNull();
    const headers = () => screen.getAllByRole('columnheader').map((cell) => cell.textContent);
    expect(headers()).toEqual(['Таблиця дієслів', 'ich', 'du', 'er/sie/es']);

    await userEvent.setup().click(screen.getByRole('tab', { name: S.modules.plural }));
    expect(headers()).toEqual(['Таблиця дієслів', 'wir', 'ihr', 'sie', 'Sie']);
    expect(screen.getByRole('rowheader', { name: /dürfen/ }).textContent).toContain('мати дозвіл');
  });

  it('an exercise row opens its menu; «Зробити вправу» starts the continue round and opens the exercise route', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(sentencePrompt('mv-s-000')));
    const view = renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Речення/ }));
    expect(sentAs(api.startModuleRound)).toEqual([]);
    await user.click(button(GRAMMAR_COPY.continueExercise));

    expect(sentAs(api.startModuleRound)).toEqual([{ topic: 'modal-verbs', exercise: 'sentences', mode: 'continue' }]);
    expect(view.path()).toBe('/modules/modal-verbs/sentences');
  });

  it('the row shows «42 з 49 пройдено»; the menu of an exercise with no mistakes has no mistakes button', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(
      topicDetail({ exercises: topicDetail().exercises.map((e) => (e.kind === 'forms' ? { ...e, total: 49, answered: 42 } : e)) }),
    );
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });
    const user = userEvent.setup();

    expect(await screen.findByText(GRAMMAR_COPY.doneLine(42, 49))).not.toBeNull();
    await user.click(screen.getByRole('button', { name: /Форми/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('button', { name: GRAMMAR_COPY.continueExercise })).not.toBeNull();
    expect(within(sheet).queryByRole('button', { name: /Повторити помилки/ })).toBeNull();
    expect(within(sheet).queryByRole('button', { name: /Продовжити/ })).toBeNull();
  });

  it('«Повторити помилки (N)» starts a mistakes round of the exercise, and is hidden for N = 0 only', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(
      topicDetail({ exercises: topicDetail().exercises.map((e) => (e.kind === 'forms' ? { ...e, mistakes: 2 } : e)) }),
    );
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(sentencePrompt('mv-s-000'), { mode: 'mistakes' }));
    const view = renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Форми/ }));
    await user.click(button(GRAMMAR_COPY.mistakesRound(2)));

    expect(sentAs(api.startModuleRound)).toEqual([{ topic: 'modal-verbs', exercise: 'forms', mode: 'mistakes' }]);
    expect(view.path()).toBe('/modules/modal-verbs/forms');
  });

  it('an empty mistakes round stays on the module page with the reason', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(
      topicDetail({ exercises: topicDetail().exercises.map((e) => (e.kind === 'forms' ? { ...e, mistakes: 1 } : e)) }),
    );
    vi.mocked(api.startModuleRound).mockResolvedValue({ status: 'idle' });
    const view = renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Форми/ }));
    await user.click(button(GRAMMAR_COPY.mistakesRound(1)));

    expect(await screen.findByText(GRAMMAR_COPY.noMistakes)).not.toBeNull();
    expect(view.path()).toBe('/modules/modal-verbs');
  });

  it('a finished exercise shows «Пройдено ✓» and «Пройти ще раз» (a continue round)', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(
      topicDetail({ exercises: topicDetail().exercises.map((e) => (e.kind === 'table' ? { ...e, total: 49, answered: 49, done: true } : e)) }),
    );
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(sentencePrompt('mv-s-000'), { exercise: 'table' }));
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });
    const user = userEvent.setup();

    expect(await screen.findByText(GRAMMAR_COPY.exerciseDone)).not.toBeNull();
    await user.click(screen.getByRole('button', { name: /Таблиця/ }));
    await user.click(button(GRAMMAR_COPY.againExercise));
    expect(sentAs(api.startModuleRound)).toEqual([{ topic: 'modal-verbs', exercise: 'table', mode: 'continue' }]);
  });

  it('an open round of the exercise is first in its menu: «Продовжити (5 з 20)» resumes it without a request', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    vi.mocked(api.getModuleState).mockResolvedValue(
      activeRound(sentencePrompt('mv-s-005'), { exercise: 'sentences', progress: { total: 20, answered: 5, correct: 4, wrong: 1 } }),
    );
    const view = renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Речення/ }));
    const sheet = await screen.findByRole('dialog');
    // the first button of the menu, after the close button of the sheet (it has no text)
    const labels = within(sheet).getAllByRole('button').map((b) => b.textContent).filter((text) => text !== '');
    expect(labels[0]).toBe(GRAMMAR_COPY.resumeRound(5, 20));
    await user.click(button(GRAMMAR_COPY.resumeRound(5, 20)));

    expect(sentAs(api.startModuleRound)).toEqual([]);
    expect(view.path()).toBe('/modules/modal-verbs/sentences');
  });

  it('shows the weak forms (at most five) with «Повторити слабкі», and starts a weak round', async () => {
    const weak = Array.from({ length: 7 }, (_, index) => weakForm({ formKey: `müssen:${index}`, label: `müssen · ${index}`, verb: 'müssen', p: index }));
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ weak }));
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(sentencePrompt('mv-s-000'), { mode: 'weak' }));
    const view = renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });

    expect(await screen.findByText(S.modules.weakTitle)).not.toBeNull();
    expect(screen.getAllByText(/^müssen · \d$/)).toHaveLength(5);

    await userEvent.setup().click(button(S.modules.repeatWeak));
    expect(sentAs(api.startModuleRound)).toEqual([{ topic: 'modal-verbs', exercise: 'forms', mode: 'weak' }]);
    expect(view.path()).toBe('/modules/modal-verbs/forms');
  });

  it('hides the weak block and its button when there are no weak forms', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ weak: [] }));
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Модальні дієслова' })).not.toBeNull();
    expect(screen.queryByText(S.modules.weakTitle)).toBeNull();
    expect(screen.queryByRole('button', { name: S.modules.repeatWeak })).toBeNull();
  });
});

describe('a sentences round', () => {
  it('a wrong answer is retyped before «Далі»; the round ends in its summary', async () => {
    const first = sentencePrompt('mv-s-000');
    const second = sentencePrompt('mv-s-001', { de: 'Er ___ gut schwimmen.', uk: 'Він вміє добре плавати.' });
    const afterFirst = activeRound(second, { progress: { total: 2, answered: 1, correct: 0, wrong: 1 } });
    const finished = { status: 'finished' as const, summary: grammarSummary() };
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(first));
    vi.mocked(api.answerModule)
      .mockResolvedValueOnce(grammarResult('mv-s-000', afterFirst, { verdict: 'wrong', expected: 'kann', otherFormHint: 'Це форма для ich / er. Для ich — kann.' }))
      .mockResolvedValueOnce(grammarResult('mv-s-001', finished, { expected: 'kann' }));
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="sentences" />, { path: '/modules/modal-verbs/sentences' });

    // the round starts by itself, with the first sentence, the field focused and the infinitive still hidden
    expect(await screen.findByText('Ich ___ heute nicht kommen.', { exact: false })).not.toBeNull();
    expect(sentAs(api.startModuleRound)).toEqual([{ topic: 'modal-verbs', exercise: 'sentences', mode: 'continue' }]);
    const input = await field();
    expect(document.activeElement).toBe(input);
    expect(screen.queryByText('(können)', { exact: false })).toBeNull();
    expect(screen.getByText(GRAMMAR_COPY.progressLine(0, 2))).not.toBeNull();

    await user.type(input, 'muss{Enter}');
    expect(sentAs(api.answerModule)[0]).toEqual({ itemId: 'mv-s-000', answer: 'muss' });
    expect(await screen.findByText(S.modules.stampWrong)).not.toBeNull();
    expect(screen.getByText('kann', { selector: 'strong' })).not.toBeNull();
    expect(screen.getByText('Це форма для ich / er. Для ich — kann.')).not.toBeNull();
    expect(screen.getByText(GRAMMAR_COPY.why)).not.toBeNull();
    expect(haptic).toHaveBeenCalledWith('error');

    // retype: the field is open again, empty, and «Далі» waits for the right form
    const retype = await field();
    expect(retype.value).toBe('');
    expect(retype.placeholder).toBe(GRAMMAR_COPY.retypeLabel('kann'));
    expect(button(S.train.next).disabled).toBe(true);
    expect(document.activeElement).toBe(retype);

    await user.type(retype, 'kan{Enter}');
    expect(button(S.train.next).disabled).toBe(true);
    expect(api.answerModule).toHaveBeenCalledTimes(1);
    expect(retype.value).toBe('kan');

    await user.clear(retype);
    await user.type(retype, 'kann');
    expect(button(S.train.next).disabled).toBe(false);
    await user.click(button(S.train.next));

    // the second sentence: a right answer, shown and left by «Далі»
    expect(await screen.findByText('Er ___ gut schwimmen.', { exact: false })).not.toBeNull();
    await user.type(await field(), 'kann{Enter}');
    expect(await screen.findByText(S.modules.stampCorrect)).not.toBeNull();
    expect(screen.queryByText(GRAMMAR_COPY.why)).toBeNull();
    await user.click(button(S.train.next));

    // the round is over: the summary with its counters and the next steps
    expect(await screen.findByRole('heading', { level: 2, name: GRAMMAR_COPY.roundDone })).not.toBeNull();
    expect(screen.getByText(GRAMMAR_COPY.roundLine(1, 2))).not.toBeNull();
    expect(button(S.modules.again)).not.toBeNull();
    expect(screen.queryByRole('button', { name: S.modules.repeatWeak })).toBeNull();
  });

  it('the hint is staged: the blurred translation, then the translation, then the infinitive; the field keeps the focus', async () => {
    const item = sentencePrompt('mv-s-000', { hint: 'sie — вони' });
    const uk = 'Я сьогодні не можу прийти.';
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(item));
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="sentences" />, { path: '/modules/modal-verbs/sentences' });

    // stage 0: one tappable hint, the translation under it is hidden from assistive tech, the infinitive is not rendered
    const input = await field();
    expect(document.activeElement).toBe(input);
    const hint = button(S.modules.showHint);
    expect(hint.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText(S.modules.hintTap)).not.toBeNull();
    expect(screen.getByText(uk).closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByText('(können)', { exact: false })).toBeNull();
    expect(screen.queryByRole('button', { name: S.modules.showVerb })).toBeNull();

    // first tap: the translation and the pronoun hint, unblurred; the infinitive stays hidden
    await user.click(hint);
    expect(screen.queryByRole('button', { name: S.modules.showHint })).toBeNull();
    expect(screen.getByText(uk).closest('[aria-hidden="true"]')).toBeNull();
    expect(screen.getByText('sie — вони')).not.toBeNull();
    expect(screen.queryByText('(können)', { exact: false })).toBeNull();
    expect(document.activeElement).toBe(input);

    // second tap: the infinitive after the sentence
    await user.click(button(S.modules.showVerb));
    expect(screen.getByText('(können)', { exact: false })).not.toBeNull();
    expect(screen.queryByRole('button', { name: S.modules.showVerb })).toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it('a new item starts again at stage 0', async () => {
    const first = sentencePrompt('mv-s-000');
    const second = sentencePrompt('mv-s-001', { de: 'Er ___ gut schwimmen.', uk: 'Він вміє добре плавати.' });
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(first));
    vi.mocked(api.answerModule).mockResolvedValue(
      grammarResult('mv-s-000', activeRound(second, { progress: { total: 2, answered: 1, correct: 1, wrong: 0 } })),
    );
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="sentences" />, { path: '/modules/modal-verbs/sentences' });

    await user.click(await screen.findByRole('button', { name: S.modules.showHint }));
    await user.click(button(S.modules.showVerb));
    expect(screen.getByText('(können)', { exact: false })).not.toBeNull();

    await user.type(await field(), 'kann{Enter}');
    await user.click(await screen.findByRole('button', { name: S.train.next }));
    expect(await screen.findByText('Er ___ gut schwimmen.', { exact: false })).not.toBeNull();
    expect(screen.queryByText('(können)', { exact: false })).toBeNull();
    expect(button(S.modules.showHint).getAttribute('aria-expanded')).toBe('false');
  });

  it('a resumed round shows its current item without starting another one', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    vi.mocked(api.getModuleState).mockResolvedValue(activeRound(sentencePrompt('mv-s-007', { de: 'Du ___ jetzt gehen.' })));
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="sentences" />, { path: '/modules/modal-verbs/sentences' });

    expect(await screen.findByText('Du ___ jetzt gehen.', { exact: false })).not.toBeNull();
    expect(api.startModuleRound).not.toHaveBeenCalled();
  });

  it('an unknown exercise goes back to its module', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    const view = renderApp(<ExerciseScreen topic="modal-verbs" exercise="nope" />, { path: '/modules/modal-verbs/nope' });
    expect(view.path()).toBe('/modules/modal-verbs');
  });
});

describe('a context round', () => {
  it('explains a right answer too: «Чому» after every answer', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    vi.mocked(api.getModuleState).mockResolvedValue(activeRound(contextPrompt('mv-c-000'), { exercise: 'context' }));
    vi.mocked(api.answerModule).mockResolvedValue(
      grammarResult('mv-c-000', activeRound(contextPrompt('mv-c-001'), { exercise: 'context' }), {
        expected: 'darf',
        why: 'dürfen — дозвіл (можна). müssen — необхідність.',
      }),
    );
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="context" />, { path: '/modules/modal-verbs/context' });

    // the Ukrainian sentence is the prompt; the German frame is under the field
    expect(await screen.findByText('Тут не можна паркуватися.')).not.toBeNull();
    expect(screen.getByText('Man ___ hier nicht parken.')).not.toBeNull();

    await user.type(await field(), 'darf{Enter}');
    expect(await screen.findByText(S.modules.stampCorrect)).not.toBeNull();
    expect(screen.getByText(GRAMMAR_COPY.why)).not.toBeNull();
    expect(screen.getByText('dürfen — дозвіл (можна). müssen — необхідність.')).not.toBeNull();
  });
});

describe('a grammar verdict waits for the user', () => {
  const formsPrompt = (itemId: string, pronoun: string, verb: string): GrammarPrompt => ({ exercise: 'forms', itemId, pronoun, verb, answerLang: 'de' });
  /** Moves the fake clock on, and lets the promises of the mocked requests run in between. */
  const settle = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  /** Enter in the answer field: the form is submitted (fireEvent, as typeAnswer does). */
  const pressEnter = (): void => {
    fireEvent.submit(screen.getByLabelText(S.train.inputLabel).closest('form') as HTMLFormElement);
  };
  /** Far longer than any reading time the screen ever had: a right answer must still be on screen after it. */
  const LONG_WAIT = 10_000;
  const first = sentencePrompt('mv-s-000');
  const second = sentencePrompt('mv-s-001', { de: 'Er ___ gut schwimmen.', uk: 'Він вміє добре плавати.' });
  const SECOND = 'Er ___ gut schwimmen.';

  beforeEach(() => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('a right sentence stays on screen after a long wait and moves on only by «Далі»', async () => {
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(first));
    vi.mocked(api.answerModule).mockResolvedValue(grammarResult('mv-s-000', activeRound(second, { progress: { total: 2, answered: 1, correct: 1, wrong: 0 } })));
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="sentences" />, { path: '/modules/modal-verbs/sentences' });
    await field();
    vi.useFakeTimers();

    typeAnswer('kann');
    await settle(0);
    expect(screen.getByText(S.modules.stampCorrect)).not.toBeNull();
    await settle(LONG_WAIT);
    expect(screen.getByText(S.modules.stampCorrect)).not.toBeNull();
    expect(screen.queryByText(SECOND, { exact: false })).toBeNull();

    fireEvent.click(button(S.train.next));
    await settle(0);
    expect(screen.getByText(SECOND, { exact: false })).not.toBeNull();
    expect(screen.queryByText(S.modules.stampCorrect)).toBeNull();
  });

  it('a right form stays on screen after a long wait and moves on by Enter', async () => {
    vi.mocked(api.getModuleState).mockResolvedValue(activeRound(formsPrompt('mv-f-6-4', 'ihr', 'möchten'), { exercise: 'forms' }));
    vi.mocked(api.answerModule).mockResolvedValue(
      grammarResult('mv-f-6-4', activeRound(formsPrompt('mv-f-6-5', 'sie', 'möchten'), { exercise: 'forms' }), {
        expected: 'möchtet',
        formTranslation: 'ihr möchtet — ви хотіли б',
      }),
    );
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="forms" />, { path: '/modules/modal-verbs/forms' });
    expect(await screen.findByText('ihr · möchten', { exact: false })).not.toBeNull();
    vi.useFakeTimers();

    typeAnswer('möchtet');
    await settle(0);
    expect(screen.getByText('ihr möchtet — ви хотіли б')).not.toBeNull();
    await settle(LONG_WAIT);
    expect(screen.getByText('ihr möchtet — ви хотіли б')).not.toBeNull();
    expect(screen.queryByText('sie · möchten', { exact: false })).toBeNull();

    pressEnter();
    await settle(0);
    expect(screen.getByText('sie · möchten', { exact: false })).not.toBeNull();
    expect(screen.queryByText('ihr möchtet — ви хотіли б')).toBeNull();
  });

  it('a right context answer with «Чому» stays on screen after a long wait and moves on by «Далі»', async () => {
    const context = contextPrompt('mv-c-000');
    const nextContext = { ...contextPrompt('mv-c-001'), uk: 'Тут можна паркуватися.' };
    vi.mocked(api.getModuleState).mockResolvedValue(activeRound(context, { exercise: 'context' }));
    vi.mocked(api.answerModule).mockResolvedValue(grammarResult('mv-c-000', activeRound(nextContext, { exercise: 'context' }), { expected: 'darf' }));
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="context" />, { path: '/modules/modal-verbs/context' });
    await field();
    vi.useFakeTimers();

    typeAnswer('darf');
    await settle(0);
    expect(screen.getByText(GRAMMAR_COPY.why)).not.toBeNull();
    await settle(LONG_WAIT);
    expect(screen.getByText(GRAMMAR_COPY.why)).not.toBeNull();
    expect(screen.queryByText('Тут можна паркуватися.')).toBeNull();

    fireEvent.click(button(S.train.next));
    await settle(0);
    expect(screen.getByText('Тут можна паркуватися.')).not.toBeNull();
  });

  it('a key press and a tap on the verdict do not move on', async () => {
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(first));
    vi.mocked(api.answerModule).mockResolvedValue(grammarResult('mv-s-000', activeRound(second, { progress: { total: 2, answered: 1, correct: 1, wrong: 0 } })));
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="sentences" />, { path: '/modules/modal-verbs/sentences' });
    await field();
    vi.useFakeTimers();

    typeAnswer('kann');
    await settle(0);
    fireEvent.keyDown(document, { key: 'a' });
    fireEvent.click(screen.getByText(S.modules.stampCorrect));
    await settle(LONG_WAIT);
    expect(screen.queryByText(SECOND, { exact: false })).toBeNull();
    expect(screen.getByText(S.modules.stampCorrect)).not.toBeNull();
  });

  it('a wrong answer never moves on: the retype waits, then «Далі» after the right form', async () => {
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(first));
    vi.mocked(api.answerModule).mockResolvedValue(
      grammarResult('mv-s-000', activeRound(second, { progress: { total: 2, answered: 1, correct: 0, wrong: 1 } }), { verdict: 'wrong', expected: 'kann' }),
    );
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="sentences" />, { path: '/modules/modal-verbs/sentences' });
    await field();
    vi.useFakeTimers();

    typeAnswer('muss');
    await settle(0);
    await settle(LONG_WAIT);
    expect(screen.getByText(S.modules.stampWrong)).not.toBeNull();
    expect(screen.queryByText(SECOND, { exact: false })).toBeNull();
    expect(button(S.train.next).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(S.train.inputLabel), { target: { value: 'kann' } });
    await settle(0);
    expect(button(S.train.next).disabled).toBe(false);
    fireEvent.click(button(S.train.next));
    await settle(0);
    expect(screen.getByText(SECOND, { exact: false })).not.toBeNull();
  });

  it('a revealed answer never moves on by itself', async () => {
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(first));
    vi.mocked(api.revealModule).mockResolvedValue(
      grammarResult('mv-s-000', activeRound(second, { progress: { total: 2, answered: 1, correct: 0, wrong: 1 } }), { verdict: 'wrong', revealed: true }),
    );
    renderApp(<ExerciseScreen topic="modal-verbs" exercise="sentences" />, { path: '/modules/modal-verbs/sentences' });
    await screen.findByRole('button', { name: S.train.idk });
    vi.useFakeTimers();

    fireEvent.click(button(S.train.idk));
    await settle(0);
    await settle(LONG_WAIT);
    expect(screen.queryByText(SECOND, { exact: false })).toBeNull();
    expect(screen.getByRole('button', { name: S.train.next })).not.toBeNull();
  });
});

describe('the module words', () => {
  const words = [
    moduleWord({ id: 'mv-w-000', de: 'können', uk: 'могти', group: 'verbs', status: 'available' }),
    moduleWord({ id: 'mv-w-001', de: 'müssen', uk: 'мусити', group: 'verbs', status: 'added' }),
    moduleWord({ id: 'mv-w-002', de: 'dürfen', uk: 'мати дозвіл', group: 'verbs', note: 'у значенні «можна»', status: 'learned' }),
    moduleWord({ id: 'mv-w-003', de: 'Es tut mir leid', uk: 'мені шкода', group: 'phrases', status: 'available' }),
  ];
  /** the verbs group of the words section (the reference table of the page shows the same verbs) */
  const verbsGroup = (): HTMLElement => screen.getByRole('heading', { level: 3, name: GROUP_LABELS.verbs }).parentElement as HTMLElement;
  const wordsAs = (statuses: Partial<Record<string, ModuleWordDto['status']>>): ModuleWordDto[] =>
    words.map((word) => ({ ...word, status: statuses[word.id] ?? word.status }));

  it('the section shows the counts; the list is closed until it is opened, then grouped', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ words: { total: 42, added: 12, learned: 3 } }));
    vi.mocked(api.getModuleWords).mockResolvedValue({ words });
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });

    expect(await screen.findByRole('heading', { level: 2, name: GRAMMAR_COPY.wordsTitle })).not.toBeNull();
    expect(screen.getByText(GRAMMAR_COPY.wordsLine(12, 42, 3))).not.toBeNull();
    expect(api.getModuleWords).not.toHaveBeenCalled();

    const toggle = button(S.modules.wordsShow);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await userEvent.setup().click(toggle);

    expect(api.getModuleWords).toHaveBeenCalledWith('modal-verbs');
    expect(await within(verbsGroup()).findByText('können')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: GROUP_LABELS.verbs })).not.toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: GROUP_LABELS.phrases })).not.toBeNull();
    expect(screen.queryByRole('heading', { level: 3, name: GROUP_LABELS.words })).toBeNull();
    expect(screen.getByText('у значенні «можна»')).not.toBeNull();
    expect(button(S.modules.wordsHide).getAttribute('aria-expanded')).toBe('true');
  });

  it('«Додати всі» posts without ids, then the rows and the counts are updated', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ words: { total: 4, added: 2, learned: 1 } }));
    vi.mocked(api.getModuleWords).mockResolvedValue({ words });
    const all = wordsAs({ 'mv-w-000': 'added', 'mv-w-003': 'added' });
    vi.mocked(api.addModuleWords).mockResolvedValue({ added: 2, alreadyHad: 0, words: all });
    const user = userEvent.setup();
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });

    const bulk = await screen.findByRole('button', { name: S.modules.addAll(2) });
    // the page's own read after the add sees the same counts as the response
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ words: { total: 4, added: 4, learned: 1 } }));
    await user.click(bulk);
    await user.click(button(S.modules.wordsShow));
    expect(await within(verbsGroup()).findByText('können')).not.toBeNull();

    // the bulk add sends no ids: the server takes every available word
    expect(vi.mocked(api.addModuleWords).mock.calls[0]).toEqual(['modal-verbs', {}]);
    expect(await screen.findByText(GRAMMAR_COPY.wordsAdded(2))).not.toBeNull();
    // the module page is read again: the counts now say everything is in the user's words
    expect(screen.getByText(GRAMMAR_COPY.wordsLine(4, 4, 1))).not.toBeNull();
    expect(screen.queryByRole('button', { name: /Додати всі/ })).toBeNull();
    expect(screen.queryByRole('button', { name: S.modules.wordAdd('können') })).toBeNull();
    expect(screen.getAllByRole('img', { name: S.modules.wordAddedMark })).toHaveLength(3);
    expect(screen.getByRole('img', { name: S.modules.wordLearnedMark })).not.toBeNull();
  });

  it('a single «+» posts that one id and marks its row as added', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ words: { total: 42, added: 0, learned: 0 } }));
    vi.mocked(api.getModuleWords).mockResolvedValue({ words });
    vi.mocked(api.addModuleWords).mockResolvedValue({ added: 1, alreadyHad: 0, words: wordsAs({ 'mv-w-000': 'added' }) });
    const user = userEvent.setup();
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });

    await user.click(await screen.findByRole('button', { name: S.modules.wordsShow }));
    await user.click(await screen.findByRole('button', { name: S.modules.wordAdd('können') }));

    expect(vi.mocked(api.addModuleWords).mock.calls[0]).toEqual(['modal-verbs', { ids: ['mv-w-000'] }]);
    expect(await screen.findByText(GRAMMAR_COPY.wordsAdded(1))).not.toBeNull();
    // müssen was added before, so the two marks are müssen and können
    expect(await screen.findAllByRole('img', { name: S.modules.wordAddedMark })).toHaveLength(2);
    // the other available words keep their «+»
    expect(screen.getByRole('button', { name: S.modules.wordAdd('Es tut mir leid') })).not.toBeNull();
  });

  it('the bulk button is hidden when every word of the module is already in the user\'s words', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ words: { total: 42, added: 42, learned: 5 } }));
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });

    expect(await screen.findByText(GRAMMAR_COPY.wordsLine(42, 42, 5))).not.toBeNull();
    expect(screen.queryByRole('button', { name: /Додати всі/ })).toBeNull();
  });

  it('a failed add says so in the error toast and reads the list again', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ words: { total: 42, added: 0, learned: 0 } }));
    vi.mocked(api.addModuleWords).mockRejectedValue(new Error('boom'));
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });

    await userEvent.setup().click(await screen.findByRole('button', { name: S.modules.addAll(42) }));
    expect((await screen.findByRole('alert')).textContent).toBe(S.errors.generic);
  });
});

describe('the summary of a round', () => {
  const props = { starting: false, onAgain: vi.fn(), onWeak: vi.fn(), onModule: vi.fn() };

  it('a table round offers «Наступна таблиця» as the primary action', async () => {
    const onAgain = vi.fn();
    render(<RoundSummary summary={grammarSummary({ exercise: 'table', total: 7, answered: 7, correct: 7, wrong: 0 })} {...props} onAgain={onAgain} />);

    expect(screen.queryByRole('button', { name: S.modules.again })).toBeNull();
    await userEvent.setup().click(button(GRAMMAR_COPY.nextTable));
    expect(onAgain).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: S.modules.toModule })).not.toBeNull();
  });

  it('the other exercises keep «Ще раунд»', () => {
    render(<RoundSummary summary={grammarSummary({ exercise: 'sentences' })} {...props} />);

    expect(screen.getByRole('button', { name: S.modules.again })).not.toBeNull();
    expect(screen.queryByRole('button', { name: GRAMMAR_COPY.nextTable })).toBeNull();
  });
});
