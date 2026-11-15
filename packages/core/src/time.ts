/** true when `timeZone` is an IANA zone known to the runtime. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Calendar day 'YYYY-MM-DD' of the instant `ms` (Unix ms) in the IANA time zone. */
export function dayKey(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Pure calendar arithmetic on a day key. */
export function shiftDayKey(key: string, deltaDays: number): string {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

/** Consecutive active days ending today, or ending yesterday when today has no activity yet. */
export function computeStreak(activeDays: readonly string[], today: string): number {
  const set = new Set(activeDays);
  let cursor = set.has(today) ? today : shiftDayKey(today, -1);
  let n = 0;
  while (set.has(cursor)) {
    n += 1;
    cursor = shiftDayKey(cursor, -1);
  }
  return n;
}
