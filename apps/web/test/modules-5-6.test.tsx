// Modules 5 («Години») and 6 («Імператив») on the web: the variant switch of a module page, the dial (its name
// never says the time), the soft reject that keeps the field, the time field, the verdict with both phrasings that
// stays until «Далі», and the cards of the imperative (three forms, a note, the word tiles). The last describes are the
// cards of module 9 («Відмінки», the four-cell card) and module 10 («Wo чи Wohin?»: the place drawing, the contrast card).
import { GRAMMAR_COPY, type GrammarAnswerResult, type GrammarPrompt, type GrammarTopicDetail } from '@words/core';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../src/api/endpoints';
import { haptic } from '../src/env/telegram';
import { ExerciseScreen } from '../src/screens/ExerciseScreen';
import { ModuleScreen } from '../src/screens/ModuleScreen';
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

const button = (name: string): HTMLButtonElement => screen.getByRole('button', { name }) as HTMLButtonElement;
const field = async (): Promise<HTMLInputElement> => (await screen.findByLabelText(S.train.inputLabel)) as HTMLInputElement;

const VARIANTS = [
  { id: 'informal', label: 'Розмовний', emoji: '💬', description: 'Viertel vor zwölf' },
  { id: 'official', label: 'Офіційний', emoji: '🕐', description: 'elf Uhr fünfundvierzig' },
];

/** Module 5 as the API gives it. */
const clock = (over: Partial<GrammarTopicDetail> = {}): GrammarTopicDetail =>
  topicDetail({
    id: 'clock',
    number: 5,
    title: 'Години',
    subtitle: 'Wie spät ist es? · halb · Viertel · Uhr',
    exercises: [
      { kind: 'clock-face', title: 'Годинник', description: 'Подивись на стрілки й напиши час словами', emoji: null, total: 48, answered: 0, done: false, mistakes: 0 },
      { kind: 'set-clock', title: 'Постав годинник', description: 'Прочитай час і напиши його цифрами', emoji: null, total: 40, answered: 0, done: false, mistakes: 0 },
    ],
    reference: null,
    weakExercise: 'clock-face',
    weak: [],
    variants: VARIANTS,
    variant: 'informal',
    ...over,
  });

/** Module 6 as the API gives it. */
const imperative = (): GrammarTopicDetail =>
  topicDetail({
    id: 'imperative',
    number: 6,
    title: 'Імператив',
    subtitle: 'Nimm! · Nehmt! · Nehmen Sie!',
    exercises: [
      { kind: 'three-forms', title: 'Три форми', description: 'du · ihr · Sie', emoji: null, total: 60, answered: 0, done: false, mistakes: 0 },
      { kind: 'note', title: 'Записка', description: 'Допиши наказ', emoji: null, total: 36, answered: 0, done: false, mistakes: 0 },
      { kind: 'word-order', title: 'Збери наказ', description: 'Розстав слова', emoji: null, total: 32, answered: 0, done: false, mistakes: 0 },
    ],
    reference: null,
    weakExercise: 'three-forms',
    weak: [],
  });

const clockFace = (itemId = 'uz-k-1130-i'): GrammarPrompt => ({
  exercise: 'clock-face', itemId, h: 11, m: 30, dayPart: 'vormittags', variant: 'informal', hint: '11:30', answerLang: 'de',
});

const setClock = (itemId = 'uz-z-0825-i'): GrammarPrompt => ({
  exercise: 'set-clock', itemId, de: 'Wir treffen uns um fünf vor halb neun.', dayPart: null, variant: 'informal', answerLang: 'time',
});

const timeDetail = (typed: { h: number; m: number } | null = null): GrammarAnswerResult['detail'] => ({
  time: { digital: '11:30', h: 11, m: 30, informal: 'halb zwölf', official: 'elf Uhr dreißig', variant: 'informal', typed },
  row: null,
  decisive: null,
  distractors: [],
});

