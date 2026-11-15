// The fixed times the generated «Години» items are made of. Literal lists, APPEND-ONLY: an item id is derived from its
// time and variant, so a time may be added but never removed or changed (answers and weak forms are stored by id).
import type { ClockVariant } from '../types';

/** The 36 five-minute informal times: three of every minute pattern, spread over the day. */
const FIVE_MINUTE_INFORMAL = [
  '01:00', '12:00', '19:00', '07:05', '14:05', '23:05', '08:10', '13:10', '22:10', '06:15', '11:15', '16:15',
  '09:20', '15:20', '21:20', '08:25', '12:25', '20:25', '00:30', '11:30', '18:30', '07:35', '13:35', '21:35',
  '10:40', '17:40', '23:40', '11:45', '12:45', '18:45', '06:50', '14:50', '19:50', '09:55', '16:55', '23:55',
] as const;

/** The 48 official times: every hour word, minutes 1–9 without «null», the full hours, midnight. */
const OFFICIAL = [
  '00:00', '00:10', '00:45', '01:00', '01:05', '02:30', '05:50', '06:07', '07:15', '07:45', '08:01', '08:25',
  '09:09', '09:30', '10:12', '10:55', '11:07', '11:45', '12:00', '12:16', '12:30', '13:15', '13:30', '13:57',
  '14:05', '14:21', '14:40', '15:13', '15:45', '16:00', '16:17', '16:35', '17:11', '17:40', '18:18', '18:30',
  '19:00', '19:19', '19:45', '20:20', '20:25', '20:58', '21:00', '21:31', '22:14', '22:45', '23:23', '23:59',
] as const;

/** «Годинник»: 48 per variant (informal: the five-minute times and 12 kurz times). */
export const CLOCK_FACE_TIMES: Readonly<Record<ClockVariant, readonly string[]>> = {
  informal: [
    ...FIVE_MINUTE_INFORMAL,
    '11:02', '15:03', '07:01', '20:04', '11:57', '17:58', '06:56', '23:59', '08:27', '19:28', '10:32', '14:33',
  ],
  official: OFFICIAL,
};

/** «Постав годинник»: informal = the five-minute times and four kurz ones (40); official = the official times (48). */
export const SET_CLOCK_TIMES: Readonly<Record<ClockVariant, readonly string[]>> = {
  informal: [...FIVE_MINUTE_INFORMAL, '11:02', '17:58', '08:27', '14:33'],
  official: OFFICIAL,
};

/** «Офіційно ↔ розмовно»: the five-minute times, in both directions (each has both phrasings). */
export const REGISTER_TIMES: readonly string[] = FIVE_MINUTE_INFORMAL;

/** 'HH:MM' → hours and minutes; null for anything else (the content asserts use it). */
export function parseHHMM(time: string): { h: number; m: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/u.exec(time);
  return match ? { h: Number(match[1]), m: Number(match[2]) } : null;
}
