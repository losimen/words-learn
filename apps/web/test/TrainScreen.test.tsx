import { ACCEPT_COPY, FEEDBACK_COPY, directionLabel, levelChangeCopy, queueLine, verdictCopy, type AnswerResult, type Question } from '@words/core';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api/client';
import * as api from '../src/api/endpoints';
import { haptic, hideTelegramKeyboard } from '../src/env/telegram';
import { useKeyboardOpen } from '../src/env/viewport';
import { TrainScreen } from '../src/screens/TrainScreen';
import { S } from '../src/strings';
import { answerResult, asking, card, idle, outcome, question, reverseQuestion, session } from './helpers/fixtures';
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

const q1 = question(); // «der Hund» → Ukrainian
const q2 = reverseQuestion(); // «кішка» → German
const network = (): ApiError => new ApiError(0, 'network', 'Network request failed');

const field = async (): Promise<HTMLInputElement> => (await screen.findByLabelText(S.train.inputLabel)) as HTMLInputElement;
const button = (name: string): HTMLButtonElement => screen.getByRole('button', { name }) as HTMLButtonElement;
const firstArg = (mock: unknown): unknown => vi.mocked(mock as (...args: unknown[]) => unknown).mock.calls.map((call) => call[0]);

/** A screen with an active session asking `q`. */
async function openSession(q: Question = q1): Promise<HTMLInputElement> {
  vi.mocked(api.getTraining).mockResolvedValue(asking(q));
  renderApp(<TrainScreen />);
  return field();
}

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
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('before a session', () => {
  it('[P22] the idle view says what waits, in the words of queueLine(counts)', async () => {
    vi.mocked(api.getTraining).mockResolvedValue(idle({ total: 12, due: 3, fresh: 5 }));
    renderApp(<TrainScreen />);

    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(screen.getByText(queueLine({ due: 3, fresh: 5 }))).not.toBeNull();
    expect(screen.getByText(S.train.idleTotal(12))).not.toBeNull();
    expect(button(S.train.start).disabled).toBe(false);
  });

  it('[P11] «Почати» starts a session and the question appears with the field focused', async () => {
    const user = userEvent.setup();
    vi.mocked(api.getTraining).mockResolvedValue(idle());
    vi.mocked(api.startTraining).mockResolvedValue(asking(q1));
    renderApp(<TrainScreen />);

    await user.click(await screen.findByRole('button', { name: S.train.start }));

    const input = await field();
    expect(api.startTraining).toHaveBeenCalledTimes(1);
    expect(screen.getByText(q1.prompt)).not.toBeNull();
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('');
    expect(screen.queryByText(S.train.idleTitle)).toBeNull();
  });

  it('[P11] an active session resumes by itself: the screen opens on its question', async () => {
    const input = await openSession(q1);
    expect(screen.getByText(q1.prompt)).not.toBeNull();
    expect(document.activeElement).toBe(input);
    expect(api.startTraining).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: S.train.start })).toBeNull();
  });

  it('shows the empty state without cards and leads to the add sheet', async () => {
    const user = userEvent.setup();
    vi.mocked(api.getTraining).mockResolvedValue(idle({ total: 0, due: 0, fresh: 0 }));
    const view = renderApp(<TrainScreen />);

    expect(await screen.findByText(S.train.noCardsTitle)).not.toBeNull();
    expect(screen.getByText(S.train.noCardsBody)).not.toBeNull();
    expect(screen.queryByRole('button', { name: S.train.start })).toBeNull();

    await user.click(button(S.train.addWords));
    expect(view.path()).toBe('/words?add=1');
  });

  it('shows a skeleton while loading, and an error with a retry when the first load fails', async () => {
    const user = userEvent.setup();
    vi.mocked(api.getTraining).mockRejectedValueOnce(new ApiError(500, 'internal', 'Internal error')).mockResolvedValue(idle());
    renderApp(<TrainScreen />);

    expect(screen.getByRole('status').textContent).toContain(S.common.loading);
    expect(await screen.findByText(S.errors.loadFailed)).not.toBeNull();

    await user.click(button(S.common.retry));
    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
  });

  it('words a network failure as such (after the automatic retries)', async () => {
    vi.mocked(api.getTraining).mockRejectedValue(network());
    renderApp(<TrainScreen />);
    expect(await screen.findByText(S.errors.network)).not.toBeNull();
    expect(api.getTraining).toHaveBeenCalledTimes(3);
  });
});