describe('the variant of a module', () => {
  beforeEach(() => {
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
  });

  it('a module with variants has the «Режим» switch; a tap sets the variant and the page follows', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(clock());
    vi.mocked(api.setModuleVariant).mockResolvedValue(clock({ variant: 'official' }));
    renderApp(<ModuleScreen topic="clock" />, { path: '/modules/clock' });

    const tabs = await screen.findByRole('tablist', { name: S.modules.variantTitle });
    expect(tabs).not.toBeNull();
    const official = screen.getByRole('tab', { name: '🕐 Офіційний' });
    expect(screen.getByRole('tab', { name: '💬 Розмовний' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Viertel vor zwölf')).not.toBeNull();

    await userEvent.setup().click(official);
    expect(vi.mocked(api.setModuleVariant).mock.calls).toEqual([['clock', { variant: 'official' }]]);
    expect(await screen.findByText('elf Uhr fünfundvierzig')).not.toBeNull();
    expect(screen.getByRole('tab', { name: '🕐 Офіційний' }).getAttribute('aria-selected')).toBe('true');
  });

  it('a module without variants has no switch', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(topicDetail());
    renderApp(<ModuleScreen topic="modal-verbs" />, { path: '/modules/modal-verbs' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Модальні дієслова' })).not.toBeNull();
    expect(screen.queryByRole('tablist', { name: S.modules.variantTitle })).toBeNull();
  });
});

describe('«Годинник» on the web', () => {
  beforeEach(() => {
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
    vi.mocked(api.getModuleTopic).mockResolvedValue(clock());
  });

  it('the dial is an image whose name never says the time; the time in digits is behind the hint', async () => {
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(clockFace(), { topic: 'clock', variant: 'informal' }));
    renderApp(<ExerciseScreen topic="clock" exercise="clock-face" />, { path: '/modules/clock/clock-face' });

    const dial = await screen.findByRole('img', { name: /Годинник/ });
    const name = dial.getAttribute('aria-label') ?? '';
    expect(name).not.toMatch(/halb|zwölf|11|30/);
    expect(screen.getByText(GRAMMAR_COPY.clockAsk)).not.toBeNull();
    expect(screen.getByText('11:30').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('digits in the answer: no verdict, the hint under the field, the text kept; then words get their verdict', async () => {
    const next = activeRound(clockFace('uz-k-1145-i'), { topic: 'clock', variant: 'informal' });
    const started = activeRound(clockFace(), { topic: 'clock', variant: 'informal' });
    vi.mocked(api.startModuleRound).mockResolvedValue(started);
    vi.mocked(api.answerModule)
      .mockResolvedValueOnce(grammarResult('uz-k-1130-i', started, { verdict: 'retry', expected: '', why: GRAMMAR_COPY.writeInWords }))
      .mockResolvedValueOnce(grammarResult('uz-k-1130-i', next, { expected: 'halb zwölf', why: '30 хв = halb.', detail: timeDetail() }));
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="clock" exercise="clock-face" />, { path: '/modules/clock/clock-face' });

    const input = await field();
    await user.type(input, 'halb 12{Enter}');
    expect(await screen.findByRole('status')).toHaveProperty('textContent', GRAMMAR_COPY.writeInWords);
    expect(screen.queryByRole('button', { name: S.train.next })).toBeNull();
    expect(input.value).toBe('halb 12');
    expect(haptic).toHaveBeenCalledWith('warning');

    await user.clear(input);
    expect(screen.queryByText(GRAMMAR_COPY.writeInWords)).toBeNull();
    await user.type(input, 'halb zwölf{Enter}');
    expect(await screen.findByText(S.modules.stampCorrect)).not.toBeNull();
    // both registers, the asked one in bold, and the digits; «Чому» after every answer of «Годинник»
    expect(screen.getByText('halb zwölf', { selector: 'strong' })).not.toBeNull();
    expect(screen.getByText('elf Uhr dreißig')).not.toBeNull();
    expect(screen.getAllByText('11:30').length).toBeGreaterThan(0);
    expect(screen.getByText('30 хв = halb.')).not.toBeNull();
  });

  it('the verdict stays until «Далі»: no timer moves the round on', async () => {
    const next = activeRound(clockFace('uz-k-1145-i'), { topic: 'clock', variant: 'informal' });
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(clockFace(), { topic: 'clock', variant: 'informal' }));
    vi.mocked(api.answerModule).mockResolvedValue(grammarResult('uz-k-1130-i', next, { expected: 'halb zwölf', detail: timeDetail() }));
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="clock" exercise="clock-face" />, { path: '/modules/clock/clock-face' });

    await user.type(await field(), 'halb zwölf{Enter}');
    expect(await screen.findByText(S.modules.stampCorrect)).not.toBeNull();
    vi.useFakeTimers();
    try {
      act(() => {
        vi.advanceTimersByTime(10_000);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(screen.getByText(S.modules.stampCorrect)).not.toBeNull();
    expect(button(S.train.next).disabled).toBe(false);
    await user.click(button(S.train.next));
    expect(screen.queryByText(S.modules.stampCorrect)).toBeNull();
  });

  it('«Постав годинник»: a numeric field that puts the colon in; the verdict turns the hands', async () => {
    const started = activeRound(setClock(), { topic: 'clock', exercise: 'set-clock', variant: 'informal' });
    vi.mocked(api.startModuleRound).mockResolvedValue(started);
    vi.mocked(api.answerModule).mockResolvedValue(
      grammarResult('uz-z-0825-i', activeRound(setClock('uz-z-1130-i'), { topic: 'clock', exercise: 'set-clock' }), {
        verdict: 'wrong', expected: '08:25', otherFormHint: '09:30 — це «halb zehn». А «fünf vor halb neun» = 08:25.',
        detail: { ...timeDetail({ h: 9, m: 30 })!, time: { ...timeDetail()!.time!, digital: '08:25', h: 8, m: 25, typed: { h: 9, m: 30 } } },
      }),
    );
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="clock" exercise="set-clock" />, { path: '/modules/clock/set-clock' });

    const input = await field();
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.placeholder).toBe('14:35');
    expect(screen.queryByRole('group', { name: S.train.umlautKeysLabel })).toBeNull();
    expect(screen.getByRole('img', { name: S.modules.clockLabel })).not.toBeNull();
    await user.type(input, '09');
    expect(input.value).toBe('09:');
    await user.type(input, '30x');
    expect(input.value).toBe('09:30');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('09:30 — це «halb zehn». А «fünf vor halb neun» = 08:25.')).not.toBeNull();
    expect(screen.getByRole('img', { name: S.modules.clockAnswerLabel })).not.toBeNull();
    // the retype of a time compares the time: «825» is «08:25»
    await user.type(await field(), '0825');
    expect(button(S.train.next).disabled).toBe(false);
  });

  it('«Постав годинник»: no colon after two digits that cannot open an hour, so «830» stays 8:30', async () => {
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(setClock(), { topic: 'clock', exercise: 'set-clock', variant: 'informal' }));
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="clock" exercise="set-clock" />, { path: '/modules/clock/set-clock' });
    const input = await field();
    await user.type(input, '830');
    expect(input.value).toBe('830');
    await user.clear(input);
    await user.type(input, '1230');
    expect(input.value).toBe('12:30');
  });
});

