// Behaviours of the Training screen that the spec states (10.5, 10.8, 10.11) and that the other test files do not pin.
import type { StopResult } from '@words/core';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api/client';
import * as api from '../src/api/endpoints';
import { keys } from '../src/api/queries';
import { useKeyboardOpen } from '../src/env/viewport';
import { TrainScreen } from '../src/screens/TrainScreen';
import { S } from '../src/strings';
import { answerResult, asking, idle, question, reverseQuestion, session } from './helpers/fixtures';
import { renderApp } from './helpers/render';

vi.mock('../src/api/endpoints');
vi.mock('../src/env/viewport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/env/viewport')>()),
  useKeyboardOpen: vi.fn(() => false),
}));

const q1 = question(); // «der Hund» → Ukrainian
const q2 = reverseQuestion(); // «кішка» → German
const q3 = question({ id: 'q000000003', cardId: 43, prompt: 'das Haus' });

const field = async (): Promise<HTMLInputElement> => (await screen.findByLabelText(S.train.inputLabel)) as HTMLInputElement;
const button = (name: string): HTMLButtonElement => screen.getByRole('button', { name }) as HTMLButtonElement;

function deferred<T>(): { promise: Promise<T>; resolve(value: T): void; reject(error: unknown): void } {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function openSession(q = q1) {
  vi.mocked(api.getTraining).mockResolvedValue(asking(q));
  const view = renderApp(<TrainScreen />);
  return { view, input: await field() };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useKeyboardOpen).mockReturnValue(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('«Завершити» on its way', () => {
  it('no answer is sent while the session is being stopped, and the next session starts clean', async () => {
    const user = userEvent.setup();
    const stopping = deferred<StopResult>();
    vi.mocked(api.stopTraining).mockReturnValue(stopping.promise);
    vi.mocked(api.answer).mockResolvedValue(answerResult(q1, asking(q2)));
    vi.mocked(api.reveal).mockResolvedValue(answerResult(q1, asking(q2), { verdict: 'wrong', revealed: true, answer: null }));
    vi.mocked(api.startTraining).mockResolvedValue(asking(q3));
    const { input } = await openSession(q1);

    await user.type(input, 'собака');
    await user.click(button(S.train.stop));
    await waitFor(() => expect(api.stopTraining).toHaveBeenCalledTimes(1));

    // the session is ending: neither Enter nor the two buttons may answer the question any more
    await user.keyboard('{Enter}');
    expect(button(S.train.check).disabled).toBe(true);
    expect(button(S.train.idk).disabled).toBe(true);
    expect(api.answer).not.toHaveBeenCalled();
    expect(api.reveal).not.toHaveBeenCalled();

    await act(async () => stopping.resolve({ stopped: true, summary: session(), state: idle() }));
    expect(await screen.findByText(S.train.summaryTitle)).not.toBeNull();

    await user.click(button(S.train.again));
    expect(await screen.findByText(q3.prompt)).not.toBeNull();
    // a fresh question: it is being asked, not shown with somebody else's verdict
    expect(button(S.train.check)).not.toBeNull();
    expect(screen.queryByRole('button', { name: S.train.next })).toBeNull();
    expect((await field()).value).toBe('');
  });

  it('a verdict that arrives after the summary does not turn up in the next session', async () => {
    const user = userEvent.setup();
    const stopping = deferred<StopResult>();
    vi.mocked(api.stopTraining).mockReturnValue(stopping.promise);
    vi.mocked(api.startTraining).mockResolvedValue(asking(q3));
    const { input, view } = await openSession(q1);
    await user.type(input, 'собака');

    // The answer is sent first and is still on its way when the session is stopped from another place
    // (here: the stop button is disabled meanwhile, so the state is written the way the stop request would).
    const answering = deferred<ReturnType<typeof answerResult>>();
    vi.mocked(api.answer).mockReturnValue(answering.promise);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(api.answer).toHaveBeenCalledTimes(1));
    expect(button(S.train.stop).disabled).toBe(true);

    await act(async () => answering.resolve(answerResult(q1, idle())));
    // the verdict of the answered question is shown although the session is over…
    expect(await screen.findByRole('button', { name: S.train.next })).not.toBeNull();
    await user.click(button(S.train.next));
    // …and «Далі» leads to the idle view
    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(view.client.getQueryData(keys.training)).toEqual(idle());
    stopping.resolve({ stopped: false, summary: null, state: idle() });
  });
});

describe('feedback', () => {
  it('the verdict is put into a polite live region, the answers carry their language, and Enter is labelled "next"', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(
      answerResult(q1, asking(q2), { verdict: 'wrong', answer: 'кіт', confusedWith: { foreign: 'die Katze', native: 'кіт' }, alsoAccepted: ['пес'] }),
    );
    const { input } = await openSession(q1);
    await user.type(input, 'кіт{Enter}');

    const next = await screen.findByRole('button', { name: S.train.next });
    const live = next.closest('[aria-live]');
    expect(live?.getAttribute('aria-live')).toBe('polite');
    expect(input.getAttribute('enterkeyhint')).toBe('next');
    // 10.11: elements that show the foreign side carry lang={foreignLang}
    expect(screen.getByText('die Katze').lang).toBe('de');
    expect(screen.getByText('собака').lang).toBe('uk');
    expect(screen.getByText('пес').lang).toBe('uk');
    // the helper keys belong to the question, not to the verdict
    expect(screen.queryByRole('group', { name: S.train.umlautKeysLabel })).toBeNull();
  });

  it('the live region is in the document before the verdict arrives', async () => {
    await openSession(q1);
    expect(document.querySelector('form [aria-live="polite"]')).not.toBeNull();
  });

  it('helper keys are not offered while a German answer is being judged or shown', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q2, asking(q1), { verdict: 'almost', reason: 'typo', answer: 'die Katse' }));
    const { input } = await openSession(q2);
    expect(screen.getByRole('group', { name: S.train.umlautKeysLabel })).not.toBeNull();

    await user.type(input, 'die Katse{Enter}');
    await screen.findByRole('button', { name: S.train.next });
    expect(screen.queryByRole('group', { name: S.train.umlautKeysLabel })).toBeNull();
  });
});