describe('asking', () => {
  it.each([
    ['foreign_to_native', q1],
    ['native_to_foreign', q2],
  ] as const)('[P16] a %s question shows its direction label and types in the answer language', async (_direction, q) => {
    const input = await openSession(q);
    expect(screen.getByText(directionLabel(q.direction, 'de', 'uk'))).not.toBeNull();
    expect(input.lang).toBe(q.answerLang);
    expect(input.placeholder).toBe(S.train.inputPlaceholder(q.answerLang));
    expect(screen.getByText(q.prompt).lang).toBe(q.promptLang);
  });

  it('the field is set up for typing an answer, not prose', async () => {
    const input = await openSession(q1);
    expect(input.type).toBe('text');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('autocorrect')).toBe('off');
    expect(input.getAttribute('autocapitalize')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.getAttribute('enterkeyhint')).toBe('send');
    expect(input.maxLength).toBe(1000);
  });

  it('[P20] the practice notice is shown iff the question starts free practice', async () => {
    await openSession(question({ tier: 'practice', practiceStarted: true }));
    expect(screen.getByText(FEEDBACK_COPY.practiceNote)).not.toBeNull();
  });

  it('[P20] no practice notice on an ordinary question', async () => {
    await openSession(question({ tier: 'practice', practiceStarted: false }));
    expect(screen.queryByText(FEEDBACK_COPY.practiceNote)).toBeNull();
  });

  it('[P21] helper keys ä ö ü ß appear when the answer is German, each labelled, and insert at the caret', async () => {
    const user = userEvent.setup();
    const input = await openSession(q2);
    const keys = screen.getByRole('group', { name: S.train.umlautKeysLabel });
    for (const letter of ['ä', 'ö', 'ü', 'ß']) {
      expect(within(keys).getByRole('button', { name: S.train.insertLetter(letter) }).textContent).toBe(letter);
    }
    expect(within(keys).getAllByRole('button')).toHaveLength(4);

    await user.type(input, 'Hnde');
    input.setSelectionRange(1, 1);
    await user.click(within(keys).getByRole('button', { name: S.train.insertLetter('ü') }));
    expect(input.value).toBe('Hünde');
    expect(input.selectionStart).toBe(2);
    expect(document.activeElement).toBe(input);

    // a selection is replaced
    input.setSelectionRange(0, input.value.length);
    await user.click(within(keys).getByRole('button', { name: S.train.insertLetter('ß') }));
    expect(input.value).toBe('ß');
    expect(haptic).toHaveBeenCalledWith('selection');
  });

  it('[P21] no helper keys when the answer is Ukrainian', async () => {
    await openSession(q1);
    expect(screen.queryByRole('group', { name: S.train.umlautKeysLabel })).toBeNull();
  });

  it('a blank field does nothing: «Перевірити» is disabled and Enter is ignored', async () => {
    const user = userEvent.setup();
    const input = await openSession(q1);
    expect(button(S.train.check).disabled).toBe(true);

    await user.type(input, '   {Enter}');
    expect(api.answer).not.toHaveBeenCalled();
    expect(button(S.train.idk).disabled).toBe(false);
  });

  it('pressing the buttons does not take the focus away from the field', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockReturnValue(new Promise(() => undefined));
    const input = await openSession(q1);
    await user.type(input, 'собака');
    await user.click(button(S.train.check));
    expect(document.activeElement).toBe(input);
    expect(api.answer).toHaveBeenCalledTimes(1);
    // in flight: the button is busy, the rest of the form waits
    expect(button(S.train.check).getAttribute('aria-busy')).toBe('true');
    expect(button(S.train.check).disabled).toBe(true);
    expect(button(S.train.idk).disabled).toBe(true);
  });
});

