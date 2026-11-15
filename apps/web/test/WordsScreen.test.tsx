import {
  ADD_ERROR_COPY,
  ADD_REPORT_COPY,
  MAX_BULK_TEXT_LENGTH,
  MAX_SEARCH_QUERY_LENGTH,
  REPORT_ADDED_MAX,
  REPORT_DUPLICATES_MAX,
  REPORT_PROBLEMS_MAX,
  STAGE_COPY,
  directionLabel,
  type AddCardsResult,
  type CardDto,
} from '@words/core';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api/client';
import * as api from '../src/api/endpoints';
import { SEARCH_DEBOUNCE_MS } from '../src/components/words/SearchField';
import { WordsScreen } from '../src/screens/WordsScreen';
import { S } from '../src/strings';
import { addResult, card, cardPage, lastAdd, me } from './helpers/fixtures';
import { renderApp } from './helpers/render';

vi.mock('../src/api/endpoints');

const hund = card({ id: 41, foreign: 'der Hund', native: 'собака', stage: 'new' });
const katze = card({
  id: 42,
  foreign: 'die Katze',
  native: 'кішка',
  stage: 'learning',
  progress: { foreign_to_native: { box: 2, seen: 3, dueAt: 1_700_000_500_000 }, native_to_foreign: null },
});
const haus = card({
  id: 43,
  foreign: 'das Haus',
  native: 'дім',
  stage: 'learned',
  progress: { foreign_to_native: { box: 5, seen: 9, dueAt: 1_700_000_500_000 }, native_to_foreign: { box: 4, seen: 7, dueAt: 1_700_000_500_000 } },
});
const CARDS = [haus, katze, hund]; // newest first, as the server orders them

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const firstArgs = (mock: unknown): unknown[] => vi.mocked(mock as (...args: unknown[]) => unknown).mock.calls.map((call) => call[0]);
const rows = (): HTMLElement[] => within(screen.getByRole('main')).queryAllByRole('listitem');
const rowOf = (text: string): HTMLElement => screen.getByText(text).closest('li') as HTMLElement;
/** An element whose whole text is `text` — for copy that `keepDashes` splits into several nodes. */
const withText = (text: string) => (_: string, element: Element | null): boolean => element?.textContent === text;

function renderWords(path = '/words') {
  return renderApp(
    <main>
      <WordsScreen />
    </main>,
    { path },
  );
}

async function openAddSheet(tab?: string): Promise<{ user: ReturnType<typeof userEvent.setup>; dialog: HTMLElement }> {
  const user = userEvent.setup();
  renderWords();
  await screen.findByText(haus.foreign);
  await user.click(screen.getByRole('button', { name: S.words.add }));
  const dialog = screen.getByRole('dialog', { name: S.add.title });
  if (tab !== undefined) await user.click(within(dialog).getByRole('tab', { name: tab }));
  return { user, dialog };
}

