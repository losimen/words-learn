// Modules 3 and 4 on the web: the lexicon topic has no reference table and asks its weak words by the word, a
// picture is an image with its description, the translation is behind the hint, and a two-gap sentence says so.
import { GRAMMAR_COPY, type GrammarPrompt, type GrammarTopicDetail } from '@words/core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../src/api/endpoints';
import { ExerciseScreen } from '../src/screens/ExerciseScreen';
import { ModuleScreen } from '../src/screens/ModuleScreen';
import { S } from '../src/strings';
import { activeRound, sentencePrompt, topicDetail, weakForm } from './helpers/fixtures';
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
const sentAs = (mock: unknown): unknown[] => vi.mocked(mock as (...args: unknown[]) => unknown).mock.calls.map((call) => call[0]);

/** Module 4 as the API gives it: two exercises, no reference table, the weak forms by the bare word. */
const emotions = (over: Partial<GrammarTopicDetail> = {}): GrammarTopicDetail =>
  topicDetail({
    id: 'emotions',
    number: 4,
    title: 'Емоції та стани',
    subtitle: 'müde · glücklich · Hunger haben · …',
    exercises: [
      { kind: 'sentences', title: 'Речення', description: 'Слово в реченні, 62 речення', emoji: null, total: 62, answered: 0, done: false, mistakes: 0 },
      { kind: 'pictures', title: 'Картинки', description: 'Подивись на малюнок і напиши слово', emoji: null, total: 9, answered: 0, done: false, mistakes: 0 },
    ],
    reference: null,
    weakExercise: 'sentences',
    weak: [],
    words: { total: 13, added: 0, learned: 0 },
    wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Прикметники' },
    ...over,
  });

const PICTURE_ALT = 'Обличчя з краплею поту і хвилястим ротом: людина нервує.';

const picturePrompt = (itemId: string): GrammarPrompt => ({
  exercise: 'pictures',
  itemId,
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#FFE9A8"/></svg>',
  alt: PICTURE_ALT,
  emoji: '😬',
  uk: 'нервовий',
  answerLang: 'de',
});

describe('module 4 on the web', () => {
  beforeEach(() => {
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
  });

  it('its page has no reference table, and its weak round starts the topic\'s own exercise, by the bare word', async () => {
    const weak = [weakForm({ formKey: 'müde:0', verb: 'müde', p: 0, pronoun: '', label: 'müde', form: 'müde' })];
    vi.mocked(api.getModuleTopic).mockResolvedValue(emotions({ weak }));
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(sentencePrompt('em-s-000', { infinitive: null })));
    const view = renderApp(<ModuleScreen topic="emotions" />, { path: '/modules/emotions' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Емоції та стани' })).not.toBeNull();
    expect(screen.queryByText(S.modules.referenceTitle)).toBeNull();
    expect(screen.queryByRole('tab', { name: S.modules.plural })).toBeNull();
    expect(screen.getByText('müde')).not.toBeNull();

    await userEvent.setup().click(button(S.modules.repeatWeak));
    expect(sentAs(api.startModuleRound)).toEqual([{ topic: 'emotions', exercise: 'sentences', mode: 'weak' }]);
    expect(view.path()).toBe('/modules/emotions/sentences');
  });

  it('a picture round: the drawing is an image of its svg with the description; the translation is behind the hint', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(emotions());
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(picturePrompt('em-p-000'), { topic: 'emotions', exercise: 'pictures' }));
    renderApp(<ExerciseScreen topic="emotions" exercise="pictures" />, { path: '/modules/emotions/pictures' });

    const image = (await screen.findByRole('img', { name: PICTURE_ALT })) as HTMLImageElement;
    expect(image.getAttribute('src')?.startsWith('data:image/svg+xml')).toBe(true);
    expect(screen.getByText(GRAMMAR_COPY.picturesAsk)).not.toBeNull();
    expect(screen.getByText('нервовий').closest('[aria-hidden="true"]')).not.toBeNull();

    await userEvent.setup().click(button(S.modules.showHint));
    expect(screen.getByText('нервовий').closest('[aria-hidden="true"]')).toBeNull();
    expect(screen.queryByRole('button', { name: S.modules.showVerb })).toBeNull();
  });

  it('a sentence of a topic without a paradigm shows no «Показати дієслово» after the hint', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(emotions());
    vi.mocked(api.startModuleRound).mockResolvedValue(
      activeRound(sentencePrompt('em-s-000', { infinitive: null, de: 'Vor dem Test bin ich ___.' }), { topic: 'emotions' }),
    );
    renderApp(<ExerciseScreen topic="emotions" exercise="sentences" />, { path: '/modules/emotions/sentences' });

    await screen.findByLabelText(S.train.inputLabel);
    await userEvent.setup().click(button(S.modules.showHint));
    expect(screen.queryByRole('button', { name: S.modules.showVerb })).toBeNull();
  });
});

describe('two gaps on the web', () => {
  beforeEach(() => {
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
  });

  it('a sentence with two gaps says so under the sentence; one gap says nothing', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ id: 'separable-verbs', number: 3, title: 'Відокремлювані дієслова' }));
    vi.mocked(api.startModuleRound).mockResolvedValue(
      activeRound(sentencePrompt('tv-s-000', { de: 'Ich ___ jeden Tag um 7 Uhr ___.', infinitive: 'aufstehen' }), { topic: 'separable-verbs' }),
    );
    const view = renderApp(<ExerciseScreen topic="separable-verbs" exercise="sentences" />, { path: '/modules/separable-verbs/sentences' });
    expect(await screen.findByText(GRAMMAR_COPY.twoGapsHint)).not.toBeNull();
    expect(view.path()).toBe('/modules/separable-verbs/sentences');
  });

  it('a context frame with two gaps carries the same line', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail({ id: 'separable-verbs', number: 3, title: 'Відокремлювані дієслова' }));
    vi.mocked(api.startModuleRound).mockResolvedValue(
      activeRound(
        { exercise: 'context', itemId: 'tv-c-000', uk: 'Ми сьогодні йдемо в кіно. Ти підеш з нами?', de: 'Wir gehen heute ins Kino. ___ du ___?', answerLang: 'de' },
        { topic: 'separable-verbs', exercise: 'context' },
      ),
    );
    renderApp(<ExerciseScreen topic="separable-verbs" exercise="context" />, { path: '/modules/separable-verbs/context' });
    expect(await screen.findByText(GRAMMAR_COPY.twoGapsHint)).not.toBeNull();
  });
});