describe('answering', () => {
  it('[P12] Enter submits the typed answer for the question on screen', async () => {
    const user = userEvent.setup();
    reducedMotion(true);
    vi.mocked(api.answer).mockResolvedValue(answerResult(q1, asking(q2, { answered: 1, correct: 1 })));
    const input = await openSession(q1);

    await user.type(input, 'собака{Enter}');

    expect(await screen.findByText(verdictCopy({ ...answerResult(q1, idle()).outcome }).title)).not.toBeNull();
    expect(firstArg(api.answer)).toEqual([{ questionId: q1.id, answer: 'собака' }]);
    expect(haptic).toHaveBeenCalledWith('success');
  });

  it('a form of the expected verb is almost: the note names the entry to type, the same words as the bot', async () => {
    const user = userEvent.setup();
    const asked = question({ prompt: 'müssen', promptLang: 'de', answerLang: 'uk', direction: 'foreign_to_native' });
    const result = answerResult(asked, asking(q2, { answered: 1, almost: 1 }), {
      verdict: 'almost',
      reason: 'verb_form',
      dictionaryForm: 'мусити',
      expected: 'мусити',
      answer: 'мушу',
      boxBefore: 0,
      boxAfter: 1,
    });
    vi.mocked(api.answer).mockResolvedValue(result);
    const input = await openSession(asked);

    await user.type(input, 'мушу{Enter}');

    const copy = verdictCopy(result.outcome);
    expect(copy.note).toBe('Це форма дієслова. Напиши початкову форму: мусити.');
    const panel = (await screen.findByText(copy.title)).parentElement as HTMLElement;
    expect(within(panel).getByText(copy.note ?? '')).not.toBeNull();
    expect(within(panel).getByText('мусити')).not.toBeNull();
  });

  it('[P15] the feedback shows the verdict, the canonical answer, the level sentence and the confused card — and no "your answer" row', async () => {
    const user = userEvent.setup();
    const asked = reverseQuestion({ prompt: 'любити' });
    const result = answerResult(asked, asking(q1, { answered: 1, wrong: 1 }), {
      verdict: 'wrong',
      expected: 'lieben',
      answer: 'leben',
      confusedWith: { foreign: 'leben', native: 'жити' },
      boxBefore: 2,
      boxAfter: 0,
    });
    vi.mocked(api.answer).mockResolvedValue(result);
    const input = await openSession(asked);

    await user.type(input, 'leben{Enter}');

    const copy = verdictCopy(result.outcome);
    const stamp = await screen.findByText(copy.title);
    expect(stamp.textContent).toContain(copy.emoji);
    expect(screen.getByText(FEEDBACK_COPY.expectedLabel)).not.toBeNull();
    expect(screen.getByText('lieben').lang).toBe('de');
    expect(screen.getByText(FEEDBACK_COPY.confusedLabel)).not.toBeNull();
    expect(screen.getByText('leben')).not.toBeNull();
    expect(screen.getByText('жити')).not.toBeNull();
    expect(screen.getByText(levelChangeCopy(2, 0) ?? '')).not.toBeNull();
    expect(screen.getByText(S.card.level(0))).not.toBeNull();
    expect(screen.queryByText(FEEDBACK_COPY.yourAnswerLabel)).toBeNull();
    expect(screen.queryByText(FEEDBACK_COPY.alsoAcceptedLabel)).toBeNull();
    expect(haptic).toHaveBeenCalledWith('error');

    // the helper keys and the two actions have given their slot to the panel
    expect(screen.queryByRole('group', { name: S.train.umlautKeysLabel })).toBeNull();
    expect(screen.queryByRole('button', { name: S.train.check })).toBeNull();
    // the next question is known but not shown yet
    expect(screen.getByText('любити')).not.toBeNull();
    expect(screen.queryByText(q1.prompt)).toBeNull();
  });

  it.each([
    ['a missing article', { verdict: 'almost', reason: 'article_missing' }],
    ['another article', { verdict: 'wrong', articleMismatch: true }],
  ] as const)('[P15] %s cannot be overruled: there is no «Мій переклад» button', async (_name, outcome) => {
    const user = userEvent.setup();
    const result = answerResult(q2, asking(q1), { ...outcome, expected: 'die Bank', answer: 'Bank' });
    vi.mocked(api.answer).mockResolvedValue(result);
    const input = await openSession(q2);

    await user.type(input, 'Bank{Enter}');

    await screen.findByText(verdictCopy(result.outcome).title);
    expect(screen.queryByRole('button', { name: ACCEPT_COPY.button })).toBeNull();
  });

  it('[P15] a wrong translation can still be overruled', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q2, asking(q1), { verdict: 'wrong', expected: 'schön', answer: 'gut' }));
    const input = await openSession(q2);

    await user.type(input, 'gut{Enter}');

    expect(await screen.findByRole('button', { name: ACCEPT_COPY.button })).not.toBeNull();
  });

  it('[P15] a right answer is shown as the pair, with the note and the other accepted translations', async () => {
    const user = userEvent.setup();
    const result = answerResult(q2, asking(q1), {
      expected: 'schön',
      answer: 'schoen',
      transliterated: true,
      alsoAccepted: ['hübsch', 'fein'],
      boxBefore: 1,
      boxAfter: 1,
    });
    vi.mocked(api.answer).mockResolvedValue(result);
    const input = await openSession(q2);

    await user.type(input, 'schoen{Enter}');

    const copy = verdictCopy(result.outcome);
    const panel = (await screen.findByText(copy.title)).parentElement as HTMLElement;
    expect(within(panel).getByText(copy.note ?? '')).not.toBeNull();
    expect(within(panel).getByText('schön')).not.toBeNull();
    // «prompt — expected»: the prompt is repeated next to the canonical answer
    expect(within(panel).getByText(q2.prompt)).not.toBeNull();
    expect(within(panel).getByText(FEEDBACK_COPY.alsoAcceptedLabel)).not.toBeNull();
    expect(within(panel).getByText('hübsch; fein')).not.toBeNull();
    // the level did not change: the meter text, but no sentence
    expect(within(panel).getByText(S.card.level(1))).not.toBeNull();
    expect(within(panel).queryByText(/→/)).toBeNull();
  });

  it('in feedback the field is neither readOnly nor disabled, keeps the focus, shows the answer and rejects edits', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q1, asking(q2), { verdict: 'wrong', answer: 'кіт', boxBefore: 1, boxAfter: 0 }));
    const input = await openSession(q1);

    await user.type(input, '  кіт {Enter}');
    await screen.findByText(verdictCopy({ verdict: 'wrong', revealed: false, reason: null, transliterated: false, articleMismatch: false, umlautMissing: false }).title);

    expect(input.readOnly).toBe(false);
    expect(input.disabled).toBe(false);
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('enterkeyhint')).toBe('next');
    // what was graded (the server's clean form of the text)
    expect(input.value).toBe('кіт');
    await user.type(input, 'xyz');
    await user.keyboard('{Backspace}');
    expect(input.value).toBe('кіт');
  });

  it('Enter advances to the next question and empties the field', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q1, asking(q2), { verdict: 'almost', reason: 'typo', answer: 'сабака' }));
    const input = await openSession(q1);

    await user.type(input, 'сабака{Enter}');
    await screen.findByRole('button', { name: S.train.next });
    expect(haptic).toHaveBeenCalledWith('warning');
    // an "almost" has something to read: it waits for the user
    await user.keyboard('{Enter}');

    expect(await screen.findByText(q2.prompt)).not.toBeNull();
    expect(screen.queryByText(q1.prompt)).toBeNull();
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole('button', { name: S.train.next })).toBeNull();
    // the same field serves the next question: German now, so the helper keys are back
    expect(input.lang).toBe('de');
    expect(screen.getByRole('group', { name: S.train.umlautKeysLabel })).not.toBeNull();
    expect(api.getTraining).toHaveBeenCalledTimes(1);
  });

  it('«Далі» advances as well', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q1, asking(q2), { verdict: 'wrong', answer: 'кіт', boxBefore: 0, boxAfter: 0 }));
    const input = await openSession(q1);
    await user.type(input, 'кіт{Enter}');
    await user.click(await screen.findByRole('button', { name: S.train.next }));
    expect(await screen.findByText(q2.prompt)).not.toBeNull();
    expect(document.activeElement).toBe(input);
  });
});

