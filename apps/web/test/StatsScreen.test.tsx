// The Statistics screen on a stubbed `GET /api/stats`: every block is a field of the `Stats` DTO, in the shared wording.
import { STAGE_COPY, modeLabel, queueLine, verdictCopy, type Stats, type Verdict } from '@words/core';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keys } from '../src/api/queries';
import { MAX_BAR_PX, MIN_BAR_PX } from '../src/components/stats/WeekBars';
import { StatsScreen } from '../src/screens/StatsScreen';
import { S } from '../src/strings';
import { dayStat, emptyStats, me, stats } from './helpers/fixtures';
import { TEST_TOKEN, renderApp } from './helpers/render';
import { apiError, json, stubApi, type FakeApi } from './helpers/server';

let api: FakeApi;

/** The ledger line with this label: its <dt> and everything that belongs to it. */
const row = (label: string): HTMLElement => screen.getByText(label).closest('div') as HTMLElement;
/** What one counter of a day reads as: the verdict's mark, its (visually hidden) name, the number. */
const counter = (verdict: Verdict, count: number): string => {
  const mark = verdictCopy({ verdict, revealed: false, reason: null, transliterated: false, articleMismatch: false, umlautMissing: false });
  return `${mark.emoji}${mark.title}${count}`;
};
const bars = (): HTMLElement[] => within(row(S.stats.week)).getAllByRole('listitem');
const heights = (): string[] => bars().map((bar) => (bar.firstElementChild as HTMLElement).style.height);

async function open(data: Stats) {
  api.on('GET /api/stats', data);
  const view = renderApp(<StatsScreen />, { path: '/stats' });
  await screen.findByText(S.stats.today);
  return view;
}