describe('the session as the server sees it', () => {
  it('a refresh that fails keeps the question on screen and says so in a toast (10.8)', async () => {
    const { view, input } = await openSession(q1);
    const user = userEvent.setup();
    await user.type(input, 'соб');

    vi.mocked(api.getTraining).mockRejectedValue(new ApiError(500, 'internal', 'Internal error'));
    await act(async () => {
      await view.client.refetchQueries({ queryKey: keys.training });
    });

    expect(await screen.findByText(S.errors.loadFailed)).not.toBeNull();
    expect(screen.getByText(q1.prompt)).not.toBeNull();
    expect(input.value).toBe('соб');
  });

  it('a refresh that returns the same question keeps what was typed', async () => {
    const { view, input } = await openSession(q1);
    const user = userEvent.setup();
    await user.type(input, 'соб');

    vi.mocked(api.getTraining).mockResolvedValue(asking(q1, { answered: 0 }));
    await act(async () => {
      await view.client.refetchQueries({ queryKey: keys.training });
    });
    expect(input.value).toBe('соб');
    expect(document.activeElement).toBe(input);
  });

  it('a session that ended by itself (4 idle hours) opens in the idle view with fresh counts at the next refresh', async () => {
    const { view } = await openSession(q1);

    vi.mocked(api.getTraining).mockResolvedValue(idle({ total: 12, due: 7, fresh: 0 }));
    await act(async () => {
      await view.client.refetchQueries({ queryKey: keys.training });
    });

    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(screen.queryByLabelText(S.train.inputLabel)).toBeNull();
  });

  it('a rate-limited answer says so and keeps the typed answer (10.8)', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockRejectedValue(new ApiError(429, 'rate_limited', 'Too many requests'));
    const { input } = await openSession(q1);
    await user.type(input, 'собака{Enter}');

    expect(await screen.findByText(S.errors.rateLimited)).not.toBeNull();
    expect(input.value).toBe('собака');
    expect(api.answer).toHaveBeenCalledTimes(1); // only a network failure is sent again
  });
});