describe('no auto-advance', () => {
  const plain = (): AnswerResult => answerResult(q1, asking(q2, { answered: 1, correct: 1 }));

  it('a plain correct answer waits for the user, however long', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(api.answer).mockResolvedValue(plain());
    const input = await openSession(q1);

    await user.type(input, 'собака{Enter}');
    await screen.findByRole('button', { name: S.train.next });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole('button', { name: S.train.next })).not.toBeNull();
    expect(screen.queryByText(q2.prompt)).toBeNull();

    await user.keyboard('{Enter}');
    expect(await screen.findByText(q2.prompt)).not.toBeNull();
  });

  it('a tap on the screen or another key does not advance', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(plain());
    const input = await openSession(q1);

    await user.type(input, 'собака{Enter}');
    await screen.findByRole('button', { name: S.train.next });
    await user.click(screen.getByRole('article'));
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: S.train.next })).not.toBeNull();
    expect(screen.queryByText(q2.prompt)).toBeNull();
  });
});

describe('«Мій переклад теж правильний»', () => {
  it('the panel names the added pair, «Далі» stays, and no toast covers it', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q1, asking(q2), { verdict: 'wrong', answer: 'пес' }));
    vi.mocked(api.acceptAnswer).mockResolvedValue({
      outcome: outcome(q1, { verdict: 'correct', answer: 'пес', accepted: true }),
      card: card({ foreign: q1.prompt, native: 'пес' }),
      state: asking(q2),
      replayed: false,
    });
    const input = await openSession(q1);

    await user.type(input, 'пес{Enter}');
    await user.click(await screen.findByRole('button', { name: ACCEPT_COPY.button }));

    const label = await screen.findByText(ACCEPT_COPY.addedLabel);
    const row = label.parentElement as HTMLElement;
    expect(within(row).getByText('пес')).not.toBeNull();
    expect(within(row).getByText(q1.prompt)).not.toBeNull();
    expect(screen.getByRole('button', { name: S.train.next })).not.toBeNull();
    expect(screen.queryByRole('button', { name: ACCEPT_COPY.button })).toBeNull();
    expect(screen.queryByText(/Альтернативний переклад:/)).toBeNull();
  });
});