describe('«Імператив» on the web', () => {
  beforeEach(() => {
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
    vi.mocked(api.getModuleTopic).mockResolvedValue(imperative());
  });

  it('three forms: the three cells, the done one with its command, the current one marked', async () => {
    const prompt: GrammarPrompt = {
      exercise: 'three-forms', itemId: 'im-f-0-1', verb: 'sehen', uk: 'глянь(те)', cue: 'sehen · mal', pronoun: 'ihr',
      cells: [
        { itemId: 'im-f-0-0', pronoun: 'du', done: true, answer: 'Sieh mal!' },
        { itemId: 'im-f-0-1', pronoun: 'ihr', done: false, answer: null },
        { itemId: 'im-f-0-2', pronoun: 'Sie', done: false, answer: null },
      ],
      persons: true,
      answerLang: 'de',
    };
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(prompt, { topic: 'imperative' }));
    renderApp(<ExerciseScreen topic="imperative" exercise="three-forms" />, { path: '/modules/imperative/three-forms' });

    expect(await screen.findByText('sehen · mal')).not.toBeNull();
    expect(screen.getByText('Sieh mal!')).not.toBeNull();
    const cells = screen.getAllByRole('listitem');
    expect(cells).toHaveLength(3);
    expect(cells[1]!.getAttribute('aria-current')).toBe('step');
    expect(cells[2]!.textContent).not.toContain('Sehen');
  });

  it('a note: the greeting, the filled gaps, the current gap with its infinitive, the signature', async () => {
    const prompt: GrammarPrompt = {
      exercise: 'note', itemId: 'im-n-000-1', greeting: 'Liebe Kinder,', signature: 'Mama',
      parts: [
        { kind: 'text', text: 'ich bin bei Oma. ' },
        { kind: 'gap', itemId: 'im-n-000-0', infinitive: 'füttern', state: 'done', text: 'Füttert' },
        { kind: 'text', text: ' die Katze und ' },
        { kind: 'gap', itemId: 'im-n-000-1', infinitive: 'aufräumen', state: 'current', text: null },
        { kind: 'text', text: ' euer Zimmer ' },
        { kind: 'gap', itemId: 'im-n-000-1', infinitive: null, state: 'current', text: null },
        { kind: 'text', text: '!' },
      ],
      answerLang: 'de',
    };
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(prompt, { topic: 'imperative' }));
    renderApp(<ExerciseScreen topic="imperative" exercise="note" />, { path: '/modules/imperative/note' });

    expect(await screen.findByText('Liebe Kinder,')).not.toBeNull();
    expect(screen.getByText('Mama')).not.toBeNull();
    expect(screen.getByText('Füttert', { selector: 'strong' })).not.toBeNull();
    expect(screen.getByText('___ (aufräumen)')).not.toBeNull();
    expect(screen.getByText(GRAMMAR_COPY.noteAsk)).not.toBeNull();
  });

  it('word order: a tapped tile goes into the field, the field keeps the focus', async () => {
    const prompt: GrammarPrompt = { exercise: 'word-order', itemId: 'im-o-000', tiles: ['Zimmer', 'Räumt', 'auf', 'euer'], uk: 'Приберіть свою кімнату!', answerLang: 'de' };
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(prompt, { topic: 'imperative' }));
    vi.mocked(api.answerModule).mockResolvedValue(grammarResult('im-o-000', { status: 'idle' }, { expected: 'Räumt euer Zimmer auf!' }));
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="imperative" exercise="word-order" />, { path: '/modules/imperative/word-order' });

    const input = await field();
    expect(screen.getByText('Приберіть свою кімнату!')).not.toBeNull();
    for (const tile of ['Räumt', 'euer', 'Zimmer', 'auf']) await user.click(button(tile));
    expect(input.value).toBe('Räumt euer Zimmer auf ');
    expect(document.activeElement).toBe(input);
    await user.keyboard('{Enter}');
    expect(vi.mocked(api.answerModule).mock.calls[0]![0]).toEqual({ itemId: 'im-o-000', answer: 'Räumt euer Zimmer auf ' });
  });
});