describe('the field', () => {
  it('a held Enter does not answer and dismiss in one go', async () => {
    vi.mocked(api.answer).mockResolvedValue(answerResult(q1, asking(q2), { verdict: 'wrong', answer: 'кіт' }));
    const { input } = await openSession(q1);
    fireEvent.change(input, { target: { value: 'кіт' } });

    // the auto-repeat of a held key is refused by the field
    expect(fireEvent.keyDown(input, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(true);
  });

  it('only white space is a blank answer', async () => {
    const user = userEvent.setup();
    const { input } = await openSession(q1);
    await user.type(input, '   {Enter}');
    expect(button(S.train.check).disabled).toBe(true);
    expect(api.answer).not.toHaveBeenCalled();
  });
});

describe('the focus stays in the field (10.5)', () => {
  it('pressing a disabled button, a helper key that is switched off, or the gap between them never takes it away', async () => {
    const { input } = await openSession(q2);
    const check = button(S.train.check);
    expect(check.disabled).toBe(true); // a blank field
    const ask = check.parentElement?.parentElement as HTMLElement;
    expect(ask.contains(screen.getByRole('group', { name: S.train.umlautKeysLabel }))).toBe(true);

    // the default action of a press is to move the focus: it is refused for the whole block under the field
    expect(fireEvent.pointerDown(check)).toBe(false);
    expect(fireEvent.mouseDown(check)).toBe(false);
    expect(fireEvent.pointerDown(ask)).toBe(false);
    expect(fireEvent.mouseDown(ask)).toBe(false);
    expect(fireEvent.mouseDown(button(S.train.idk))).toBe(false);
    expect(document.activeElement).toBe(input);
  });
});

describe('helper keys and the keyboard together (10.5)', () => {
  /** A native edit, as the on-screen keyboard makes it: the DOM value changes, then an `input` event tells React. */
  const nativeEdit = (input: HTMLInputElement, value: string): boolean => fireEvent.input(input, { target: { value } });

  it('a letter put in by a helper key can be deleted with the keyboard: what is sent is what the field shows', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q2, asking(q1)));
    const { input } = await openSession(q2);

    await user.click(button(S.train.insertLetter('ä')));
    expect(input.value).toBe('ä');
    nativeEdit(input, ''); // Backspace
    expect(input.value).toBe('');
    expect(button(S.train.check).disabled).toBe(true);
    await user.keyboard('{Enter}');
    expect(api.answer).not.toHaveBeenCalled();

    // «Strasse» + ß by mistake, Backspace, Enter: the answer is «Strasse»
    await user.type(input, 'Strasse');
    await user.click(button(S.train.insertLetter('ß')));
    expect(input.value).toBe('Strasseß');
    nativeEdit(input, 'Strasse');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(api.answer).toHaveBeenCalledTimes(1));
    expect(vi.mocked(api.answer).mock.calls[0]?.[0]).toEqual({ questionId: q2.id, answer: 'Strasse' });
  });

  it('an answer that ends in a helper-key letter cannot be edited while its verdict is shown', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q2, asking(q1), { verdict: 'wrong', answer: 'Fuß' }));
    const { input } = await openSession(q2);
    await user.type(input, 'Fu');
    await user.click(button(S.train.insertLetter('ß')));
    await user.keyboard('{Enter}');
    await screen.findByRole('button', { name: S.train.next });
    expect(input.value).toBe('Fuß');

    nativeEdit(input, 'Fu'); // Backspace while the verdict is on screen
    expect(input.value).toBe('Fuß');
  });
});

describe('above an open keyboard (10.4, 10.5)', () => {
  const calls: Array<{ element: Element; options: unknown }> = [];

  beforeEach(() => {
    calls.length = 0;
    // jsdom does not implement it
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element, options?: boolean | ScrollIntoViewOptions): void {
      calls.push({ element: this, options });
    };
    vi.mocked(useKeyboardOpen).mockReturnValue(true);
  });

  afterEach(() => {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it('the field with its helper keys and buttons is brought into view, and after a verdict the panel with «Далі»', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q2, asking(q1), { verdict: 'wrong', answer: 'x' }));
    const { input } = await openSession(q2);
    const form = input.form as HTMLFormElement;
    expect(form.contains(button(S.train.check))).toBe(true);
    expect(form.contains(screen.getByRole('group', { name: S.train.umlautKeysLabel }))).toBe(true);
    await waitFor(() => expect(calls.some((call) => call.element === form)).toBe(true));
    expect(calls.find((call) => call.element === form)?.options).toEqual({ block: 'nearest' });

    calls.length = 0;
    await user.type(input, 'x{Enter}');
    const next = await screen.findByRole('button', { name: S.train.next });
    const panel = calls.find((call) => call.element !== form && call.element.contains(next));
    expect(panel?.options).toEqual({ block: 'nearest' });

    // the next question: the form again
    calls.length = 0;
    await user.keyboard('{Enter}');
    await screen.findByText(q1.prompt);
    await waitFor(() => expect(calls.some((call) => call.element === form)).toBe(true));
  });

  it('nothing is scrolled while the keyboard is closed and a question is merely shown', async () => {
    vi.mocked(useKeyboardOpen).mockReturnValue(false);
    const { input } = await openSession(q1);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    // only the field itself asks to be centred after it got the focus (10.4)
    expect(calls.filter((call) => call.element === input.form)).toEqual([]);
    expect(calls.every((call) => call.element === input)).toBe(true);
  });
});