describe('sound switch', () => {
  it('the hub shows 🔊 and switches to 🔇 and back', async () => {
    const user = userEvent.setup();
    vi.mocked(api.getTraining).mockResolvedValue(idle());
    renderApp(<TrainScreen />);

    const toggle = await screen.findByRole('button', { name: S.sound.turnOff });
    expect(toggle.textContent).toContain('🔊');
    await user.click(toggle);
    expect(screen.getByRole('button', { name: S.sound.turnOn }).textContent).toContain('🔇');
    await user.click(screen.getByRole('button', { name: S.sound.turnOn }));
    expect(screen.getByRole('button', { name: S.sound.turnOff })).not.toBeNull();
  });

  it('is not shown during a session', async () => {
    await openSession(q1);
    expect(screen.queryByRole('button', { name: S.sound.turnOff })).toBeNull();
    expect(screen.queryByRole('button', { name: S.sound.turnOn })).toBeNull();
  });
});

describe('«Не знаю» and «Завершити»', () => {
  it('[P13] «Не знаю» reveals the answer and waits for the user', async () => {
    const user = userEvent.setup();
    const result = answerResult(q1, asking(q2, { answered: 1, wrong: 1 }), { verdict: 'wrong', revealed: true, answer: null, boxBefore: 3, boxAfter: 0 });
    vi.mocked(api.reveal).mockResolvedValue(result);
    const input = await openSession(q1);

    await user.click(button(S.train.idk));

    const copy = verdictCopy(result.outcome);
    const panel = (await screen.findByText(copy.title)).parentElement as HTMLElement;
    expect(firstArg(api.reveal)).toEqual([{ questionId: q1.id }]);
    expect(api.answer).not.toHaveBeenCalled();
    expect(within(panel).getByText('собака')).not.toBeNull();
    expect(within(panel).getByText(q1.prompt)).not.toBeNull();
    expect(within(panel).getByText(levelChangeCopy(3, 0) ?? '')).not.toBeNull();
    expect(document.activeElement).toBe(input);

    await user.click(button(S.train.next));
    expect(await screen.findByText(q2.prompt)).not.toBeNull();
  });

  it('[P14] «Завершити» stops the session and shows its summary', async () => {
    const user = userEvent.setup();
    vi.mocked(api.stopTraining).mockResolvedValue({
      stopped: true,
      summary: session({ answered: 7, correct: 4, almost: 2, wrong: 1 }),
      state: idle(),
    });
    vi.mocked(api.startTraining).mockResolvedValue(asking(q2));
    await openSession(q1);

    await user.click(button(S.train.stop));

    expect(await screen.findByText(S.train.summaryTitle)).not.toBeNull();
    expect(screen.getByText(S.train.summaryLine(7))).not.toBeNull();
    const figures = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(figures).toEqual(['✅Правильно!4', '🟡Майже!2', '❌Неправильно1']);
    expect(screen.queryByLabelText(S.train.inputLabel)).toBeNull();
    expect(api.stopTraining).toHaveBeenCalledTimes(1);

    // «Почати знову» starts the next session
    await user.click(button(S.train.again));
    expect(await screen.findByText(q2.prompt)).not.toBeNull();
    expect(api.startTraining).toHaveBeenCalledTimes(1);
  });

  it('[P14] a session without answers is summed up in words; «До статистики» leads there', async () => {
    const user = userEvent.setup();
    vi.mocked(api.stopTraining).mockResolvedValue({ stopped: true, summary: session(), state: idle() });
    vi.mocked(api.getTraining).mockResolvedValue(asking(q1));
    const view = renderApp(<TrainScreen />);
    await field();

    await user.click(button(S.train.stop));
    expect(await screen.findByText(S.train.summaryEmpty)).not.toBeNull();
    expect(screen.queryByRole('listitem')).toBeNull();

    await user.click(button(S.train.toStats));
    expect(view.path()).toBe('/stats');
  });

  it('«Завершити» during the feedback ends the session too', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockResolvedValue(answerResult(q1, asking(q2), { verdict: 'wrong', answer: 'кіт' }));
    vi.mocked(api.stopTraining).mockResolvedValue({ stopped: true, summary: session({ answered: 1, wrong: 1 }), state: idle() });
    const input = await openSession(q1);
    await user.type(input, 'кіт{Enter}');
    await screen.findByRole('button', { name: S.train.next });

    await user.click(button(S.train.stop));
    expect(await screen.findByText(S.train.summaryLine(1))).not.toBeNull();
  });
});