/** Module 9 and module 10 as the API gives them (the counts of their exercises are not the point here). */
const cases = (): GrammarTopicDetail =>
  topicDetail({
    id: 'cases',
    number: 9,
    title: 'Відмінки',
    subtitle: 'der · den · dem · einen · meinem',
    exercises: [{ kind: 'three-forms', title: 'Таблиця', description: 'Akkusativ · der Tisch', emoji: '📋', total: 4, answered: 0, done: false, mistakes: 0 }],
    reference: null,
    weakExercise: 'three-forms',
    weak: [],
  });

const twoWay = (): GrammarTopicDetail =>
  topicDetail({
    id: 'two-way',
    number: 10,
    title: 'Wo чи Wohin?',
    subtitle: 'auf den Tisch · auf dem Tisch',
    exercises: [
      { kind: 'place', title: 'Картинка', description: 'Малюнок дає прийменник, дієслово дає відмінок', emoji: '🖼', total: 40, answered: 0, done: false, mistakes: 0 },
      { kind: 'contrast', title: 'Пара', description: 'lege auf den Tisch — liegt auf dem Tisch', emoji: '⚖️', total: 2, answered: 0, done: false, mistakes: 0 },
    ],
    reference: null,
    weakExercise: 'contrast',
    weak: [],
  });

const place = (): GrammarPrompt => ({
  exercise: 'place', itemId: 'wp-p-000-0', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"></svg>',
  alt: 'Кішка біля столу', de: 'Die Katze springt ___.', noun: 'der Tisch', uk: 'Кішка стрибає на стіл.', answerLang: 'de',
});