async function openCard(target: CardDto): Promise<{ user: ReturnType<typeof userEvent.setup>; dialog: HTMLElement }> {
  const user = userEvent.setup();
  renderWords();
  await screen.findByText(target.foreign);
  await user.click(within(rowOf(target.foreign)).getByRole('button'));
  return { user, dialog: screen.getByRole('dialog', { name: S.card.title }) };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.getMe).mockResolvedValue(me);
  vi.mocked(api.listCards).mockResolvedValue(cardPage(CARDS));
  vi.mocked(api.getLastAdd).mockResolvedValue({ lastAdd: null });
  vi.mocked(api.getCard).mockImplementation(async (id) => ({ card: CARDS.find((item) => item.id === id) ?? hund }));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the list', () => {
  it('[P5] shows the cards as the server ordered them, each with a stage mark that has a text alternative, and the legend', async () => {
    renderWords();

    await screen.findByText(haus.foreign);
    expect(firstArgs(api.listCards)).toEqual([{ query: '', offset: 0, limit: 30 }]);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(S.words.title);
    expect(screen.getByText(S.words.count(3))).not.toBeNull();

    expect(rows().map((row) => within(row).getByRole('button').textContent)).toEqual([
      `${STAGE_COPY.learned.one}das Hausдім`,
      `${STAGE_COPY.learning.one}die Katzeкішка`,
      `${STAGE_COPY.new.one}der Hundсобака`,
    ]);
    for (const item of CARDS) {
      const row = rowOf(item.foreign);
      // the shape of the mark is the stage; its name is there as (visually hidden) text
      expect(row.querySelector('[data-stage]')?.getAttribute('data-stage')).toBe(item.stage);
      expect(row.querySelector('[data-stage]')?.getAttribute('aria-hidden')).toBe('true');
      expect(within(row).getByText(STAGE_COPY[item.stage].one).className).toBe('vh');
      expect(within(row).getByText(item.foreign).lang).toBe('de');
      expect(within(row).getByText(item.native).lang).toBe('uk');
    }

    const legend = screen.getByText(S.words.legendLabel).parentElement as HTMLElement;
    expect(legend.textContent).toBe(`${S.words.legendLabel}${STAGE_COPY.new.one}${STAGE_COPY.learning.one}${STAGE_COPY.learned.one}`);
    expect([...legend.querySelectorAll('[data-stage]')].map((mark) => mark.getAttribute('data-stage'))).toEqual(['new', 'learning', 'learned']);
    expect(legend.querySelector('.vh')).toBeNull(); // the names are visible here

    expect(screen.getByText(S.words.shown(3, 3))).not.toBeNull();
    expect(screen.queryByRole('button', { name: S.common.more })).toBeNull();
  });

  it('[P5] «Показати ще» asks for the next page with offset = items loaded and drops a card it already has', async () => {
    const user = userEvent.setup();
    const first = Array.from({ length: 30 }, (_, index) => card({ id: 130 - index, foreign: `Wort ${130 - index}`, native: `слово ${130 - index}` }));
    // a card was added meanwhile: the offsets have shifted by one, so the last card of page one comes again
    const second = [first[29] as CardDto, card({ id: 100, foreign: 'Wort 100', native: 'слово 100' }), card({ id: 99, foreign: 'Wort 99', native: 'слово 99' })];
    vi.mocked(api.listCards).mockImplementation(async (params = {}) =>
      (params.offset ?? 0) === 0 ? cardPage(first, { total: 32 }) : cardPage(second, { total: 33, offset: params.offset ?? 0 }),
    );
    renderWords();

    expect(await screen.findByText(S.words.shown(30, 32))).not.toBeNull();
    expect(rows()).toHaveLength(30);

    await user.click(screen.getByRole('button', { name: S.common.more }));

    expect(await screen.findByText(S.words.shown(32, 33))).not.toBeNull();
    expect(firstArgs(api.listCards)).toEqual([
      { query: '', offset: 0, limit: 30 },
      { query: '', offset: 30, limit: 30 },
    ]);
    expect(rows()).toHaveLength(32);
    expect(screen.getAllByText('Wort 101')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: S.common.more })).toBeNull();
  });

  it('[P6] the search field waits for a pause in typing, then asks the server with `query`', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(api.listCards).mockImplementation(async (params = {}) => (params.query ? cardPage([katze], { query: params.query }) : cardPage(CARDS)));
    renderWords();
    await screen.findByText(haus.foreign);
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    });

    const field = within(screen.getByRole('search')).getByRole('textbox', { name: S.words.searchPlaceholder }) as HTMLInputElement;
    expect(field.placeholder).toBe(S.words.searchPlaceholder);
    expect(field.maxLength).toBe(MAX_SEARCH_QUERY_LENGTH);
    expect(screen.queryByRole('button', { name: S.words.searchClear })).toBeNull();

    await user.type(field, ' katz');
    expect(firstArgs(api.listCards)).toEqual([{ query: '', offset: 0, limit: 30 }]); // not one request per letter
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    });

    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(firstArgs(api.listCards)).toEqual([
      { query: '', offset: 0, limit: 30 },
      { query: 'katz', offset: 0, limit: 30 },
    ]);
    expect(screen.getByText(S.words.count(1))).not.toBeNull();
    expect(screen.getByText(S.words.shown(1, 1))).not.toBeNull();

    // the clear button empties the field and brings the whole list back at once
    await user.click(screen.getByRole('button', { name: S.words.searchClear }));
    expect(field.value).toBe('');
    expect(document.activeElement).toBe(field);
    await waitFor(() => expect(rows()).toHaveLength(3));
  });

  it('[P6] a search without hits says so, with the query', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(api.listCards).mockImplementation(async (params = {}) => (params.query ? cardPage([], { query: params.query }) : cardPage(CARDS)));
    renderWords();
    await screen.findByText(haus.foreign);

    await user.type(screen.getByRole('textbox', { name: S.words.searchPlaceholder }), 'zzz{Enter}'); // Enter does not wait
    expect(await screen.findByText(S.words.nothingFound('zzz'))).not.toBeNull();
    expect(rows()).toHaveLength(0);
    expect(screen.queryByText(S.words.emptyTitle)).toBeNull();
    expect(screen.queryByText(S.words.legendLabel)).toBeNull();
  });

  it('without cards: the empty state, whose button opens the add sheet', async () => {
    const user = userEvent.setup();
    vi.mocked(api.listCards).mockResolvedValue(cardPage([]));
    renderWords();

    const title = await screen.findByRole('heading', { name: S.words.emptyTitle });
    expect(title.nextElementSibling?.textContent).toBe(S.words.emptyBody);
    expect(screen.getByText(S.words.count(0))).not.toBeNull();
    expect(rows()).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: S.words.emptyAction }));
    expect(screen.getByRole('dialog', { name: S.add.title })).not.toBeNull();
  });

  it('shows a skeleton while loading, and an error with a retry when the first load fails', async () => {
    const user = userEvent.setup();
    vi.mocked(api.listCards).mockRejectedValueOnce(new ApiError(500, 'internal', 'Internal error')).mockResolvedValue(cardPage(CARDS));
    renderWords();

    expect(screen.getByRole('status').textContent).toContain(S.common.loading);
    expect(await screen.findByText(S.errors.loadFailed)).not.toBeNull();

    await user.click(screen.getByRole('button', { name: S.common.retry }));
    expect(await screen.findByText(haus.foreign)).not.toBeNull();
  });

  it('the list and the latest add are asked again every time the screen opens — a card added in the bot is there at once', async () => {
    function Tab() {
      const [shown, setShown] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setShown(!shown)}>
            tab
          </button>
          {shown && <WordsScreen />}
        </>
      );
    }
    const user = userEvent.setup();
    renderApp(<Tab />, { path: '/words' });
    await screen.findByText(haus.foreign);
    expect(screen.queryByText(S.words.undoBanner(1))).toBeNull();

    await user.click(screen.getByRole('button', { name: 'tab' })); // to another tab …
    const baum = card({ id: 44, foreign: 'der Baum', native: 'дерево' }); // … a card sent to the bot …
    vi.mocked(api.listCards).mockResolvedValue(cardPage([baum, ...CARDS]));
    vi.mocked(api.getLastAdd).mockResolvedValue({ lastAdd: lastAdd({ batchId: 21, count: 1 }) });
    await user.click(screen.getByRole('button', { name: 'tab' })); // … and back, within seconds

    expect(await screen.findByText('der Baum')).not.toBeNull();
    expect(await screen.findByText(S.words.undoBanner(1))).not.toBeNull();
    expect(api.listCards).toHaveBeenCalledTimes(2);
    expect(api.getLastAdd).toHaveBeenCalledTimes(2);
  });

  it('`/words?add=1` opens the add sheet and takes the instruction out of the address', async () => {
    const view = renderWords('/words?add=1');
    expect(await screen.findByRole('dialog', { name: S.add.title })).not.toBeNull();
    await waitFor(() => expect(view.path()).toBe('/words'));
  });
});