describe('errors of answer and reveal', () => {
  it('a network error on answer: the same { questionId, answer } is sent again after 1 s and its replayed outcome is shown', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    reducedMotion(true);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const replayed = answerResult(q1, asking(q2, { answered: 1, almost: 1 }), { verdict: 'almost', reason: 'typo', answer: 'сабака' }, true);
    vi.mocked(api.answer).mockRejectedValueOnce(network()).mockResolvedValueOnce(replayed);
    const input = await openSession(q1);

    await user.type(input, 'сабака{Enter}');
    await waitFor(() => expect(api.answer).toHaveBeenCalledTimes(1));
    expect(button(S.train.check).getAttribute('aria-busy')).toBe('true');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });

    const copy = verdictCopy(replayed.outcome);
    expect(await screen.findByText(copy.title)).not.toBeNull();
    expect(screen.getByText(copy.note ?? '')).not.toBeNull();
    expect(firstArg(api.answer)).toEqual([
      { questionId: q1.id, answer: 'сабака' },
      { questionId: q1.id, answer: 'сабака' },
    ]);
    expect(screen.queryByText(S.errors.network)).toBeNull();
  });

  it('when the resend fails too: a toast, the answer stays in the field, and «Перевірити» sends the same payload again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    reducedMotion(true);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(api.answer)
      .mockRejectedValueOnce(network())
      .mockRejectedValueOnce(network())
      .mockResolvedValueOnce(answerResult(q1, asking(q2), {}, true));
    const input = await openSession(q1);

    await user.type(input, 'собака{Enter}');
    await waitFor(() => expect(api.answer).toHaveBeenCalledTimes(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(S.errors.network);
    expect(api.answer).toHaveBeenCalledTimes(2);
    expect(input.value).toBe('собака');
    expect(screen.getByText(q1.prompt)).not.toBeNull();

    await user.click(button(S.train.check));
    expect(await screen.findByRole('button', { name: S.train.next })).not.toBeNull();
    expect(firstArg(api.answer)).toEqual(Array(3).fill({ questionId: q1.id, answer: 'собака' }));
  });

  it('a network error on reveal is resent once as well', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const revealed = answerResult(q1, asking(q2), { verdict: 'wrong', revealed: true, answer: null }, true);
    vi.mocked(api.reveal).mockRejectedValueOnce(network()).mockResolvedValueOnce(revealed);
    await openSession(q1);

    await user.click(button(S.train.idk));
    await waitFor(() => expect(api.reveal).toHaveBeenCalledTimes(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(await screen.findByText(verdictCopy(revealed.outcome).title)).not.toBeNull();
    expect(firstArg(api.reveal)).toEqual([{ questionId: q1.id }, { questionId: q1.id }]);
  });

  it('stale_question: a toast says the question changed and the current one is fetched', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockRejectedValue(new ApiError(409, 'stale_question', 'The question is not the current one'));
    const input = await openSession(q1);
    vi.mocked(api.getTraining).mockResolvedValue(asking(q2));

    await user.type(input, 'собака{Enter}');

    expect((await screen.findByRole('status')).textContent).toBe(FEEDBACK_COPY.questionChanged);
    expect(await screen.findByText(q2.prompt)).not.toBeNull();
    expect(api.getTraining).toHaveBeenCalledTimes(2);
    expect(api.answer).toHaveBeenCalledTimes(1); // not a network error: no resend
    expect(input.value).toBe('');
    expect(screen.queryByRole('button', { name: S.train.next })).toBeNull();
  });

  it('no_session with details.expired: back to the idle view, with the "paused" toast', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockRejectedValue(new ApiError(409, 'no_session', 'No active session', { expired: true }));
    const input = await openSession(q1);
    vi.mocked(api.getTraining).mockResolvedValue(idle({ total: 12, due: 4, fresh: 0 }));

    await user.type(input, 'собака{Enter}');

    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(screen.getByText(queueLine({ due: 4, fresh: 0 }))).not.toBeNull();
    expect(screen.getByRole('status').textContent).toBe(FEEDBACK_COPY.sessionPaused);
    expect(screen.queryByLabelText(S.train.inputLabel)).toBeNull();
  });

  it('no_session without expiry (stopped elsewhere): the idle view, no toast', async () => {
    const user = userEvent.setup();
    vi.mocked(api.reveal).mockRejectedValue(new ApiError(409, 'no_session', 'No active session', { expired: false }));
    await openSession(q1);
    vi.mocked(api.getTraining).mockResolvedValue(idle());

    await user.click(button(S.train.idk));

    expect(await screen.findByText(S.train.idleTitle)).not.toBeNull();
    expect(screen.queryByText(FEEDBACK_COPY.sessionPaused)).toBeNull();
  });

  it('other failures are reported in a toast and the question stays', async () => {
    const user = userEvent.setup();
    vi.mocked(api.answer).mockRejectedValueOnce(new ApiError(429, 'rate_limited', 'Too many requests'));
    vi.mocked(api.stopTraining).mockRejectedValueOnce(new ApiError(500, 'internal', 'Internal error'));
    const input = await openSession(q1);

    await user.type(input, 'собака{Enter}');
    expect((await screen.findByRole('alert')).textContent).toBe(S.errors.rateLimited);
    expect(input.value).toBe('собака');

    await user.click(button(S.train.stop));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(S.errors.generic));
    expect(screen.getByText(q1.prompt)).not.toBeNull();
  });
});

