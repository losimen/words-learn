import { describe, expect, it } from 'vitest';
import { formatDate, weekdayOfDayKey } from '../src/lib/format';

describe('formatDate', () => {
  it('formats DD.MM.YYYY in the given zone — the same date the bot prints', () => {
    expect(formatDate(1_700_000_000_000, 'Europe/Kyiv')).toBe('15.11.2023');
  });

  it('follows the zone across midnight', () => {
    const lateUtc = Date.UTC(2024, 0, 31, 22, 30); // 00:30 on 1 February in Kyiv
    expect(formatDate(lateUtc, 'Europe/Kyiv')).toBe('01.02.2024');
    expect(formatDate(lateUtc, 'UTC')).toBe('31.01.2024');
  });

  it('falls back to the device zone for an unknown zone name', () => {
    expect(formatDate(1_700_000_000_000, 'Mars/Olympus')).toMatch(/^\d{2}\.\d{2}\.2023$/);
  });
});

describe('weekdayOfDayKey', () => {
  it('returns 0 for Sunday … 6 for Saturday', () => {
    expect(weekdayOfDayKey('2023-11-12')).toBe(0);
    expect(weekdayOfDayKey('2023-11-13')).toBe(1);
    expect(weekdayOfDayKey('2023-11-15')).toBe(3);
    expect(weekdayOfDayKey('2023-11-18')).toBe(6);
    expect(weekdayOfDayKey('2024-02-29')).toBe(4);
  });
});
