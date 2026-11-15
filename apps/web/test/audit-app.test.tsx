// Behaviours of the shell, the Words screen and the habitats that the spec states (10.3–10.8, 10.11) and that the
// other test files do not pin.
import type { CardDto } from '@words/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { ApiError, setToken, setUnauthorizedHandler } from '../src/api/client';
import * as api from '../src/api/endpoints';
import { keys } from '../src/api/queries';
import { SESSION_KEY, TELEGRAM_FLAG_KEY } from '../src/auth/storage';
import { toast } from '../src/components/Toast';
import { useKeyboardOpen } from '../src/env/viewport';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { StatsScreen } from '../src/screens/StatsScreen';
import { WordsScreen } from '../src/screens/WordsScreen';
import { S } from '../src/strings';
import { addResult, card, cardPage, idle, me, stats, user } from './helpers/fixtures';
import { renderApp } from './helpers/render';

vi.mock('../src/api/endpoints');
vi.mock('../src/env/viewport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/env/viewport')>()),
  useKeyboardOpen: vi.fn(() => false),
}));

const TOKEN = 'browser-token-0123456789abc';
const hund = card({ id: 41, foreign: 'der Hund', native: 'собака' });
const katze = card({ id: 42, foreign: 'die Katze', native: 'кішка' });
const sdkScript = (): Element | null => document.head.querySelector('script[src*="telegram.org"]');
const rowButton = (text: string): HTMLElement => within(screen.getByText(text).closest('li') as HTMLElement).getByRole('button');

function renderWords() {
  return renderApp(
    <main>
      <WordsScreen />
    </main>,
    { path: '/words' },
  );
}

function open(url: string): void {
  window.history.replaceState(null, '', url);
  render(<App />);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useKeyboardOpen).mockReturnValue(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  delete window.TelegramWebviewProxy;
  delete window.Telegram;
  document.head.querySelectorAll('script').forEach((script) => script.remove());
  toast.dismiss();
  setToken(null);
  setUnauthorizedHandler(null);
  vi.mocked(api.getConfig).mockResolvedValue({ botUsername: 'words_bot', devAuth: false });
  vi.mocked(api.getMe).mockResolvedValue(me);
  vi.mocked(api.getTraining).mockResolvedValue(idle());
  vi.mocked(api.listCards).mockResolvedValue(cardPage([katze, hund]));
  vi.mocked(api.getLastAdd).mockResolvedValue({ lastAdd: null });
  vi.mocked(api.getStats).mockResolvedValue(stats());
  vi.mocked(api.getCard).mockImplementation(async (id) => ({ card: id === 42 ? katze : hund }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

describe('the Telegram script (10.4, D17)', () => {
  it('is never injected in a plain browser — neither on the Landing nor in the signed-in app', async () => {
    open('/');
    expect(await screen.findByRole('link', { name: S.landing.openBot })).not.toBeNull();
    expect(sdkScript()).toBeNull();
    cleanup();

    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
    open('/settings');
    expect(await screen.findByRole('navigation')).not.toBeNull();
    expect(sdkScript()).toBeNull();
    expect(window.sessionStorage.getItem(TELEGRAM_FLAG_KEY)).toBeNull();
  });

  it('is injected once when the page was launched by Telegram, and the URL keeps its fragment until then', async () => {
    vi.mocked(api.authTelegram).mockResolvedValue({ token: TOKEN, expiresAt: 1_800_000_000_000, user, settings: { mode: 'random' } });
    open('/#tgWebAppData=query_id%3DAAE%26hash%3D00&tgWebAppVersion=9.1');

    await waitFor(() => expect(sdkScript()).not.toBeNull());
    expect(document.head.querySelectorAll('script[src*="telegram.org"]')).toHaveLength(1);
    // Telegram's launch parameters are still in the address while its script loads
    expect(window.location.hash).toContain('tgWebAppData=');
    expect(api.authTelegram).not.toHaveBeenCalled();

    act(() => {
      sdkScript()?.dispatchEvent(new Event('error'));
    });
    expect(await screen.findByRole('navigation')).not.toBeNull();
    expect(vi.mocked(api.authTelegram).mock.calls[0]?.[0].initData).toBe('query_id=AAE&hash=00');
  });
});

describe('the shell (10.3, 10.4)', () => {
  beforeEach(() => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: TOKEN }));
  });

  it('renders the tab bar unless the keyboard is open', async () => {
    vi.mocked(useKeyboardOpen).mockReturnValue(true);
    open('/stats');
    expect(await screen.findByRole('heading', { name: S.stats.title })).not.toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('main')).not.toBeNull();
  });

  it('has one <main> and one <nav>, and every screen has a level-1 heading', async () => {
    const pointer = userEvent.setup();
    open('/');
    const nav = await screen.findByRole('navigation');
    for (const [tab, title] of [
      [S.tabs.words, S.words.title],
      [S.tabs.stats, S.stats.title],
      [S.tabs.settings, S.settings.title],
      [S.tabs.train, S.tabs.train],
    ] as const) {
      await pointer.click(within(nav).getByRole('link', { name: tab }));
      expect(await screen.findByRole('heading', { level: 1, name: title })).not.toBeNull();
      expect(screen.getAllByRole('main')).toHaveLength(1);
      expect(screen.getAllByRole('navigation')).toHaveLength(1);
    }
  });
});