describe('with the on-screen keyboard open', () => {
  beforeEach(() => {
    vi.mocked(useKeyboardOpen).mockReturnValue(true);
  });

  it('offers a "hide keyboard" button that blurs the field', async () => {
    const user = userEvent.setup();
    const input = await openSession(q1);
    expect(document.activeElement).toBe(input);

    await user.click(button(S.train.hideKeyboard));
    expect(document.activeElement).not.toBe(input);
    expect(hideTelegramKeyboard).toHaveBeenCalledTimes(1);
  });

  it('clamps the prompt and shows it in full on a tap, without taking the focus', async () => {
    const user = userEvent.setup();
    const long = question({ prompt: 'Ich habe einen sehr kleinen Hund, der den ganzen Tag im Garten spielt und abends müde ist.' });
    const input = await openSession(long);

    const expand = button(S.train.expandPrompt);
    expect(expand.textContent).toBe(long.prompt);
    await user.click(expand);
    expect(screen.queryByRole('button', { name: S.train.expandPrompt })).toBeNull();
    expect(screen.getByText(long.prompt).tagName).toBe('P');
    expect(document.activeElement).toBe(input);
  });
});

describe('without the keyboard', () => {
  it('has no "hide keyboard" button and no clamped prompt', async () => {
    await openSession(q1);
    expect(screen.queryByRole('button', { name: S.train.hideKeyboard })).toBeNull();
    expect(screen.queryByRole('button', { name: S.train.expandPrompt })).toBeNull();
    expect(button(S.train.stop)).not.toBeNull();
  });
});