beforeEach(() => {
  api = stubApi().on('GET /api/me', me);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('StatsScreen', () => {
  it('[P18] renders every block from the Stats DTO, with the wording of the shared copy', async () => {
    const data = stats();
    await open(data);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(S.stats.title);
    expect(api.of('GET /api/stats').map((request) => request.token)).toEqual([TEST_TOKEN]);

    // today: the answers, and how they went
    const today = row(S.stats.today);
    expect(within(today).getByText(S.stats.todayAnswers(12))).not.toBeNull();
    expect(within(today).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      counter('correct', 9),
      counter('almost', 2),
      counter('wrong', 1),
    ]);
    expect(counter('correct', 9)).toBe('\u{2705}Правильно!9'); // the marks of the bot's /stats

    // the streak
    expect(within(row(S.stats.streak)).getByText(S.stats.streakValue(2))).not.toBeNull();

    // seven days: seven bars with their weekday letters (the first day key is a Thursday), and the sum
    const weekdays = [4, 5, 6, 0, 1, 2, 3].map((index) => S.stats.weekdays[index]);
    expect(bars()).toHaveLength(7);
    expect(bars().map((bar) => bar.textContent)).toEqual(data.week.map((day, index) => `${weekdays[index]}${S.stats.todayAnswers(day.answers)}`));
    expect(heights()).toEqual(['8px', '2px', '48px', '12px', '2px', '6px', '24px']); // ∝ answers, never less than 2 px
    expect(within(row(S.stats.week)).getByText('49')).not.toBeNull(); // 4 + 0 + 24 + 6 + 0 + 3 + 12

    // cards: the total, and the three stages with their numbers
    const cards = row(S.stats.cards);
    expect(within(cards).getByText('120')).not.toBeNull();
    expect(within(cards).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      `${STAGE_COPY.new.group}60`,
      `${STAGE_COPY.learning.group}41`,
      `${STAGE_COPY.learned.group}19`,
    ]);
    expect([...cards.querySelectorAll('li [data-stage]')].map((mark) => mark.getAttribute('data-stage'))).toEqual(['new', 'learning', 'learned']);

    // the queue: the sentence of the bot's /stats, units named
    expect(within(row(S.stats.queue)).getByText(queueLine({ due: 12, fresh: 20 }))).not.toBeNull();

    // all time, with the accuracy
    const allTime = row(S.stats.allTime);
    expect(within(allTime).getByText(S.stats.allTimeValue(340))).not.toBeNull();
    expect(within(allTime).getByText(S.stats.accuracy(82))).not.toBeNull();

    // the footer names the mode the numbers were computed for
    expect(screen.getByText(S.stats.mode(modeLabel('random', 'de', 'uk')))).not.toBeNull();
  });

  it('[P18] a user without answers gets every block too — zeros, no accuracy, an empty week', async () => {
    await open(emptyStats());

    expect(within(row(S.stats.today)).getByText(S.stats.todayAnswers(0))).not.toBeNull();
    expect(within(row(S.stats.today)).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      counter('correct', 0),
      counter('almost', 0),
      counter('wrong', 0),
    ]);
    expect(within(row(S.stats.streak)).getByText(S.stats.streakValue(0))).not.toBeNull();
    expect(heights()).toEqual(Array.from({ length: 7 }, () => `${MIN_BAR_PX}px`));
    expect(within(row(S.stats.week)).getByText('0')).not.toBeNull();
    expect(within(row(S.stats.cards)).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      `${STAGE_COPY.new.group}0`,
      `${STAGE_COPY.learning.group}0`,
      `${STAGE_COPY.learned.group}0`,
    ]);
    expect(within(row(S.stats.queue)).getByText(queueLine({ due: 0, fresh: 0 }))).not.toBeNull();
    expect(within(row(S.stats.allTime)).getByText(S.stats.allTimeValue(0))).not.toBeNull();
    expect(row(S.stats.allTime).textContent).toBe(`${S.stats.allTime}${S.stats.allTimeValue(0)}`); // nothing about accuracy
    expect(screen.getByText(S.stats.mode(modeLabel('random', 'de', 'uk')))).not.toBeNull();
  });

  it('the all-time line has no accuracy while the server sends null', async () => {
    await open(stats({ accuracy: null }));
    expect(within(row(S.stats.allTime)).getByText(S.stats.allTimeValue(340))).not.toBeNull();
    expect(screen.queryByText(/\d+%/)).toBeNull();
  });

  it('the tallest bar is the busiest day; a single answer on another day still leaves more than the minimum mark', async () => {
    const data = stats();
    data.week[1] = dayStat('2026-10-09', { answers: 1, correct: 1 });
    await open(data);

    expect(heights()[2]).toBe(`${MAX_BAR_PX}px`);
    expect(heights()[1]).toBe('2px'); // 1 of 24 → 2 px
    expect(within(row(S.stats.week)).getByText('50')).not.toBeNull();
  });

  it('the footer follows the mode of the user', async () => {
    const view = await open(stats());
    act(() => {
      view.client.setQueryData(keys.me, { ...me, settings: { mode: 'native_to_foreign' } });
    });
    expect(await screen.findByText(S.stats.mode(modeLabel('native_to_foreign', 'de', 'uk')))).not.toBeNull();
    expect(screen.queryByText(S.stats.mode(modeLabel('random', 'de', 'uk')))).toBeNull();
  });

  it('is asked again every time the screen opens, however fresh the cached numbers are', async () => {
    function Tab() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setOpen(!open)}>
            tab
          </button>
          {open && <StatsScreen />}
        </>
      );
    }
    const user = userEvent.setup();
    api.on('GET /api/stats', stats());
    renderApp(<Tab />, { path: '/stats' });
    expect(await screen.findByText(S.stats.streakValue(2))).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'tab' })); // to another tab …
    api.on('GET /api/stats', stats({ streakDays: 3 })); // … an answer in the bot …
    await user.click(screen.getByRole('button', { name: 'tab' })); // … and back

    expect(await screen.findByText(S.stats.streakValue(3))).not.toBeNull();
    expect(api.of('GET /api/stats')).toHaveLength(2);
  });

  it('shows a skeleton while loading, and an error with a retry when the first load fails', async () => {
    const user = userEvent.setup();
    let failed = false;
    api.on('GET /api/stats', () => {
      if (failed) return json(200, stats());
      failed = true;
      return apiError(500, 'internal');
    });
    renderApp(<StatsScreen />, { path: '/stats' });

    expect(screen.getByRole('status').textContent).toContain(S.common.loading);
    expect(await screen.findByText(S.errors.loadFailed)).not.toBeNull();
    expect(screen.queryByText(S.stats.today)).toBeNull();

    await user.click(screen.getByRole('button', { name: S.common.retry }));
    expect(await screen.findByText(S.stats.today)).not.toBeNull();
    await waitFor(() => expect(screen.queryByText(S.errors.loadFailed)).toBeNull());
  });
});
