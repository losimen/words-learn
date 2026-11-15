/** 'DD.MM.YYYY' of the instant in the given IANA time zone (the browser's zone when the name is not known here). */
export function formatDate(ms: number, timeZone: string): string {
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' };
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone });
  } catch {
    format = new Intl.DateTimeFormat('en-GB', options);
  }
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    format.formatToParts(new Date(ms)).find((p) => p.type === type)?.value ?? '';
  return `${part('day')}.${part('month')}.${part('year')}`;
}

/** Day of the week of a day key 'YYYY-MM-DD': 0 = Sunday … 6 = Saturday (the index into S.stats.weekdays). */
export function weekdayOfDayKey(day: string): number {
  const [year = 1970, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay();
}