/** The card «Пара» with its first line answered: «den», «Wohin?»; the second line is the current one. */
const contrast = (): GrammarPrompt => ({
  exercise: 'contrast', itemId: 'wp-q-000-1', cue: 'der Tisch', uk: 'Книжка лежить на столі.',
  lines: [
    { itemId: 'wp-q-000-0', de: 'Ich lege das Buch auf ___ Tisch.', state: 'done', answer: 'den', label: 'Wohin?' },
    { itemId: 'wp-q-000-1', de: 'Das Buch liegt auf ___ Tisch.', state: 'current', answer: null, label: null },
  ],
  answerLang: 'de',
});

describe('«Wo чи Wohin?» and the four-cell card on the web', () => {
  beforeEach(() => {
    vi.mocked(api.getModuleState).mockResolvedValue({ status: 'idle' });
  });

  it('the place: the drawing with its alt, the sentence and the landmark; the translation is behind the hint', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(twoWay());
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(place(), { topic: 'two-way', exercise: 'place' }));
    const user = userEvent.setup();
    renderApp(<ExerciseScreen topic="two-way" exercise="place" />, { path: '/modules/two-way/place' });

    expect(await screen.findByRole('img', { name: 'Кішка біля столу' })).not.toBeNull();
    expect(screen.getByText('Die Katze springt ___.').getAttribute('lang')).toBe('de');
    expect(screen.getByText('der Tisch').getAttribute('lang')).toBe('de');
    const hint = button(S.modules.showHint);
    expect(hint.textContent).toContain('Кішка стрибає на стіл.');
    await user.click(hint);
    expect(screen.queryByRole('button', { name: S.modules.showHint })).toBeNull();
    expect(screen.getByText('Кішка стрибає на стіл.').getAttribute('lang')).toBe('uk');
  });

  it('the contrast card: a done line shows its answer in bold and its question, the current line is marked', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(twoWay());
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(contrast(), { topic: 'two-way', exercise: 'contrast' }));
    renderApp(<ExerciseScreen topic="two-way" exercise="contrast" />, { path: '/modules/two-way/contrast' });

    expect(await screen.findByText('der Tisch')).not.toBeNull();
    expect(screen.getByText('den', { selector: 'strong' })).not.toBeNull();
    expect(screen.getByText('Wohin?').getAttribute('lang')).toBe('de');
    const lines = screen.getAllByRole('listitem');
    expect(lines).toHaveLength(2);
    expect(lines[0]!.textContent).toContain('Ich lege das Buch auf den Tisch.');
    expect(lines[0]!.getAttribute('aria-current')).toBeNull();
    expect(lines[1]!.getAttribute('aria-current')).toBe('step');
    expect(lines[1]!.textContent).toContain('Das Buch liegt auf ___ Tisch.');
    expect(button(S.modules.showHint)).not.toBeNull();
  });

  it('a card of four cells (the cases) takes two columns, so that «meinem» fits a phone', async () => {
    vi.mocked(api.getModuleTopic).mockResolvedValue(cases());
    const prompt: GrammarPrompt = {
      exercise: 'three-forms', itemId: 'cs-f-000-1', verb: 'Tisch', uk: 'стіл', cue: 'Akkusativ · der Tisch', pronoun: 'ein',
      cells: [
        { itemId: 'cs-f-000-0', pronoun: 'der', done: true, answer: 'den' },
        { itemId: 'cs-f-000-1', pronoun: 'ein', done: false, answer: null },
        { itemId: 'cs-f-000-2', pronoun: 'kein', done: false, answer: null },
        { itemId: 'cs-f-000-3', pronoun: 'mein', done: false, answer: null },
      ],
      persons: false,
      answerLang: 'de',
    };
    vi.mocked(api.startModuleRound).mockResolvedValue(activeRound(prompt, { topic: 'cases', exercise: 'three-forms' }));
    renderApp(<ExerciseScreen topic="cases" exercise="three-forms" />, { path: '/modules/cases/three-forms' });

    const cells = await screen.findAllByRole('listitem');
    expect(cells).toHaveLength(4);
    expect(cells[0]!.parentElement!.className).toMatch(/cellsFour/);
  });
});
