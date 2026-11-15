// SPEC 4.7 - time (time.ts).
// Tables T14, T14b and T14c: every row of the document is one test, numbered like the row; a trailing comment is the
// row's note. Then the isValidTimeZone cases.
import { describe, expect, it } from 'vitest';
import { computeStreak, dayKey, isValidTimeZone, shiftDayKey } from '../src/index';

describe('T14: dayKey', () => {
  // #, ms as the document writes it, timeZone, ms, dayKey
  const rows: Array<[number, string, string, number, string]> = [
    [1, 'Date.UTC(2026, 0, 1, 21, 59, 59)', 'Europe/Kyiv', Date.UTC(2026, 0, 1, 21, 59, 59), '2026-01-01'], // UTC+2 in winter
    [2, 'Date.UTC(2026, 0, 1, 22, 0, 0)', 'Europe/Kyiv', Date.UTC(2026, 0, 1, 22, 0, 0), '2026-01-02'],
    [3, 'Date.UTC(2026, 6, 1, 20, 59, 59)', 'Europe/Kyiv', Date.UTC(2026, 6, 1, 20, 59, 59), '2026-07-01'], // UTC+3 in summer
    [4, 'Date.UTC(2026, 6, 1, 21, 0, 0)', 'Europe/Kyiv', Date.UTC(2026, 6, 1, 21, 0, 0), '2026-07-02'],
    [5, 'Date.UTC(2026, 0, 1, 23, 30, 0)', 'UTC', Date.UTC(2026, 0, 1, 23, 30, 0), '2026-01-01'],
    [6, 'Date.UTC(2026, 0, 1, 4, 59, 0)', 'America/New_York', Date.UTC(2026, 0, 1, 4, 59, 0), '2025-12-31'],
  ];

  it.each(rows)('#%i dayKey(%s, %j)', (_n, _label, timeZone, ms, expected) => {
    expect(dayKey(ms, timeZone)).toBe(expected);
  });
});

describe('T14b: shiftDayKey', () => {
  // #, key, deltaDays, result
  const rows: Array<[number, string, number, string]> = [
    [1, '2026-03-01', -1, '2026-02-28'],
    [2, '2024-03-01', -1, '2024-02-29'],
    [3, '2026-12-31', 1, '2027-01-01'],
    [4, '2026-10-12', 0, '2026-10-12'],
    [5, '2026-10-12', -7, '2026-10-05'],
  ];

  it.each(rows)('#%i shiftDayKey(%j, %i) -> %s', (_n, key, deltaDays, expected) => {
    expect(shiftDayKey(key, deltaDays)).toBe(expected);
  });
});

describe('T14c: computeStreak', () => {
  // #, activeDays, today, streak
  const rows: Array<[number, string[], string, number]> = [
    [1, [], '2026-10-12', 0],
    [2, ['2026-10-12'], '2026-10-12', 1],
    [3, ['2026-10-12', '2026-10-11', '2026-10-10'], '2026-10-12', 3],
    [4, ['2026-10-11', '2026-10-10'], '2026-10-12', 2], // nothing yet today: the streak is still alive
    [5, ['2026-10-10'], '2026-10-12', 0], // a full day was missed
    [6, ['2026-10-12', '2026-10-10'], '2026-10-12', 1], // gap
  ];

  it.each(rows)('#%i computeStreak(%j, %j) -> %i', (_n, activeDays, today, expected) => {
    expect(computeStreak(activeDays, today)).toBe(expected);
  });
});

describe('isValidTimeZone', () => {
  const cases: Array<[string, boolean]> = [
    ['Europe/Kyiv', true],
    ['UTC', true],
    ['Mars/Olympus', false],
    ['', false],
  ];

  it.each(cases)('isValidTimeZone(%j) -> %s', (timeZone, expected) => {
    expect(isValidTimeZone(timeZone)).toBe(expected);
  });
});