describe('the card sheet and the list (10.5)', () => {
  const openCard = async (target: CardDto) => {
    const pointer = userEvent.setup();
    await pointer.click(rowButton(target.foreign));
    return { pointer, dialog: screen.getByRole('dialog', { name: S.card.title }) };
  };

  it('opens with the card as the list has it now, not with an older copy of an earlier visit', async () => {
    const view = renderWords();
    await screen.findByText(katze.foreign);

    // first visit: the sheet asks the server and gets the card as it is
    const first = await openCard(katze);
    await waitFor(() => expect(api.getCard).toHaveBeenCalledTimes(1));
    await first.pointer.click(within(first.dialog).getByRole('button', { name: S.common.close }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // the card changes elsewhere (the bot, another tab) and the list has caught up
    const renamed = { ...katze, native: 'кицька', progress: { ...katze.progress, foreign_to_native: { box: 3, seen: 4, dueAt: 1 } } };
    vi.mocked(api.listCards).mockResolvedValue(cardPage([renamed, hund]));
    await act(async () => {
      await view.client.refetchQueries({ queryKey: keys.cards });
    });
    expect(await screen.findByText('кицька')).not.toBeNull();

    // second visit while the refresh of the card is still on its way (or fails): the row's data is shown
    vi.mocked(api.getCard).mockReturnValue(new Promise(() => undefined));
    const second = await openCard(renamed);
    expect((within(second.dialog).getByLabelText(S.card.nativeLabel) as HTMLInputElement).value).toBe('кицька');
    expect(within(second.dialog).getByText(S.card.level(3))).not.toBeNull();
  });

  it('a card whose refresh fails keeps showing the row\u{2019}s data, quietly', async () => {
    vi.mocked(api.getCard).mockRejectedValue(new ApiError(500, 'internal', 'Internal error'));
    renderWords();
    await screen.findByText(katze.foreign);
    const { dialog } = await openCard(katze);

    await waitFor(() => expect(api.getCard).toHaveBeenCalled());
    expect((within(dialog).getByLabelText(S.card.foreignLabel) as HTMLInputElement).value).toBe('die Katze');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a refresh of the list that fails keeps the rows and says so in a toast (10.8)', async () => {
    const view = renderWords();
    await screen.findByText(katze.foreign);

    vi.mocked(api.listCards).mockRejectedValue(new ApiError(500, 'internal', 'Internal error'));
    await act(async () => {
      await view.client.refetchQueries({ queryKey: keys.cards });
    });

    expect((await screen.findByRole('alert')).textContent).toBe(S.errors.loadFailed);
    expect(screen.getByText(katze.foreign)).not.toBeNull();
    expect(screen.getByText(hund.foreign)).not.toBeNull();
  });

  it('rows, the fields of the sheet and the add form carry the language of their side (10.11)', async () => {
    renderWords();
    await screen.findByText(katze.foreign);
    expect(screen.getByText(katze.foreign).lang).toBe('de');
    expect(screen.getByText(katze.native).lang).toBe('uk');

    const pointer = userEvent.setup();
    await pointer.click(screen.getByRole('button', { name: S.words.add }));
    const dialog = screen.getByRole('dialog', { name: S.add.title });
    expect(within(dialog).getByLabelText(S.add.foreignLabel('de')).lang).toBe('de');
    expect(within(dialog).getByLabelText(S.add.nativeLabel('uk')).lang).toBe('uk');
  });

  it('a card added on this screen is in the list at once: the add invalidates the list, the banner, the stats and the trainer', async () => {
    const view = renderWords();
    await screen.findByText(katze.foreign);
    view.client.setQueryData(keys.stats, stats());
    view.client.setQueryData(keys.training, idle());
    const apfel = card({ id: 50, foreign: 'der Apfel', native: 'яблуко' });
    vi.mocked(api.addCards).mockResolvedValue(addResult({ added: [apfel], batchId: 7, undoableUntil: Date.now() + 900_000 }));
    vi.mocked(api.listCards).mockResolvedValue(cardPage([apfel, katze, hund]));

    const pointer = userEvent.setup();
    await pointer.click(screen.getByRole('button', { name: S.words.add }));
    const dialog = screen.getByRole('dialog', { name: S.add.title });
    await pointer.type(within(dialog).getByLabelText(S.add.foreignLabel('de')), 'der Apfel{Enter}яблуко{Enter}');

    await waitFor(() => expect(within(screen.getByRole('main')).getByText('der Apfel')).not.toBeNull());
    expect(view.client.getQueryState(keys.stats)?.isInvalidated).toBe(true);
    expect(view.client.getQueryState(keys.training)?.isInvalidated).toBe(true);
    await waitFor(() => expect(api.getLastAdd).toHaveBeenCalledTimes(2));
  });
});

describe('errors every screen words the same way (10.8)', () => {
  it('Statistics: a first load without connection says «Немає зв\u{2019}язку…» and offers the retry', async () => {
    vi.mocked(api.getStats).mockRejectedValue(new ApiError(0, 'network', 'Network request failed'));
    renderApp(<StatsScreen />, { path: '/stats' });
    expect(await screen.findByText(S.errors.network)).not.toBeNull();
    expect(screen.getByRole('button', { name: S.common.retry })).not.toBeNull();
  });

  it('Settings: a rate-limited mode change says «Забагато запитів…»', async () => {
    vi.mocked(api.updateSettings).mockRejectedValue(new ApiError(429, 'rate_limited', 'Too many requests'));
    renderApp(<SettingsScreen />, { path: '/settings' });
    const pointer = userEvent.setup();
    await pointer.click(screen.getAllByRole('radio')[1] as HTMLElement);
    expect((await screen.findByRole('alert')).textContent).toBe(S.errors.rateLimited);
  });
});

describe('helper keys under «Слово» and the keyboard together (10.5)', () => {
  it('add form: a helper-key letter deleted with the keyboard is not sent', async () => {
    vi.mocked(api.addCards).mockResolvedValue(addResult({ added: [card({ id: 50, foreign: 'Strasse', native: 'вулиця' })], batchId: 7, undoableUntil: Date.now() + 900_000 }));
    renderWords();
    await screen.findByText(katze.foreign);
    const pointer = userEvent.setup();
    await pointer.click(screen.getByRole('button', { name: S.words.add }));
    const dialog = screen.getByRole('dialog', { name: S.add.title });
    const foreign = within(dialog).getByLabelText(S.add.foreignLabel('de')) as HTMLInputElement;

    await pointer.type(foreign, 'Strasse');
    await pointer.click(within(dialog).getByRole('button', { name: S.train.insertLetter('ß') }));
    expect(foreign.value).toBe('Strasseß');
    fireEvent.input(foreign, { target: { value: 'Strasse' } }); // Backspace on the on-screen keyboard
    await pointer.type(within(dialog).getByLabelText(S.add.nativeLabel('uk')), 'вулиця{Enter}');

    await waitFor(() => expect(api.addCards).toHaveBeenCalledTimes(1));
    expect(vi.mocked(api.addCards).mock.calls[0]?.[0]).toEqual({ foreign: 'Strasse', native: 'вулиця' });
  });

  it('card sheet: a helper-key letter deleted with the keyboard leaves the card unchanged', async () => {
    renderWords();
    await screen.findByText(katze.foreign);
    const pointer = userEvent.setup();
    await pointer.click(rowButton(katze.foreign));
    const dialog = screen.getByRole('dialog', { name: S.card.title });
    const foreign = within(dialog).getByLabelText(S.card.foreignLabel) as HTMLInputElement;
    const save = within(dialog).getByRole('button', { name: S.common.save }) as HTMLButtonElement;

    await pointer.click(foreign);
    await pointer.click(within(dialog).getByRole('button', { name: S.train.insertLetter('ä') }));
    expect(foreign.value).toBe('die Katzeä');
    expect(save.disabled).toBe(false);
    fireEvent.input(foreign, { target: { value: 'die Katze' } });
    // nothing has changed: nothing to save, and closing does not ask
    expect(save.disabled).toBe(true);
    await pointer.click(within(dialog).getByRole('button', { name: S.common.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.updateCard).not.toHaveBeenCalled();
  });
});

describe('editing a card: every refusal of the server (10.5, 6.4)', () => {
  const SIDES = ['foreign', 'native'] as const;
  const REASONS = ['empty_side', 'too_long', 'multiple_separators'] as const;
  const matrix = SIDES.flatMap((side) => REASONS.map((reason) => [side, reason] as const));

  const openKatze = async () => {
    renderWords();
    await screen.findByText(katze.foreign);
    const pointer = userEvent.setup();
    await pointer.click(rowButton(katze.foreign));
    return { pointer, dialog: screen.getByRole('dialog', { name: S.card.title }) };
  };

  it.each(matrix)('%s refused with %s: the wording of S.card.fieldError under that field, the sheet stays open', async (side, reason) => {
    vi.mocked(api.updateCard).mockRejectedValue(new ApiError(400, 'validation', `${side}: ${reason}`, { field: side, reason }));
    const { pointer, dialog } = await openKatze();
    const label = side === 'foreign' ? S.card.foreignLabel : S.card.nativeLabel;
    const input = within(dialog).getByLabelText(label) as HTMLInputElement;

    await pointer.type(input, '!{Enter}');

    const alert = await within(dialog).findByRole('alert');
    expect(alert.textContent).toBe(S.card.fieldError[reason]);
    expect(input.getAttribute('aria-describedby')).toBe(alert.id);
    expect(vi.mocked(api.updateCard).mock.calls[0]).toEqual([42, { [side]: `${side === 'foreign' ? katze.foreign : katze.native}!` }]);
    expect(screen.getByRole('dialog', { name: S.card.title })).not.toBeNull();
  });

  it('a refusal the client has no wording for is a generic toast, not a broken field', async () => {
    vi.mocked(api.updateCard).mockRejectedValue(new ApiError(400, 'validation', 'x', { field: 'foreign', reason: 'toString' }));
    const { pointer, dialog } = await openKatze();
    await pointer.type(within(dialog).getByLabelText(S.card.foreignLabel), '!{Enter}');

    expect((await screen.findByRole('alert')).textContent).toBe(S.errors.generic);
    expect(within(dialog).getByLabelText(S.card.foreignLabel).getAttribute('aria-invalid')).toBeNull();
  });

  it('deleting a card that is already gone says so, closes the sheet and refreshes the list', async () => {
    vi.mocked(api.deleteCard).mockRejectedValue(new ApiError(404, 'not_found', 'Card not found'));
    const { pointer, dialog } = await openKatze();
    await waitFor(() => expect(api.listCards).toHaveBeenCalledTimes(1));

    await pointer.click(within(dialog).getByRole('button', { name: S.common.remove }));
    await pointer.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: S.common.remove }));

    expect(await screen.findByText(S.card.gone)).not.toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(vi.mocked(api.listCards).mock.calls.length).toBeGreaterThan(1));
  });
});