describe('adding one card', () => {
  const apfel = card({ id: 50, foreign: 'der Apfel', native: 'яблуко' });

  it('[P1] the form sends the two fields; then a toast names the card as stored, the fields are empty and the first one has the focus', async () => {
    vi.mocked(api.addCards).mockResolvedValue(addResult({ added: [apfel], batchId: 12, undoableUntil: Date.now() + 900_000 }));
    const { user, dialog } = await openAddSheet();
    const foreign = within(dialog).getByLabelText(S.add.foreignLabel('de')) as HTMLInputElement;
    const native = within(dialog).getByLabelText(S.add.nativeLabel('uk')) as HTMLInputElement;
    expect(within(dialog).getByRole('tab', { name: S.add.tabOne }).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(foreign);
    expect((within(dialog).getByRole('button', { name: S.add.submitOne }) as HTMLButtonElement).disabled).toBe(true);

    // typed the other way round on purpose: the server puts the sides right, and the toast shows what it stored
    await user.type(foreign, 'яблуко{Enter}');
    expect(document.activeElement).toBe(native); // Enter in the first field moves on
    expect(api.addCards).not.toHaveBeenCalled();
    await user.type(native, 'der Apfel{Enter}'); // Enter in the second one sends

    expect(await screen.findByText(S.add.addedOne('der Apfel', 'яблуко'))).not.toBeNull();
    expect(firstArgs(api.addCards)).toEqual([{ foreign: 'яблуко', native: 'der Apfel' }]);
    expect(foreign.value).toBe('');
    expect(native.value).toBe('');
    expect(document.activeElement).toBe(foreign);
    expect(screen.getByRole('dialog', { name: S.add.title })).not.toBeNull(); // open for the next word
    // the list behind the sheet is asked again
    await waitFor(() => expect(api.listCards).toHaveBeenCalledTimes(2));
  });

  it('[P4] the toast of a single add carries «Скасувати», which undoes exactly that batch', async () => {
    vi.mocked(api.addCards).mockResolvedValue(addResult({ added: [apfel], batchId: 12, undoableUntil: Date.now() + 900_000 }));
    vi.mocked(api.undoAdd).mockResolvedValue({ removed: 1 });
    const { user, dialog } = await openAddSheet();
    const foreign = within(dialog).getByLabelText(S.add.foreignLabel('de')) as HTMLInputElement;

    await user.type(foreign, 'der Apfel');
    await user.type(within(dialog).getByLabelText(S.add.nativeLabel('uk')), 'яблуко');
    await user.click(within(dialog).getByRole('button', { name: S.add.submitOne }));

    const toast = (await screen.findByText(S.add.addedOne('der Apfel', 'яблуко'))).parentElement as HTMLElement;
    expect(toast.getAttribute('role')).toBe('status');
    // while a sheet is open the toast keeps clear of it
    expect(toast.parentElement?.getAttribute('data-lifted')).toBe('true');

    await user.click(within(toast).getByRole('button', { name: S.words.undo }));

    expect(await screen.findByText(S.words.undone(1))).not.toBeNull();
    expect(firstArgs(api.undoAdd)).toEqual([{ batchId: 12 }]);
    expect(document.activeElement).toBe(foreign); // pressing the toast did not take the keyboard away
  });

  it('[P4] the toast outlives the sheet: its «Скасувати» still undoes the batch after the sheet was closed', async () => {
    vi.mocked(api.addCards).mockResolvedValue(addResult({ added: [apfel], batchId: 12, undoableUntil: Date.now() + 900_000 }));
    vi.mocked(api.undoAdd).mockResolvedValue({ removed: 1 });
    const { user, dialog } = await openAddSheet();
    await user.type(within(dialog).getByLabelText(S.add.foreignLabel('de')), 'der Apfel{Enter}яблуко{Enter}');
    const toast = (await screen.findByText(S.add.addedOne('der Apfel', 'яблуко'))).parentElement as HTMLElement;

    await user.click(within(dialog).getByRole('button', { name: S.common.close })); // nothing typed: closes at once
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(toast.parentElement?.getAttribute('data-lifted')).toBeNull(); // back at the bottom

    await user.click(within(toast).getByRole('button', { name: S.words.undo }));
    expect(await screen.findByText(S.words.undone(1))).not.toBeNull();
    expect(firstArgs(api.undoAdd)).toEqual([{ batchId: 12 }]);
    await waitFor(() => expect(api.listCards).toHaveBeenCalledTimes(3)); // after the add, and after its undo
  });

  it('[P3] a duplicate is said inline, and the typed text stays', async () => {
    vi.mocked(api.addCards).mockResolvedValue(addResult({ duplicates: [{ line: 1, raw: 'der Hund --- собака', existing: hund }] }));
    const { user, dialog } = await openAddSheet();
    const foreign = within(dialog).getByLabelText(S.add.foreignLabel('de')) as HTMLInputElement;

    await user.type(foreign, 'der Hund');
    await user.type(within(dialog).getByLabelText(S.add.nativeLabel('uk')), 'собака{Enter}');

    expect((await within(dialog).findByRole('alert')).textContent).toBe(S.add.duplicateOne);
    expect(foreign.value).toBe('der Hund');
    expect(screen.queryByText(S.add.addedOne('der Hund', 'собака'))).toBeNull();

    await user.type(foreign, 'e'); // editing takes the note away
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  it.each(['empty_side', 'multiple_separators', 'too_long', 'card_limit'] as const)(
    '[P3] a pair the server does not accept (%s) is explained inline in the shared wording',
    async (error) => {
      vi.mocked(api.addCards).mockResolvedValue(addResult({ errors: [{ line: 1, raw: 'x --- ', error }] }));
      const { user, dialog } = await openAddSheet();

      await user.type(within(dialog).getByLabelText(S.add.foreignLabel('de')), 'x{Enter}{Enter}');

      expect((await within(dialog).findByRole('alert')).textContent).toBe(capitalize(ADD_ERROR_COPY[error]));
      expect(firstArgs(api.addCards)).toEqual([{ foreign: 'x', native: '' }]);
    },
  );

  it('[P21] the helper keys stand under «Слово» while it is being typed in, and insert at the caret', async () => {
    const { user, dialog } = await openAddSheet();
    const foreign = within(dialog).getByLabelText(S.add.foreignLabel('de')) as HTMLInputElement;

    await user.type(foreign, 'schn');
    foreign.setSelectionRange(3, 3);
    await user.click(within(within(dialog).getByRole('group', { name: S.train.umlautKeysLabel })).getByRole('button', { name: S.train.insertLetter('ö') }));
    expect(foreign.value).toBe('schön');
    expect(document.activeElement).toBe(foreign);

    await user.click(within(dialog).getByLabelText(S.add.nativeLabel('uk')));
    expect(within(dialog).queryByRole('group', { name: S.train.umlautKeysLabel })).toBeNull();
    await user.click(foreign);
    expect(within(dialog).getByRole('group', { name: S.train.umlautKeysLabel })).not.toBeNull();
  });

  it('a failed request is reported in a toast and nothing is lost', async () => {
    vi.mocked(api.addCards).mockRejectedValue(new ApiError(0, 'network', 'Network request failed'));
    const { user, dialog } = await openAddSheet();
    const foreign = within(dialog).getByLabelText(S.add.foreignLabel('de')) as HTMLInputElement;

    await user.type(foreign, 'der Apfel{Enter}яблуко{Enter}');
    expect((await screen.findByText(S.errors.network)).parentElement?.getAttribute('role')).toBe('alert');
    expect(foreign.value).toBe('der Apfel');
    expect(api.addCards).toHaveBeenCalledTimes(1); // a mutation is never repeated by itself
  });

  it('closing the sheet with typed text asks first — and closes at once when there is none', async () => {
    const { user, dialog } = await openAddSheet();
    const foreign = within(dialog).getByLabelText(S.add.foreignLabel('de')) as HTMLInputElement;
    await user.type(foreign, 'der');

    await user.click(within(dialog).getByRole('button', { name: S.common.close }));
    const question = screen.getByRole('alertdialog', { name: S.common.discardTitle });
    expect(within(question).getByText(S.common.discardBody)).not.toBeNull();
    await user.click(within(question).getByRole('button', { name: S.common.keepEditing }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(foreign.value).toBe('der');

    await user.keyboard('{Escape}');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: S.common.discard }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // opened again: empty, and closing it asks nothing
    await user.click(screen.getByRole('button', { name: S.words.add }));
    const again = screen.getByRole('dialog', { name: S.add.title });
    expect((within(again).getByLabelText(S.add.foreignLabel('de')) as HTMLInputElement).value).toBe('');
    await user.click(within(again).getByRole('button', { name: S.common.close }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('adding a list', () => {
  const TEXT = 'der Apfel --- яблуко\nKatze\nder Hund --- собака\na --- b --- c';
  const mixed = (): AddCardsResult =>
    addResult({
      added: [card({ id: 50, foreign: 'der Apfel', native: 'яблуко' })],
      duplicates: [{ line: 3, raw: 'der Hund --- собака', existing: hund }],
      errors: [
        { line: 2, raw: 'Katze', error: 'no_separator' },
        { line: 4, raw: 'a --- b --- c', error: 'multiple_separators' },
      ],
      batchId: 13,
      undoableUntil: Date.now() + 900_000,
    });

  async function sendList(result: AddCardsResult, text = TEXT) {
    vi.mocked(api.addCards).mockResolvedValue(result);
    const opened = await openAddSheet(S.add.tabBulk);
    const area = within(opened.dialog).getByLabelText(S.add.bulkLabel) as HTMLTextAreaElement;
    await opened.user.click(area);
    await opened.user.paste(text);
    await opened.user.click(within(opened.dialog).getByRole('button', { name: S.add.submitBulk }));
    return { ...opened, area };
  }

  it('[P2] the list tab sends the whole text in one request, in the line format of the bot', async () => {
    vi.mocked(api.addCards).mockResolvedValue(mixed());
    const { user, dialog } = await openAddSheet(S.add.tabBulk);
    const area = within(dialog).getByLabelText(S.add.bulkLabel) as HTMLTextAreaElement;
    const submit = within(dialog).getByRole('button', { name: S.add.submitBulk }) as HTMLButtonElement;

    expect(within(dialog).getByRole('tab', { name: S.add.tabBulk }).getAttribute('aria-selected')).toBe('true');
    expect(area.tagName).toBe('TEXTAREA');
    expect(area.rows).toBe(8);
    expect(area.maxLength).toBe(MAX_BULK_TEXT_LENGTH);
    expect(area.placeholder).toBe(S.add.bulkPlaceholder);
    expect(document.getElementById(area.getAttribute('aria-describedby') ?? '')?.textContent).toBe(S.add.bulkHint);
    expect(submit.disabled).toBe(true);
    expect(within(dialog).queryByRole('button', { name: S.common.done })).toBeNull();

    await user.click(area);
    await user.paste(TEXT);
    await user.click(submit);

    await within(dialog).findByText(ADD_REPORT_COPY.added(1));
    expect(firstArgs(api.addCards)).toEqual([{ text: TEXT }]);
  });

  it('[P3] the result panel lists what was added, what is already there and what was not understood — and leaves those lines in the field', async () => {
    const { dialog, area } = await sendList(mixed());

    await within(dialog).findByText(ADD_REPORT_COPY.added(1));
    expect(within(dialog).getByText(ADD_REPORT_COPY.duplicates(1))).not.toBeNull();
    expect(within(dialog).getByText(ADD_REPORT_COPY.problems(2))).not.toBeNull();
    expect(within(dialog).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'der Apfel \u{2014} яблуко',
      '\u{AB}der Hund --- собака\u{BB}',
      `${ADD_REPORT_COPY.lineLabel(2)}: \u{AB}Katze\u{BB} \u{2014} ${ADD_ERROR_COPY.no_separator}`,
      `${ADD_REPORT_COPY.lineLabel(4)}: \u{AB}a --- b --- c\u{BB} \u{2014} ${ADD_ERROR_COPY.multiple_separators}`,
    ]);
    // a line without a separator: the four-hyphen tip of the bot's report
    expect(within(dialog).getByText(withText(ADD_REPORT_COPY.separatorTip))).not.toBeNull();
    expect(within(dialog).queryByText(ADD_REPORT_COPY.nothingAdded)).toBeNull();

    // all problem lines, one per line, stay in the field to be corrected
    expect(area.value).toBe('Katze\na --- b --- c');
    expect(document.getElementById(area.getAttribute('aria-describedby') ?? '')?.textContent).toBe(S.add.resultErrorsHint);
    expect(within(dialog).getByRole('button', { name: S.add.undoBatch })).not.toBeNull();
    expect(within(dialog).getByRole('button', { name: S.common.done })).not.toBeNull();
  });

  it('[P3] the three lists are capped like the bot\u{2019}s report, with «…і ще N»', async () => {
    const many = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
    const { dialog, area } = await sendList(
      addResult({
        added: many(REPORT_ADDED_MAX + 2).map((n) => card({ id: 200 + n, foreign: `Wort ${n}`, native: `слово ${n}` })),
        duplicates: many(REPORT_DUPLICATES_MAX + 3).map((n) => ({ line: 100 + n, raw: `dup ${n} --- дубль ${n}`, existing: hund })),
        errors: many(REPORT_PROBLEMS_MAX + 4).map((n) => ({ line: 200 + n, raw: `bad ${n}`, error: 'empty_side' as const })),
        batchId: 14,
        undoableUntil: Date.now() + 900_000,
      }),
    );

    await within(dialog).findByText(ADD_REPORT_COPY.added(REPORT_ADDED_MAX + 2));
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(REPORT_ADDED_MAX + REPORT_DUPLICATES_MAX + REPORT_PROBLEMS_MAX);
    expect(within(dialog).getByText(ADD_REPORT_COPY.more(2))).not.toBeNull();
    expect(within(dialog).getByText(ADD_REPORT_COPY.more(3))).not.toBeNull();
    expect(within(dialog).getByText(ADD_REPORT_COPY.more(4))).not.toBeNull();
    expect(within(dialog).queryByText(`Wort ${REPORT_ADDED_MAX + 1}`)).toBeNull();
    // no line lacks a separator: no tip
    expect(within(dialog).queryByText(withText(ADD_REPORT_COPY.separatorTip))).toBeNull();
    // the field keeps ALL problem lines, not only the listed ones
    expect(area.value.split('\n')).toHaveLength(REPORT_PROBLEMS_MAX + 4);
  });

  it('[P3] when nothing was added the panel says so and offers no undo', async () => {
    const { dialog, area } = await sendList(addResult({ duplicates: [{ line: 1, raw: 'der Hund --- собака', existing: hund }] }), 'der Hund --- собака');

    expect(await within(dialog).findByText(ADD_REPORT_COPY.nothingAdded)).not.toBeNull();
    expect(within(dialog).getByText(ADD_REPORT_COPY.duplicates(1))).not.toBeNull();
    expect(within(dialog).queryByRole('button', { name: S.add.undoBatch })).toBeNull();
    expect(area.value).toBe('');
    expect(document.getElementById(area.getAttribute('aria-describedby') ?? '')?.textContent).toBe(S.add.bulkHint);
  });

  it('[P4] «Скасувати додавання» in the result panel undoes that batch and takes the report away', async () => {
    vi.mocked(api.undoAdd).mockResolvedValue({ removed: 1 });
    const { user, dialog } = await sendList(mixed());

    await user.click(await within(dialog).findByRole('button', { name: S.add.undoBatch }));

    expect(await screen.findByText(S.words.undone(1))).not.toBeNull();
    expect(firstArgs(api.undoAdd)).toEqual([{ batchId: 13 }]);
    expect(within(dialog).queryByText(ADD_REPORT_COPY.added(1))).toBeNull();
    expect(within(dialog).queryByRole('button', { name: S.add.undoBatch })).toBeNull();
  });

  it('a batch that can no longer be undone says so and withdraws the button', async () => {
    vi.mocked(api.undoAdd).mockRejectedValue(new ApiError(409, 'undo_unavailable', 'undo_unavailable'));
    const { user, dialog } = await sendList(mixed());

    await user.click(await within(dialog).findByRole('button', { name: S.add.undoBatch }));

    expect(await screen.findByText(S.words.undoUnavailable)).not.toBeNull();
    expect(within(dialog).queryByRole('button', { name: S.add.undoBatch })).toBeNull();
    expect(within(dialog).getByText(ADD_REPORT_COPY.added(1))).not.toBeNull(); // the cards are still there
  });

  it('«Готово» closes the sheet without a question; ✕ with lines left in the field asks', async () => {
    const { user, dialog } = await sendList(mixed());
    await within(dialog).findByText(ADD_REPORT_COPY.added(1));

    await user.click(within(dialog).getByRole('button', { name: S.common.close }));
    await user.click(within(screen.getByRole('alertdialog', { name: S.common.discardTitle })).getByRole('button', { name: S.common.keepEditing }));
    expect(screen.getByRole('dialog', { name: S.add.title })).not.toBeNull();

    await user.click(within(dialog).getByRole('button', { name: S.common.done }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('switching the tab loses neither the typed list nor the report', async () => {
    const { user, dialog, area } = await sendList(mixed());
    await within(dialog).findByText(ADD_REPORT_COPY.added(1));

    const panel = within(dialog).getByText(ADD_REPORT_COPY.added(1)).closest('[role="tabpanel"]') as HTMLElement;
    await user.click(within(dialog).getByRole('tab', { name: S.add.tabOne }));
    expect(panel.hidden).toBe(true);
    expect(within(dialog).getByRole('tabpanel').id).not.toBe(panel.id);
    await user.click(within(dialog).getByRole('tab', { name: S.add.tabBulk }));
    expect(panel.hidden).toBe(false);
    expect(within(panel).getByText(ADD_REPORT_COPY.added(1))).not.toBeNull();
    expect(area.value).toBe('Katze\na --- b --- c');
  });

  it('near the limit the hint becomes «Забагато тексту…»', async () => {
    const { dialog } = await openAddSheet(S.add.tabBulk);
    const area = within(dialog).getByLabelText(S.add.bulkLabel) as HTMLTextAreaElement;
    const hint = (): string | null | undefined => document.getElementById(area.getAttribute('aria-describedby') ?? '')?.textContent;

    fireEvent.change(area, { target: { value: 'x'.repeat(MAX_BULK_TEXT_LENGTH * 0.9 - 1) } });
    expect(hint()).toBe(S.add.bulkHint);
    fireEvent.change(area, { target: { value: 'x'.repeat(MAX_BULK_TEXT_LENGTH * 0.9) } });
    expect(hint()).toBe(S.add.bulkTooLong);
    expect(area.getAttribute('aria-invalid')).toBeNull(); // a warning, not an error yet
  });

  it.each([
    ['validation', new ApiError(400, 'validation', 'text: too long')],
    ['413', new ApiError(413, 'validation', 'Request body is too large')],
    ['413 without an error body', new ApiError(413, 'internal', 'HTTP 413')],
  ])('a request refused for its size (%s) shows «Забагато тексту…» instead of the generic error', async (_name, error) => {
    vi.mocked(api.addCards).mockRejectedValue(error);
    const { user, dialog } = await openAddSheet(S.add.tabBulk);
    const area = within(dialog).getByLabelText(S.add.bulkLabel) as HTMLTextAreaElement;
    await user.click(area);
    await user.paste(TEXT);
    await user.click(within(dialog).getByRole('button', { name: S.add.submitBulk }));

    expect((await within(dialog).findByRole('alert')).textContent).toBe(S.add.bulkTooLong);
    expect(area.getAttribute('aria-invalid')).toBe('true');
    expect(area.value).toBe(TEXT);
    expect(screen.queryByText(S.errors.generic)).toBeNull();
  });
});

describe('the undo banner', () => {
  it('[P4] offers to undo the latest add — also one made in the bot — and calls undo with its batch', async () => {
    const user = userEvent.setup();
    vi.mocked(api.getLastAdd).mockResolvedValueOnce({ lastAdd: lastAdd({ batchId: 9, count: 3 }) }).mockResolvedValue({ lastAdd: null });
    vi.mocked(api.undoAdd).mockResolvedValue({ removed: 3 });
    renderWords();

    const banner = (await screen.findByText(S.words.undoBanner(3))).parentElement as HTMLElement;
    await user.click(within(banner).getByRole('button', { name: S.words.undo }));

    expect(await screen.findByText(S.words.undone(3))).not.toBeNull();
    expect(firstArgs(api.undoAdd)).toEqual([{ batchId: 9 }]);
    expect(screen.queryByText(S.words.undoBanner(3))).toBeNull();
    // the list, the banner's source and the rest are asked again
    await waitFor(() => expect(api.listCards).toHaveBeenCalledTimes(2));
    expect(api.getLastAdd).toHaveBeenCalledTimes(2);
  });

  it('leaves at the moment the undo window ends', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(api.getLastAdd).mockResolvedValue({ lastAdd: lastAdd({ undoableUntil: Date.now() + 5_000 }) });
    renderWords();

    expect(await screen.findByText(S.words.undoBanner(3))).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.queryByText(S.words.undoBanner(3))).toBeNull();
  });

  it('is not shown for a batch whose window has passed, nor without one', async () => {
    vi.mocked(api.getLastAdd).mockResolvedValue({ lastAdd: lastAdd({ undoableUntil: Date.now() - 1 }) });
    renderWords();
    await screen.findByText(haus.foreign);
    await waitFor(() => expect(api.getLastAdd).toHaveBeenCalled());
    expect(screen.queryByText(S.words.undoBanner(3))).toBeNull();
    expect(screen.queryByRole('button', { name: S.words.undo })).toBeNull();
  });

  it('`undo_unavailable` → «Скасувати вже не можна.» and the banner disappears', async () => {
    const user = userEvent.setup();
    vi.mocked(api.getLastAdd).mockResolvedValue({ lastAdd: lastAdd() });
    vi.mocked(api.undoAdd).mockRejectedValue(new ApiError(409, 'undo_unavailable', 'undo_unavailable'));
    renderWords();

    await user.click(await screen.findByRole('button', { name: S.words.undo }));

    expect(await screen.findByText(S.words.undoUnavailable)).not.toBeNull();
    expect(screen.queryByText(S.words.undoBanner(3))).toBeNull();
  });

  it('a failed undo keeps the banner, so that it can be tried again', async () => {
    const user = userEvent.setup();
    vi.mocked(api.getLastAdd).mockResolvedValue({ lastAdd: lastAdd() });
    vi.mocked(api.undoAdd).mockRejectedValue(new ApiError(0, 'network', 'Network request failed'));
    renderWords();

    await user.click(await screen.findByRole('button', { name: S.words.undo }));

    expect(await screen.findByText(S.errors.network)).not.toBeNull();
    expect(screen.getByText(S.words.undoBanner(3))).not.toBeNull();
  });
});

describe('the card sheet', () => {
  it('[P7] a tapped row opens the card: both sides, the level of each direction as text, the date', async () => {
    const { dialog } = await openCard(katze);

    expect((within(dialog).getByLabelText(S.card.foreignLabel) as HTMLInputElement).value).toBe('die Katze');
    expect((within(dialog).getByLabelText(S.card.nativeLabel) as HTMLInputElement).value).toBe('кішка');
    expect(within(dialog).getByLabelText(S.card.foreignLabel).lang).toBe('de');

    // German → Ukrainian was answered (level 2, with its meter); the other direction never
    const there = within(dialog).getByText(directionLabel('foreign_to_native', 'de', 'uk')).closest('div') as HTMLElement;
    const back = within(dialog).getByText(directionLabel('native_to_foreign', 'de', 'uk')).closest('div') as HTMLElement;
    expect(within(there).getByText(S.card.level(2))).not.toBeNull();
    expect(there.querySelector('dd [aria-hidden="true"]')?.children).toHaveLength(5);
    expect(within(back).getByText(S.card.notSeen)).not.toBeNull();
    expect(back.querySelector('dd [aria-hidden="true"]')).toBeNull();

    // the day in the user's time zone (Europe/Kyiv): the same date the bot prints
    expect(within(dialog).getByText(S.card.added('15.11.2023'))).not.toBeNull();
    expect((within(dialog).getByRole('button', { name: S.common.save }) as HTMLButtonElement).disabled).toBe(true);
    // the row gave the data; the server is asked for the current state of this card
    await waitFor(() => expect(firstArgs(api.getCard)).toEqual([42]));
  });

  it('the sheet follows the server\u{2019}s copy of the card when it differs from the list', async () => {
    vi.mocked(api.getCard).mockResolvedValue({ card: { ...katze, native: 'кицька', progress: { ...katze.progress, native_to_foreign: { box: 1, seen: 1, dueAt: 1 } } } });
    const { dialog } = await openCard(katze);

    await waitFor(() => expect((within(dialog).getByLabelText(S.card.nativeLabel) as HTMLInputElement).value).toBe('кицька'));
    expect(within(dialog).getByText(S.card.level(1))).not.toBeNull();
    expect(within(dialog).queryByText(S.card.notSeen)).toBeNull();
  });

  it('[P8] editing «Слово» sends only that field, then says «Збережено.» and closes', async () => {
    const saved = { ...katze, foreign: 'die Katzen' };
    vi.mocked(api.updateCard).mockResolvedValue({ card: saved });
    const { user, dialog } = await openCard(katze);
    const save = within(dialog).getByRole('button', { name: S.common.save }) as HTMLButtonElement;

    await user.type(within(dialog).getByLabelText(S.card.foreignLabel), 'n');
    expect(save.disabled).toBe(false);
    await user.click(save);

    expect(await screen.findByText(S.card.saved)).not.toBeNull();
    expect(vi.mocked(api.updateCard).mock.calls).toEqual([[42, { foreign: 'die Katzen' }]]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('die Katzen')).not.toBeNull(); // the row was replaced in the cached list
    expect(screen.queryByText('die Katze')).toBeNull();
  });

  it('[P9] editing «Переклад» sends only that field (Enter saves)', async () => {
    vi.mocked(api.updateCard).mockResolvedValue({ card: { ...katze, native: 'кіт' } });
    const { user, dialog } = await openCard(katze);
    const native = within(dialog).getByLabelText(S.card.nativeLabel) as HTMLInputElement;

    await user.clear(native);
    await user.type(native, 'кіт{Enter}');

    expect(await screen.findByText(S.card.saved)).not.toBeNull();
    expect(vi.mocked(api.updateCard).mock.calls).toEqual([[42, { native: 'кіт' }]]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(rowOf('die Katze')).getByText('кіт')).not.toBeNull();
  });

  it('a field put back to what it was is not sent; both changed fields are', async () => {
    vi.mocked(api.updateCard).mockResolvedValue({ card: { ...katze, foreign: 'der Kater', native: 'кіт' } });
    const { user, dialog } = await openCard(katze);
    const foreign = within(dialog).getByLabelText(S.card.foreignLabel) as HTMLInputElement;
    const native = within(dialog).getByLabelText(S.card.nativeLabel) as HTMLInputElement;
    const save = within(dialog).getByRole('button', { name: S.common.save }) as HTMLButtonElement;

    await user.type(foreign, 'x');
    await user.type(foreign, '{Backspace}');
    expect(save.disabled).toBe(true);

    await user.clear(foreign);
    await user.type(foreign, 'der Kater');
    await user.clear(native);
    await user.type(native, 'кіт');
    await user.click(save);

    await waitFor(() => expect(vi.mocked(api.updateCard).mock.calls).toEqual([[42, { foreign: 'der Kater', native: 'кіт' }]]));
  });

  it.each([
    ['foreign', 'empty_side'],
    ['foreign', 'too_long'],
    ['native', 'multiple_separators'],
  ] as const)('a field the server refuses (%s: %s) shows its error under that field and keeps the sheet open', async (field, reason) => {
    vi.mocked(api.updateCard).mockRejectedValue(new ApiError(400, 'validation', `${field}: ${reason}`, { field, reason }));
    const { user, dialog } = await openCard(katze);
    const input = within(dialog).getByLabelText(field === 'foreign' ? S.card.foreignLabel : S.card.nativeLabel) as HTMLInputElement;
    const other = within(dialog).getByLabelText(field === 'foreign' ? S.card.nativeLabel : S.card.foreignLabel) as HTMLInputElement;

    await user.type(input, ' ---{Enter}');

    const alert = await within(dialog).findByRole('alert');
    expect(alert.textContent).toBe(S.card.fieldError[reason]);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(alert.id);
    expect(other.getAttribute('aria-invalid')).toBeNull();
    expect(screen.queryByText(S.card.saved)).toBeNull();

    await user.type(input, '{Backspace}'); // editing the field takes its error away
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  it('an edit that would duplicate another card says «Така картка вже є.»', async () => {
    vi.mocked(api.updateCard).mockRejectedValue(new ApiError(409, 'duplicate', 'duplicate', { existingId: 41 }));
    const { user, dialog } = await openCard(katze);

    await user.type(within(dialog).getByLabelText(S.card.nativeLabel), '!{Enter}');

    expect((await within(dialog).findByRole('alert')).textContent).toBe(S.card.duplicate);
    expect(screen.getByRole('dialog', { name: S.card.title })).not.toBeNull();
  });

  it('a card that is gone (`not_found` on save): toast, the sheet closes, the list is asked again', async () => {
    vi.mocked(api.updateCard).mockRejectedValue(new ApiError(404, 'not_found', 'not_found'));
    const { user, dialog } = await openCard(katze);

    await user.type(within(dialog).getByLabelText(S.card.nativeLabel), '!{Enter}');

    expect(await screen.findByText(S.card.gone)).not.toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(api.listCards).toHaveBeenCalledTimes(2));
  });

  it('a card that was deleted elsewhere says so as soon as the sheet asks for it', async () => {
    vi.mocked(api.getCard).mockRejectedValue(new ApiError(404, 'not_found', 'not_found'));
    renderWords();
    const user = userEvent.setup();
    await screen.findByText(katze.foreign);
    await user.click(within(rowOf(katze.foreign)).getByRole('button'));

    expect(await screen.findByText(S.card.gone)).not.toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(S.errors.loadFailed)).toBeNull();
  });

  it('closing with a changed field asks first', async () => {
    const { user, dialog } = await openCard(katze);
    await user.type(within(dialog).getByLabelText(S.card.foreignLabel), 'n');

    await user.click(within(dialog).getByRole('button', { name: S.common.close }));
    await user.click(within(screen.getByRole('alertdialog', { name: S.common.discardTitle })).getByRole('button', { name: S.common.discard }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.updateCard).not.toHaveBeenCalled();
    expect(screen.getByText('die Katze')).not.toBeNull();
  });

  it('[P10] «Видалити» asks for confirmation; only «Видалити» in the dialog deletes', async () => {
    vi.mocked(api.deleteCard).mockResolvedValue(undefined);
    const { user, dialog } = await openCard(katze);

    await user.click(within(dialog).getByRole('button', { name: S.common.remove }));
    const question = screen.getByRole('alertdialog', { name: S.card.deleteTitle });
    expect(within(question).getByText(S.card.deleteBody)).not.toBeNull();
    expect(api.deleteCard).not.toHaveBeenCalled();

    await user.click(within(question).getByRole('button', { name: S.common.cancel }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog', { name: S.card.title })).not.toBeNull();
    expect(api.deleteCard).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: S.common.remove }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: S.common.remove }));

    expect(await screen.findByText(S.card.deleted)).not.toBeNull();
    expect(firstArgs(api.deleteCard)).toEqual([42]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(api.listCards).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(S.card.gone)).toBeNull();
  });

  it('[P21] the helper keys appear under «Слово» once it is being typed in', async () => {
    const { user, dialog } = await openCard(katze);
    const foreign = within(dialog).getByLabelText(S.card.foreignLabel) as HTMLInputElement;
    expect(within(dialog).queryByRole('group', { name: S.train.umlautKeysLabel })).toBeNull();

    await user.click(foreign);
    await user.click(within(dialog).getByRole('button', { name: S.train.insertLetter('ß') }));
    expect(foreign.value).toBe('die Katzeß');
    expect((within(dialog).getByRole('button', { name: S.common.save }) as HTMLButtonElement).disabled).toBe(false);

    await user.click(within(dialog).getByLabelText(S.card.nativeLabel));
    expect(within(dialog).queryByRole('group', { name: S.train.umlautKeysLabel })).toBeNull();
  });
});
